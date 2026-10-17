import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, shell } from 'electron';
import electronUpdater from 'electron-updater';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { criarAtualizador, REPOSITORIO_ATUALIZACOES } from './atualizacao/atualizador.mjs';
import { chavePublicaDaVersao, ehVersaoBeta } from './atualizacao/chave-publica.mjs';
import { lerSenhaProvisoria } from './senha-provisoria.mjs';
import { ativar, desativar, emailDoAdminInicial, estaLicenciado, lerInfo, nomeSugerido, URL_LICENCAS } from './licenca/licenca.mjs';

const HOST = '127.0.0.1';

if (!app.requestSingleInstanceLock()) app.quit();

// Pasta de dados fixa e com nome amigável: %APPDATA%\LocaGest (não depende do nome do pacote).
app.setPath('userData', join(app.getPath('appData'), 'LocaGest'));

let janela;
let janelaAtivacao;
/** Origem (http://127.0.0.1:porta) do sistema aberto na janela principal; só ela pode usar a ponte da licença. */
let origemDoSistema;

/** A chave de licença é guardada cifrada pelo Windows (DPAPI), para o administrador poder revê-la em Configurações. */
const protecao = {
  disponivel: () => safeStorage.isEncryptionAvailable(),
  cifrar: (texto) => safeStorage.encryptString(texto).toString('base64'),
  decifrar: (base64) => safeStorage.decryptString(Buffer.from(base64, 'base64')),
};

/** Só a janela do sistema (a origem aberta nela) pode usar as pontes do desktop. */
function doSistema(evento) {
  try {
    return origemDoSistema !== undefined && new URL(evento.senderFrame.url).origin === origemDoSistema;
  } catch {
    return false;
  }
}

/**
 * Atualização automática. `LOCAGEST_ATUALIZACOES_URL` troca o repositório de downloads por uma pasta/endereço de testes
 * (com latest.yml, o instalador e o assinatura.json); sem isso só funciona no app instalado.
 */
const URL_ATUALIZACOES_TESTE = process.env.LOCAGEST_ATUALIZACOES_URL?.replace(/\/+$/, '');
const atualizador = criarAtualizador({
  autoUpdater: electronUpdater.autoUpdater,
  versaoAtual: app.getVersion(),
  ativo: app.isPackaged || Boolean(URL_ATUALIZACOES_TESTE),
  chavePublicaBase64: process.env.LOCAGEST_CHAVE_ATUALIZACAO ?? chavePublicaDaVersao(app.getVersion()),
  permitirPrerelease: ehVersaoBeta(app.getVersion()),
  urlDaAssinatura: (versao) =>
    URL_ATUALIZACOES_TESTE
      ? `${URL_ATUALIZACOES_TESTE}/assinatura.json`
      : `https://github.com/${REPOSITORIO_ATUALIZACOES.owner}/${REPOSITORIO_ATUALIZACOES.repo}/releases/download/v${versao}/assinatura.json`,
  buscarJson: async (url) => {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  },
  descartar: (arquivo) => rm(arquivo, { force: true }),
  aoMudar: (estado) => {
    if (janela && !janela.isDestroyed()) janela.webContents.send('atualizacao:mudou', estado);
  },
});
if (URL_ATUALIZACOES_TESTE) {
  electronUpdater.autoUpdater.forceDevUpdateConfig = true;
  electronUpdater.autoUpdater.setFeedURL({ provider: 'generic', url: URL_ATUALIZACOES_TESTE });
} else {
  electronUpdater.autoUpdater.setFeedURL({ provider: 'github', ...REPOSITORIO_ATUALIZACOES });
}
electronUpdater.autoUpdater.logger = null;

/** Altura da faixa dos botões da janela e cor dos símbolos (claros no tema escuro, escuros no claro). */
const ALTURA_BARRA = 36;
const SIMBOLOS_ESCURO = '#e8eaf0';
const SIMBOLOS_CLARO = '#23262f';

function registrarPonteDaJanela() {
  ipcMain.handle('janela:tema', (evento, modo) => {
    if (!doSistema(evento) || !janela || janela.isDestroyed()) return;
    janela.setTitleBarOverlay({ color: '#00000000', symbolColor: modo === 'claro' ? SIMBOLOS_CLARO : SIMBOLOS_ESCURO, height: ALTURA_BARRA });
  });
}

function registrarPonteDaAtualizacao() {
  ipcMain.handle('atualizacao:estado', (evento) => (doSistema(evento) ? atualizador.estado() : null));
  ipcMain.handle('atualizacao:verificar', async (evento) => (doSistema(evento) ? atualizador.verificar({ manual: true }) : null));
  ipcMain.handle('atualizacao:baixar', async (evento) => (doSistema(evento) ? atualizador.baixar() : null));
  ipcMain.handle('atualizacao:instalar', (evento) => (doSistema(evento) ? atualizador.instalar() : false));
}

/** Ponte da janela principal (Configurações > Licença): ver os dados da licença e liberar a vaga deste computador. */
function registrarPonteDaLicenca() {
  const pastaDados = app.getPath('userData');
  ipcMain.handle('licenca:info', async (evento) => (doSistema(evento) ? lerInfo(pastaDados, protecao) : { ativado: false }));
  ipcMain.handle('licenca:desativar', async (evento) => {
    if (!doSistema(evento)) return { erro: 'Ação não permitida.' };
    const r = await desativar(pastaDados);
    // Vaga liberada: reinicia o app, que volta a pedir a chave (os dados do sistema continuam neste computador).
    if (r.ok) setTimeout(() => {
      app.relaunch();
      app.exit(0);
    }, 800);
    return r;
  });
}

// O instalado exige licença ativada. Rodando do código-fonte (pnpm dev) não exige, a não ser que se peça para testar.
const EXIGE_LICENCA = app.isPackaged || process.env.LOCAGEST_EXIGIR_LICENCA === '1';

/** Abre a tela de ativação. Resolve `true` quando a licença foi ativada e `false` se a janela for fechada antes. */
function pedirAtivacao() {
  const pastaDados = app.getPath('userData');
  return new Promise((resolver) => {
    ipcMain.handle('licenca:nome', () => nomeSugerido());
    ipcMain.handle('licenca:ativar', async (_evento, pedido) => {
      const texto = (v) => (typeof v === 'string' ? v : '');
      const r = await ativar(pastaDados, {
        chave: texto(pedido?.chave),
        nome: texto(pedido?.nome).trim(),
        // E-mail do administrador escolhido no instalador: o servidor o vincula à chave na primeira ativação.
        email: emailDoAdminInicial(join(pastaDados, 'admin-inicial.txt')),
        substituir: pedido?.substituir === undefined ? undefined : texto(pedido.substituir),
      }, { protecao });
      if (r.ok) resolver(true);
      return r;
    });
    Menu.setApplicationMenu(null);
    janelaAtivacao = new BrowserWindow({
      width: 520,
      height: 640,
      resizable: false,
      title: 'LocaGest - Ativação',
      icon: join(import.meta.dirname, 'icone.png'),
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(import.meta.dirname, 'licenca', 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
      },
    });
    janelaAtivacao.on('closed', () => resolver(false));
    janelaAtivacao.loadFile(join(import.meta.dirname, 'licenca', 'ativacao.html'));
  });
}

function portaLivre() {
  return new Promise((resolver, rejeitar) => {
    const s = createServer();
    s.once('error', rejeitar);
    s.listen(0, HOST, () => {
      const { port } = s.address();
      s.close(() => resolver(port));
    });
  });
}

async function esperarApi(url) {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('O sistema não respondeu a tempo.');
}

async function iniciarApi() {
  const porta = await portaLivre();
  // Mesmos ajustes do .env, só que fixos para o app: dados na pasta do usuário e só acessível neste computador.
  process.env.PORT = String(porta);
  process.env.HOST = HOST;
  process.env.DATA_DIR = join(app.getPath('userData'), 'dados');
  process.env.WEB_DIR = join(import.meta.dirname, 'web');
  process.env.MIGRATIONS_DIR = join(import.meta.dirname, 'drizzle');
  process.env.APP_VERSION = app.getVersion();
  process.env.ADMIN_INICIAL_ARQUIVO = join(app.getPath('userData'), 'admin-inicial.txt');
  // Habilita "Esqueci a senha": a API usa o token da licença para pedir ao servidor de licenças o código por e-mail.
  process.env.LICENCAS_URL = URL_LICENCAS;
  process.env.LICENCA_ARQUIVO = join(app.getPath('userData'), 'licenca.json');
  // Se o sistema criar o administrador padrão (sem login escolhido na instalação), a senha provisória só
  // sai no terminal; aqui ela é capturada para ser mostrada ao usuário.
  let senhaProvisoria;
  const logOriginal = console.log;
  console.log = (...partes) => {
    senhaProvisoria ??= lerSenhaProvisoria(String(partes[0]));
    logOriginal(...partes);
  };
  await import(pathToFileURL(join(import.meta.dirname, 'api.mjs')).href);
  console.log = logOriginal;
  const url = `http://${HOST}:${porta}`;
  await esperarApi(url);
  return { url, senhaProvisoria };
}

function abrirJanela(url) {
  Menu.setApplicationMenu(null);
  janela = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    title: 'LocaGest',
    icon: join(import.meta.dirname, 'icone.png'),
    show: false,
    autoHideMenuBar: true,
    // Sem moldura: só os botões de minimizar, maximizar e fechar, por cima do sistema (a cor dos símbolos segue o tema).
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: SIMBOLOS_ESCURO, height: ALTURA_BARRA },
    backgroundColor: '#1b1d23',
    webPreferences: {
      preload: join(import.meta.dirname, 'licenca', 'preload-app.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  origemDoSistema = new URL(url).origin;
  janela.once('ready-to-show', () => janela.show());
  // PDFs e anexos do próprio sistema (mesmo endereço) abrem numa janela do app, porque dependem do login desta
  // janela; no navegador do sistema eles pediriam login e não abririam. Outros links vão para o navegador.
  janela.webContents.setWindowOpenHandler(({ url: destino }) => {
    if (new URL(destino).origin === new URL(url).origin) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1100,
          height: 800,
          autoHideMenuBar: true,
          icon: join(import.meta.dirname, 'icone.png'),
        },
      };
    }
    if (/^https?:/.test(destino)) shell.openExternal(destino);
    return { action: 'deny' };
  });
  janela.loadURL(url);
}

app.on('second-instance', () => {
  if (!janela) return;
  if (janela.isMinimized()) janela.restore();
  janela.focus();
});
app.on('window-all-closed', () => app.quit());

app.whenReady().then(async () => {
  registrarPonteDaLicenca();
  registrarPonteDaAtualizacao();
  registrarPonteDaJanela();
  try {
    if (EXIGE_LICENCA && !(await estaLicenciado(app.getPath('userData')))) {
      if (!(await pedirAtivacao())) return app.quit();
    }
    const { url, senhaProvisoria } = await iniciarApi();
    abrirJanela(url);
    atualizador.iniciar();
    // A tela de ativação só fecha com o sistema já aberto, para o app não encerrar sem janelas.
    if (janelaAtivacao && !janelaAtivacao.isDestroyed()) janelaAtivacao.close();
    if (senhaProvisoria) {
      dialog.showMessageBox(janela, {
        type: 'info',
        title: 'LocaGest',
        message: 'Primeiro acesso',
        detail: `Entre com o login admin e a senha provisória abaixo. O sistema vai pedir para você trocá-la.

${senhaProvisoria}

Anote agora: ela não será mostrada de novo.`,
      });
    }
  } catch (erro) {
    dialog.showErrorBox('LocaGest', `Não foi possível iniciar o sistema.\n\n${erro?.message ?? erro}`);
    app.quit();
  }
});
