// Atualização automática do desktop. Procura versões novas num repositório público de downloads (GitHub Releases),
// avisa o sistema, baixa só quando a pessoa pede e só instala o que estiver assinado com a chave do LocaGest.
// Tudo que depende do Electron entra por parâmetro, para dar para testar sem abrir o aplicativo.
import { motivoDaRecusa, sha512DoArquivo } from './assinatura.mjs';
import { ehVersaoBeta } from './chave-publica.mjs';
import { ehMaisAntiga } from './versoes.mjs';

/**
 * Onde ficam as versões publicadas (repositórios públicos só com os instaladores). Windows e Linux são dois aplicativos, cada um
 * com o seu repositório: assim o atualizador de um nunca encontra a release do outro.
 */
export const REPOSITORIOS_ATUALIZACOES = {
  win32: { owner: 'zerox1b-dev', repo: 'locagest-releases-windows' },
  linux: { owner: 'zerox1b-dev', repo: 'locagest-releases-linux' },
};
export const repositorioDaPlataforma = (plataforma) => REPOSITORIOS_ATUALIZACOES[plataforma] ?? REPOSITORIOS_ATUALIZACOES.win32;
export const REPOSITORIO_ATUALIZACOES = repositorioDaPlataforma(process.platform);

// Procura de 15 em 15 minutos: uma versão nova aparece (faixa no topo e aviso do Windows) pouco depois de sair.
export const INTERVALO_VERIFICACAO_MS = 15 * 60 * 1000;
export const ESPERA_PRIMEIRA_VERIFICACAO_MS = 10 * 1000;

/** Estados que a tela mostra: inativo, verificando, atualizado, disponivel, baixando, pronta, erro. */
const estadoInicial = (versaoAtual, disponivel, beta) => ({
  beta,
  /** A versão oferecida é anterior à instalada (quem saiu do beta volta para a última versão final). */
  rebaixa: false,
  estado: disponivel ? 'atualizado' : 'indisponivel',
  versaoAtual,
  versaoNova: null,
  novidades: null,
  progresso: 0,
  erro: null,
  verificadoEm: null,
});

/** Notas de versão chegam como texto ou como lista (uma por versão); a tela quer só texto. */
function textoDasNovidades(notas) {
  if (!notas) return null;
  const texto = Array.isArray(notas) ? notas.map((n) => n?.note ?? '').join('\n') : String(notas);
  const limpo = texto.replace(/<[^>]*>/g, '').trim();
  return limpo || null;
}

/**
 * @param {object} p
 * @param {import('node:events').EventEmitter & Record<string, any>} p.autoUpdater  electron-updater (ou um falso nos testes)
 * @param {string} p.versaoAtual
 * @param {boolean} p.ativo  false quando roda do código-fonte: não há o que atualizar
 * @param {(url: string) => Promise<unknown>} p.buscarJson  baixa o assinatura.json
 * @param {(versao: string) => string} p.urlDaAssinatura
 * @param {string | ((versao: string) => string)} p.chavePublicaBase64  chave única, ou uma função que escolhe a chave pela versão baixada (estável ou beta)
 * @param {(estado: object) => void} p.aoMudar  chamado a cada mudança de estado (a janela recebe)
 * @param {(arquivo: string) => Promise<void>} [p.descartar]  apaga o instalador baixado que foi recusado
 * @param {boolean} [p.permitirPrerelease]  true no canal beta (as Releases beta são marcadas como pré-lançamento)
 * @param {(aviso: { versao: string; novidades: string | null }) => void} [p.aoDescobrir]  chamado uma vez por versão nova encontrada (aviso do sistema)
 */
export function criarAtualizador({ autoUpdater, versaoAtual, ativo, buscarJson, urlDaAssinatura, chavePublicaBase64, aoMudar, descartar, aoDescobrir, permitirPrerelease = false }) {
  let estado = estadoInicial(versaoAtual, ativo, permitirPrerelease);
  let temporizador;
  let verificando = false;
  /** Versão que já gerou aviso: a procura periódica não repete o aviso da mesma versão. */
  let versaoAvisada = null;

  const definir = (mudancas) => {
    estado = { ...estado, ...mudancas };
    aoMudar(estado);
  };

  autoUpdater.autoDownload = false;
  // Só passa a instalar ao fechar o app depois que a assinatura for conferida.
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = permitirPrerelease;
  const chaveDa = (versao) => (typeof chavePublicaBase64 === 'function' ? chavePublicaBase64(versao) : chavePublicaBase64);
  // Quem está numa versão beta e saiu do beta recebe a última versão final, mesmo que o número dela seja menor que o da beta instalada.
  // Fora esse caso, nunca se volta para uma versão anterior.
  const permiteVoltar = (participaDoBeta) => !participaDoBeta && ehVersaoBeta(versaoAtual);
  autoUpdater.allowDowngrade = permiteVoltar(permitirPrerelease);

  autoUpdater.on('update-available', (info) => {
    definir({ estado: 'disponivel', rebaixa: ehMaisAntiga(info.version, versaoAtual), versaoNova: info.version, novidades: textoDasNovidades(info.releaseNotes), progresso: 0, erro: null });
    if (versaoAvisada !== info.version) {
      versaoAvisada = info.version;
      aoDescobrir?.({ versao: info.version, novidades: estado.novidades });
    }
  });
  autoUpdater.on('update-not-available', () => {
    definir({ estado: 'atualizado', rebaixa: false, versaoNova: null, novidades: null, erro: null });
  });
  autoUpdater.on('download-progress', (p) => {
    definir({ estado: 'baixando', progresso: Math.max(0, Math.min(100, Math.round(p.percent ?? 0))) });
  });
  autoUpdater.on('update-downloaded', async (info) => {
    try {
      const sha512 = await sha512DoArquivo(info.downloadedFile);
      const dados = await buscarJson(urlDaAssinatura(info.version));
      const motivo = motivoDaRecusa(dados, { versao: info.version, sha512, chavePublicaBase64: chaveDa(info.version) });
      if (motivo) {
        await descartar?.(info.downloadedFile);
        autoUpdater.autoInstallOnAppQuit = false;
        definir({ estado: 'erro', progresso: 0, erro: `A atualização foi recusada por segurança (${motivo}). Nada foi instalado.` });
        return;
      }
      autoUpdater.autoInstallOnAppQuit = true;
      definir({ estado: 'pronta', progresso: 100, erro: null });
    } catch {
      definir({ estado: 'erro', progresso: 0, erro: 'Não foi possível conferir a assinatura da atualização. Nada foi instalado; tente de novo.' });
    }
  });
  autoUpdater.on('error', () => {
    // Sem internet ou repositório fora do ar: a verificação em segundo plano não incomoda; a manual avisa.
    verificando = false;
    definir({ estado: 'erro', progresso: 0, erro: 'Não foi possível falar com o servidor de atualizações. Confira a internet e tente de novo.' });
  });

  async function verificar({ manual = false } = {}) {
    if (!ativo || verificando || estado.estado === 'baixando' || estado.estado === 'pronta') return estado;
    verificando = true;
    if (manual) definir({ estado: 'verificando', erro: null });
    try {
      await autoUpdater.checkForUpdates();
      definir({ verificadoEm: new Date().toISOString() });
    } catch {
      if (!manual) definir({ estado: estado.versaoNova ? 'disponivel' : 'atualizado', erro: null });
    } finally {
      verificando = false;
    }
    return estado;
  }

  async function baixar() {
    if (estado.estado !== 'disponivel' && estado.estado !== 'erro') return estado;
    if (!estado.versaoNova) return estado;
    definir({ estado: 'baixando', progresso: 0, erro: null });
    try {
      await autoUpdater.downloadUpdate();
    } catch {
      definir({ estado: 'erro', progresso: 0, erro: 'O download da atualização falhou. Tente de novo.' });
    }
    return estado;
  }

  function instalar() {
    if (estado.estado !== 'pronta') return false;
    // Instalação silenciosa e o app volta a abrir sozinho.
    autoUpdater.quitAndInstall(true, true);
    return true;
  }

  /** Liga ou desliga o recebimento de versões beta (pré-lançamentos). Vale para as próximas verificações. */
  function definirBeta(participar) {
    autoUpdater.allowPrerelease = Boolean(participar);
    autoUpdater.allowDowngrade = permiteVoltar(Boolean(participar));
    definir({ beta: Boolean(participar), rebaixa: estado.estado === 'disponivel' ? false : estado.rebaixa, estado: estado.estado === 'disponivel' ? 'atualizado' : estado.estado, versaoNova: estado.estado === 'disponivel' ? null : estado.versaoNova, novidades: estado.estado === 'disponivel' ? null : estado.novidades });
  }

  function iniciar() {
    if (!ativo) return;
    setTimeout(() => void verificar(), ESPERA_PRIMEIRA_VERIFICACAO_MS).unref?.();
    temporizador = setInterval(() => void verificar(), INTERVALO_VERIFICACAO_MS);
    temporizador.unref?.();
  }

  return { verificar, baixar, instalar, definirBeta, iniciar, estado: () => estado, parar: () => clearInterval(temporizador) };
}
