import { app, BrowserWindow, dialog, Menu, shell } from 'electron';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';

if (!app.requestSingleInstanceLock()) app.quit();

// Pasta de dados fixa e com nome amigável: %APPDATA%\LocaGest (não depende do nome do pacote).
app.setPath('userData', join(app.getPath('appData'), 'LocaGest'));

let janela;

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
  // "Usar sem login de usuário" marcado no instalador: ele grava este marcador e o sistema abre direto, sem tela de entrada.
  process.env.SEM_LOGIN = existsSync(join(app.getPath('userData'), 'sem-login.flag')) ? '1' : '0';
  // Se o sistema criar o administrador padrão (sem login escolhido na instalação), a senha provisória só
  // sai no terminal; aqui ela é capturada para ser mostrada ao usuário.
  let senhaProvisoria;
  const logOriginal = console.log;
  console.log = (...partes) => {
    const achada = String(partes[0]).match(/senha provisória: (S+)/);
    if (achada) senhaProvisoria = achada[1];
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
  });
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
  try {
    const { url, senhaProvisoria } = await iniciarApi();
    abrirJanela(url);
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
