import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, Notification, safeStorage, shell } from 'electron';
import { release } from 'node:os';
import electronUpdater from 'electron-updater';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { criarAtualizador, REPOSITORIO_ATUALIZACOES } from './atualizacao/atualizador.mjs';
import { chavePublicaDaVersao, ehVersaoBeta } from './atualizacao/chave-publica.mjs';
import { lerConfigLocal, salvarConfigLocal } from './config-local.mjs';
import { assumirPasta, bater, caminhoDeRede, copiarDados, inspecionarPasta, INTERVALO_DA_BATIDA_MS, liberarPasta } from './dados/pasta-dados.mjs';
import { lerSenhaProvisoria } from './senha-provisoria.mjs';
import { textoDaContaInicial, validarContaInicial } from './conta-inicial.mjs';
import { entrarAutomaticamente } from './login-automatico.mjs';
import { ativar, desativar, emailDoAdminInicial, estaLicenciado, lerInfo, nomeSugerido, URL_LICENCAS } from './licenca/licenca.mjs';

const HOST = '127.0.0.1';

if (!app.requestSingleInstanceLock()) app.quit();

// Pasta de dados fixa e com nome amigável: %APPDATA%\LocaGest (não depende do nome do pacote).
// `LOCAGEST_PASTA_APP` troca a pasta em testes manuais, para nunca tocar nos dados reais.
app.setPath('userData', process.env.LOCAGEST_PASTA_APP ?? join(app.getPath('appData'), 'LocaGest'));

// Ajustes só deste computador (participar do beta, pasta dos dados), fora do banco.
const PASTA_DO_APP = app.getPath('userData');
const PASTA_PADRAO_DOS_DADOS = join(PASTA_DO_APP, 'dados');
const pastaDados = lerConfigLocal(PASTA_DO_APP).pastaDados ?? PASTA_PADRAO_DOS_DADOS;
/** Quem instalou uma versão beta recebe betas até dizer o contrário; os demais só se ligarem a opção. */
const participaDoBeta = () => lerConfigLocal(PASTA_DO_APP).participarDoBeta ?? ehVersaoBeta(app.getVersion());

let janela;
let janelaAtivacao;
let janelaAbertura;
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
  // A chave vem da versão baixada: beta e estável são assinadas com chaves diferentes.
  chavePublicaBase64: (versao) => process.env.LOCAGEST_CHAVE_ATUALIZACAO ?? chavePublicaDaVersao(versao),
  permitirPrerelease: participaDoBeta(),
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
  // Aviso do Windows assim que uma versão nova é encontrada; clicar traz o sistema para a frente (a faixa no topo tem o botão de baixar).
  aoDescobrir: ({ versao }) => {
    if (!Notification.isSupported()) return;
    const aviso = new Notification({ title: 'Nova versão do LocaGest', body: `A versão ${versao} está disponível. Abra o sistema para atualizar.` });
    aviso.on('click', () => {
      if (!janela || janela.isDestroyed()) return;
      if (janela.isMinimized()) janela.restore();
      janela.show();
      janela.focus();
    });
    aviso.show();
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
const ALTURA_BARRA = 32;
const SIMBOLOS_ESCURO = '#e8eaf0';
const SIMBOLOS_CLARO = '#23262f';

/** Mica (fundo translúcido do Windows 11) existe a partir da versão 22621 do Windows. */
const TEM_MICA = process.platform === 'win32' && Number(release().split('.')[2]) >= 22621;

function registrarPonteDaJanela() {
  ipcMain.handle('janela:tema', (evento, modo) => {
    if (!doSistema(evento) || !janela || janela.isDestroyed()) return;
    janela.setTitleBarOverlay({ color: '#00000000', symbolColor: modo === 'claro' ? SIMBOLOS_CLARO : SIMBOLOS_ESCURO, height: ALTURA_BARRA });
    // O material Mica segue o tema do Windows; fixamos o tema do app para o fundo combinar com a tela.
    nativeTheme.themeSource = modo === 'claro' ? 'light' : 'dark';
  });
  ipcMain.handle('janela:material', (evento) => doSistema(evento) && TEM_MICA);
}

function registrarPonteDaAtualizacao() {
  ipcMain.handle('atualizacao:estado', (evento) => (doSistema(evento) ? atualizador.estado() : null));
  ipcMain.handle('atualizacao:verificar', async (evento) => (doSistema(evento) ? atualizador.verificar({ manual: true }) : null));
  ipcMain.handle('atualizacao:baixar', async (evento) => (doSistema(evento) ? atualizador.baixar() : null));
  ipcMain.handle('atualizacao:instalar', (evento) => (doSistema(evento) ? atualizador.instalar() : false));
}

/** Ponte do beta e da pasta dos dados (Configurações > Atualização e Configurações > Dados e backup). */
function registrarPonteDosDados() {
  const instaladoBeta = ehVersaoBeta(app.getVersion());
  ipcMain.handle('atualizacao:beta', (evento) => (doSistema(evento) ? { participa: participaDoBeta(), instaladoBeta } : null));
  ipcMain.handle('atualizacao:definir-beta', async (evento, participar) => {
    if (!doSistema(evento) || typeof participar !== 'boolean') return null;
    salvarConfigLocal(PASTA_DO_APP, { participarDoBeta: participar });
    atualizador.definirBeta(participar);
    return { participa: participar, instaladoBeta };
  });

  ipcMain.handle('dados:info', (evento) =>
    doSistema(evento) ? { pasta: pastaDados, pastaPadrao: PASTA_PADRAO_DOS_DADOS, padrao: pastaDados === PASTA_PADRAO_DOS_DADOS, emRede: caminhoDeRede(pastaDados) } : null,
  );
  ipcMain.handle('dados:inspecionar', (evento, pasta) => (doSistema(evento) && typeof pasta === 'string' && isAbsolute(pasta) ? inspecionarPasta(pasta) : null));
  ipcMain.handle('dados:escolher', async (evento) => {
    if (!doSistema(evento) || !janela) return null;
    const r = await dialog.showOpenDialog(janela, { title: 'Escolha a pasta dos dados do LocaGest', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled || !r.filePaths[0] ? null : inspecionarPasta(r.filePaths[0]);
  });
  // Pasta do backup automático: só devolve o caminho; a API confere se dá para gravar e se não é a pasta dos dados.
  ipcMain.handle('backup:escolher-pasta', async (evento) => {
    if (!doSistema(evento) || !janela) return null;
    const r = await dialog.showOpenDialog(janela, { title: 'Escolha a pasta para guardar os backups do LocaGest', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  });
  /** modo "copiar": leva os dados atuais para a pasta (que precisa estar sem banco); "usar": a pasta já tem um banco do LocaGest. */
  ipcMain.handle('dados:aplicar', (evento, pedido) => {
    if (!doSistema(evento) || typeof pedido?.pasta !== 'string' || !isAbsolute(pedido.pasta)) return { erro: 'Ação não permitida.' };
    const pasta = pedido.pasta;
    if (pasta === pastaDados) return { erro: 'Esta já é a pasta dos dados.' };
    const i = inspecionarPasta(pasta);
    if (!i.gravavel) return { erro: 'Não foi possível gravar nesta pasta. Escolha outra ou confira a permissão de acesso.' };
    if (pedido.modo === 'copiar') {
      if (i.temBanco) return { erro: 'Esta pasta já tem um banco de dados do LocaGest. Escolha usar os dados que estão nela.' };
    } else if (pedido.modo === 'usar') {
      if (!i.temBanco) return { erro: 'Não há banco de dados do LocaGest nesta pasta.' };
    } else {
      return { erro: 'Ação não permitida.' };
    }
    salvarConfigLocal(PASTA_DO_APP, {
      pastaDados: pasta === PASTA_PADRAO_DOS_DADOS ? undefined : pasta,
      mover: pedido.modo === 'copiar' ? { de: pastaDados, para: pasta } : undefined,
    });
    reiniciarDepois();
    return { ok: true };
  });
  ipcMain.handle('aplicativo:reiniciar', (evento) => {
    if (!doSistema(evento)) return false;
    reiniciarDepois();
    return true;
  });
}

/** Fecha e abre o aplicativo de novo, devolvendo antes a pasta dos dados (o app.exit não passa pelo encerramento normal). */
function reiniciarDepois() {
  setTimeout(() => {
    liberarPasta(pastaDados);
    app.relaunch();
    app.exit(0);
  }, 800);
}

/**
 * Antes de subir o sistema: conclui a troca de pasta (copia os dados para a nova) e assume a pasta, para dois computadores
 * não abrirem o mesmo banco ao mesmo tempo. Devolve false se o aplicativo deve fechar.
 */
async function prepararDados() {
  const { mover } = lerConfigLocal(PASTA_DO_APP);
  if (mover) {
    try {
      copiarDados(mover.de, mover.para);
      salvarConfigLocal(PASTA_DO_APP, { mover: undefined });
    } catch (erro) {
      // Volta para a pasta de antes: nada se perde e o sistema abre normalmente.
      salvarConfigLocal(PASTA_DO_APP, { mover: undefined, pastaDados: mover.de === PASTA_PADRAO_DOS_DADOS ? undefined : mover.de });
      dialog.showErrorBox(
        'LocaGest',
        `Não foi possível copiar os dados para a pasta escolhida.\n\n${erro?.message ?? erro}\n\nO sistema continuará usando a pasta anterior.`,
      );
      app.relaunch();
      app.exit(0);
      return false;
    }
  }
  for (;;) {
    const r = assumirPasta(pastaDados);
    if (r.ok) break;
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      title: 'LocaGest',
      message: 'Os dados estão em uso em outro computador',
      detail: `A pasta ${pastaDados} está aberta no computador "${r.computador}". Dois computadores não podem usar o mesmo banco ao mesmo tempo, porque os dados podem se corromper.\n\nFeche o LocaGest lá e tente de novo.`,
      buttons: ['Tentar de novo', 'Sair'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 1) return false;
  }
  setInterval(() => bater(pastaDados), INTERVALO_DA_BATIDA_MS).unref();
  app.on('will-quit', () => liberarPasta(pastaDados));
  return true;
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

// O instalado exige licença ativada. Rodando do código-fonte (pnpm dev) não exige, a não ser que se peça para testar com o argumento `--exigir-licenca` (uma variável de ambiente ficaria ligada no terminal e enganaria).
const EXIGE_LICENCA = app.isPackaged || process.argv.includes('--exigir-licenca');

/**
 * Abertura animada (a marca se desenha) enquanto o sistema carrega. Dura pelo menos `ABERTURA_MIN_MS`, que é o tempo da animação:
 * a janela seguinte (ativação ou sistema) só aparece depois disso e então a abertura fecha (fechar antes encerraria o app sem janelas).
 */
const ABERTURA_MIN_MS = 5000;
let aberturaDesde = 0;

function abrirAbertura() {
  aberturaDesde = Date.now();
  janelaAbertura = new BrowserWindow({
    width: 520,
    height: 260,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    backgroundColor: '#1d4ed8',
    title: 'LocaGest',
    icon: join(import.meta.dirname, 'icone.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  janelaAbertura.loadFile(join(import.meta.dirname, 'abertura', 'abertura.html'));
}

/** Mostra a janela quando a animação já terminou e fecha a abertura. */
async function mostrarAposAbertura(janelaPronta) {
  const falta = ABERTURA_MIN_MS - (Date.now() - aberturaDesde);
  if (falta > 0) await new Promise((r) => setTimeout(r, falta));
  if (janelaPronta.isDestroyed()) return;
  janelaPronta.show();
  // A abertura e a tela de ativação ("terminando de configurar") só saem depois que a janela seguinte está visível:
  // fechar antes encerraria o app sem janelas.
  for (const outra of [janelaAbertura, janelaAtivacao]) if (outra && outra !== janelaPronta && !outra.isDestroyed()) outra.close();
}

/**
 * Primeira abertura: o instalador não cria mais o administrador. Sem banco e sem `admin-inicial.txt` (instalação antiga que
 * ainda o deixou pendente), a janela começa pelas boas-vindas e pela criação do administrador e só então pede a chave.
 * A conta vai para o mesmo `admin-inicial.txt`, que a API consome (cria o administrador e apaga o arquivo).
 */
const ARQUIVO_ADMIN_INICIAL = join(app.getPath('userData'), 'admin-inicial.txt');
const precisaDeContaInicial = () => !existsSync(join(pastaDados, 'locagest.db')) && !existsSync(ARQUIVO_ADMIN_INICIAL);

/** Confere o administrador informado e grava o arquivo da conta inicial. Devolve `{ erro }` ou a conta já normalizada. */
function gravarContaInicial(pedido) {
  const conta = validarContaInicial(pedido);
  if (conta.erro) return conta;
  mkdirSync(app.getPath('userData'), { recursive: true });
  writeFileSync(ARQUIVO_ADMIN_INICIAL, textoDaContaInicial(conta), { mode: 0o600 });
  return conta;
}

/**
 * Login e senha do administrador recém-criado, só na memória e só até o sistema abrir: com eles o app entra sozinho depois da
 * configuração, sem pedir a senha que a pessoa acabou de digitar. Nunca vão para disco além do arquivo que a API apaga.
 */
let credenciaisIniciais = null;

/** Tempo mínimo da tela "terminando de configurar", para a pessoa ler as etapas em vez de ver um piscar. */
const PREPARANDO_MIN_MS = 3000;
let preparandoDesde = 0;

/** Conta para a tela de ativação em que etapa o sistema está sendo preparado (a barra de progresso e a mensagem). */
function informarProgresso(etapa) {
  if (janelaAtivacao && !janelaAtivacao.isDestroyed()) janelaAtivacao.webContents.send('licenca:progresso', etapa);
}

/**
 * Abre a janela de boas-vindas e ativação: [boas-vindas e administrador, se ainda não há usuário] e depois a chave.
 * Resolve `true` quando tudo foi concluído e `false` se a janela for fechada antes.
 */
function pedirAtivacao({ comConta, comLicenca }) {
  const pastaDados = app.getPath('userData');
  return new Promise((resolver) => {
    let precisaConta = comConta;
    ipcMain.handle('licenca:estado', () => ({ precisaConta, precisaLicenca: comLicenca }));
    ipcMain.handle('licenca:salvar-conta', async (_evento, pedido) => {
      const gravada = gravarContaInicial(pedido);
      if (gravada.erro) return { erro: gravada.erro };
      credenciaisIniciais = { login: gravada.login, senha: gravada.senha };
      precisaConta = false;
      // Sem licença a exigir (rodando do código-fonte) ou já licenciado (reinstalação com a licença no lugar): não há o que ativar.
      const licenciado = !comLicenca || (await estaLicenciado(pastaDados));
      if (licenciado) {
        preparandoDesde = Date.now();
        resolver(true);
      }
      return { ok: true, licenciado };
    });
    ipcMain.handle('licenca:nome', () => nomeSugerido());
    ipcMain.handle('licenca:ativar', async (_evento, pedido) => {
      const texto = (v) => (typeof v === 'string' ? v : '');
      const r = await ativar(pastaDados, {
        chave: texto(pedido?.chave),
        nome: texto(pedido?.nome).trim(),
        // E-mail do administrador escolhido na criação da conta: o servidor o vincula à chave na primeira ativação.
        email: emailDoAdminInicial(join(pastaDados, 'admin-inicial.txt')),
        substituir: pedido?.substituir === undefined ? undefined : texto(pedido.substituir),
      }, { protecao });
      if (r.ok) {
        preparandoDesde = Date.now();
        resolver(true);
      }
      return r;
    });
    Menu.setApplicationMenu(null);
    janelaAtivacao = new BrowserWindow({
      width: 940,
      height: 640,
      resizable: false,
      show: false,
      title: 'LocaGest',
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
    janelaAtivacao.once('ready-to-show', () => mostrarAposAbertura(janelaAtivacao));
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
  // Em desenvolvimento (scripts/dev.mjs) a porta é fixa, para o Vite repassar /api para ela.
  const porta = Number(process.env.LOCAGEST_DEV_API_PORTA) || (await portaLivre());
  // Mesmos ajustes do .env, só que fixos para o app: dados na pasta do usuário e só acessível neste computador.
  process.env.PORT = String(porta);
  process.env.HOST = HOST;
  process.env.DATA_DIR = pastaDados;
  // Pasta em rede: o modo WAL do SQLite não funciona por rede; usa o modo tradicional (mais lento, porém seguro).
  process.env.SQLITE_JOURNAL_MODE = caminhoDeRede(pastaDados) ? 'delete' : 'wal';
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
  // A raiz pode nem ter tela (em desenvolvimento ela vem do Vite): espera pela rota pública da versão.
  await esperarApi(`${url}/api/versao`);
  // Em desenvolvimento a tela vem do Vite (recarrega ao salvar); a API continua a embutida.
  return { url: process.env.LOCAGEST_DEV_URL ?? url, senhaProvisoria };
}

/** Abre o sistema. Com `cookie` (login automático da primeira configuração), a sessão já nasce aberta. */
async function abrirJanela(url, cookie) {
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
    // Com Mica a janela é transparente e o Windows pinta o fundo; sem Mica, uma cor sólida igual à do tema.
    ...(TEM_MICA ? { backgroundMaterial: 'mica', backgroundColor: '#00000000' } : { backgroundColor: nativeTheme.shouldUseDarkColors ? '#202020' : '#f3f3f3' }),
    webPreferences: {
      preload: join(import.meta.dirname, 'licenca', 'preload-app.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  origemDoSistema = new URL(url).origin;
  if (process.env.LOCAGEST_DEV_URL) {
    // Desenvolvimento: console do navegador aberto ao lado e repetido no terminal, e o nome da janela avisa.
    janela.setTitle('LocaGest (desenvolvimento)');
    janela.webContents.openDevTools({ mode: 'detach' });
    janela.webContents.on('console-message', (e) => console.log(`[tela:${['verbose', 'info', 'aviso', 'erro'][e.level] ?? e.level}] ${e.message}`));
  }
  janela.once('ready-to-show', () => mostrarAposAbertura(janela));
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
  if (cookie) {
    await janela.webContents.session.cookies.set({ url, ...cookie, httpOnly: true, sameSite: 'strict', path: '/' });
  }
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
  registrarPonteDosDados();
  registrarPonteDaJanela();
  abrirAbertura();
  try {
    const comConta = precisaDeContaInicial();
    const comLicenca = EXIGE_LICENCA && !(await estaLicenciado(app.getPath('userData')));
    if ((comConta || comLicenca) && !(await pedirAtivacao({ comConta, comLicenca }))) return app.quit();
    informarProgresso('banco');
    if (!(await prepararDados())) return app.quit();
    informarProgresso('sistema');
    const { url, senhaProvisoria } = await iniciarApi();
    // Primeira configuração: entra sozinho com o administrador que acabou de ser criado.
    let cookie = null;
    if (credenciaisIniciais) {
      informarProgresso('entrando');
      cookie = await entrarAutomaticamente(url, credenciaisIniciais);
      credenciaisIniciais = null;
    }
    // A tela "terminando de configurar" fica visível por um tempo mínimo, para dar para ler as etapas.
    const falta = preparandoDesde + PREPARANDO_MIN_MS - Date.now();
    if (preparandoDesde > 0 && falta > 0) await new Promise((r) => setTimeout(r, falta));
    await abrirJanela(url, cookie);
    atualizador.iniciar();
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
