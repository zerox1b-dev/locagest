import { chromium, type Browser, type LaunchOptions } from 'playwright-core';
import { ErroNegocio } from '../erros';
import { escapar } from './comum';
import { instalarChromiumDoPlaywright } from './instalar-chromium';

export interface OpcoesPdf {
  /** Texto do rodapé (à esquerda); com ele, cada página também mostra "Página X de Y". */
  rodape?: string;
}

/** Converte um HTML completo em PDF. Trocável (e falsificável nos testes). */
export interface GeradorPdf {
  gerar(html: string, opcoes?: OpcoesPdf): Promise<Buffer>;
  /** Deixa o gerador pronto ao iniciar o sistema (baixa o que faltar). Opcional. */
  preparar?(): Promise<void>;
  fechar(): Promise<void>;
}

/** Abre o navegador; trocável para os testes. */
export type Lancador = (opcoes: LaunchOptions) => Promise<Browser>;
/** Baixa o Chromium; trocável para os testes. */
export type Instalador = () => Promise<void>;

export interface DependenciasDoGerador {
  lancar?: Lancador;
  instalar?: Instalador;
  /** Navegadores já instalados no computador, usados enquanto o Chromium próprio não está pronto. */
  canais?: string[];
  /** Mensagens para o terminal (padrão: console.log). */
  informar?: (mensagem: string) => void;
}

const falta = (e: unknown) => e instanceof Error && /executable doesn't exist/i.test(e.message);
const primeiraLinha = (e: unknown) => (e instanceof Error ? (e.message.split('\n')[0] ?? e.message) : 'erro desconhecido');

/**
 * PDF pelo Chromium (Playwright), para ficar igual à tela. O navegador é aberto uma vez e
 * reaproveitado; um limite de gerações simultâneas evita que um pico de uso derrube a máquina.
 *
 * O cliente não precisa instalar nada: ao iniciar o sistema (`preparar`) o Chromium é conferido e
 * baixado se faltar, e, se um PDF for pedido antes de o download terminar, usa o Edge ou o Chrome do
 * próprio computador (no Windows o Edge já vem instalado) ou espera o download acabar.
 */
export class GeradorPdfChromium implements GeradorPdf {
  private navegador: Promise<Browser> | null = null;
  private instalacao: Promise<void> | null = null;
  private emAndamento = 0;
  private fila: (() => void)[] = [];
  private readonly lancar: Lancador;
  private readonly instalar: Instalador;
  private readonly canais: string[];
  private readonly informar: (mensagem: string) => void;

  constructor(
    private readonly limite = 2,
    /** Caminho de um Chromium/Chrome/Edge já instalado; sem ele, usa o baixado pelo Playwright. */
    private readonly executavel: string | undefined = process.env.PDF_BROWSER_PATH || undefined,
    deps: DependenciasDoGerador = {},
  ) {
    this.lancar = deps.lancar ?? ((opcoes) => chromium.launch(opcoes));
    this.instalar = deps.instalar ?? instalarChromiumDoPlaywright;
    this.canais = deps.canais ?? ['msedge', 'chrome'];
    this.informar = deps.informar ?? ((mensagem) => console.log(mensagem));
  }

  /** Chamar ao iniciar o sistema: confere o Chromium e baixa se faltar. Nunca lança erro. */
  async preparar(): Promise<void> {
    if (this.executavel) return;
    try {
      await (await this.lancar({ headless: true })).close();
      return;
    } catch (e) {
      if (!falta(e)) {
        this.informar(`Gerador de PDF: não foi possível abrir o navegador (${primeiraLinha(e)}).`);
        return;
      }
    }
    this.informar('Gerador de PDF: baixando o Chromium (só na primeira vez; precisa de internet e pode levar alguns minutos)...');
    try {
      await this.instalarChromium();
      this.informar('Gerador de PDF: pronto.');
    } catch (e) {
      this.informar(
        `Gerador de PDF: não foi possível baixar o Chromium (${primeiraLinha(e)}). Sem internet? O sistema tenta de novo quando um PDF for pedido.`,
      );
    }
  }

  /** Uma instalação por vez; depois de acabar (ou falhar) outra pode começar. */
  private instalarChromium(): Promise<void> {
    this.instalacao ??= this.instalar().finally(() => {
      this.instalacao = null;
    });
    return this.instalacao;
  }

  private abrir(): Promise<Browser> {
    this.navegador ??= this.abrirNavegador()
      .then((b) => {
        b.on('disconnected', () => {
          this.navegador = null;
        });
        return b;
      })
      .catch((e: unknown) => {
        this.navegador = null;
        throw e;
      });
    return this.navegador;
  }

  private async abrirNavegador(): Promise<Browser> {
    if (this.executavel) return this.lancar({ headless: true, executablePath: this.executavel });
    try {
      return await this.lancar({ headless: true });
    } catch (e) {
      if (!falta(e)) throw e;
    }
    // O Chromium próprio ainda não está aqui: tenta o Edge ou o Chrome do computador, para ninguém esperar.
    for (const channel of this.canais) {
      try {
        return await this.lancar({ headless: true, channel });
      } catch {
        // este não está instalado; tenta o próximo
      }
    }
    try {
      await this.instalarChromium();
    } catch {
      throw new ErroNegocio(
        'Não foi possível preparar o gerador de PDF. Confira a conexão com a internet e tente de novo: o sistema baixa o que falta sozinho.',
        503,
      );
    }
    return this.lancar({ headless: true });
  }

  private async esperarVaga(): Promise<void> {
    if (this.emAndamento < this.limite) {
      this.emAndamento++;
      return;
    }
    await new Promise<void>((resolve) => this.fila.push(resolve));
  }

  private liberarVaga(): void {
    const proximo = this.fila.shift();
    if (proximo) proximo();
    else this.emAndamento--;
  }

  async gerar(html: string, opcoes: OpcoesPdf = {}): Promise<Buffer> {
    await this.esperarVaga();
    try {
      const navegador = await this.abrir();
      const pagina = await navegador.newPage();
      try {
        await pagina.setContent(html, { waitUntil: 'load' });
        await pagina.evaluate('document.fonts.ready');
        const pdf = await pagina.pdf({
          format: 'A4',
          printBackground: true,
          ...(opcoes.rodape === undefined ? {} : { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: modeloRodape(opcoes.rodape) }),
          margin: { top: '16mm', bottom: '18mm', left: '14mm', right: '14mm' },
        });
        return Buffer.from(pdf);
      } finally {
        await pagina.close();
      }
    } finally {
      this.liberarVaga();
    }
  }

  async fechar(): Promise<void> {
    const navegador = this.navegador;
    this.navegador = null;
    if (navegador) await (await navegador).close().catch(() => undefined);
  }
}

/** Rodapé do Chromium: o estilo precisa vir no próprio modelo (ele não herda o CSS da página). */
function modeloRodape(texto: string): string {
  return `<div style="width:100%;padding:0 14mm;font-family:Arial,sans-serif;font-size:8px;color:#6b7280;display:flex;justify-content:space-between"><span>${escapar(texto)}</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`;
}

/** Para testes: devolve um "PDF" mínimo e guarda o último HTML recebido. */
export class GeradorPdfFalso implements GeradorPdf {
  ultimoHtml = '';
  ultimasOpcoes: OpcoesPdf | undefined;
  chamadas = 0;
  falhar = false;

  async gerar(html: string, opcoes?: OpcoesPdf): Promise<Buffer> {
    this.chamadas++;
    this.ultimoHtml = html;
    this.ultimasOpcoes = opcoes;
    if (this.falhar) throw new ErroNegocio('Falha simulada ao gerar o PDF.', 503);
    return Buffer.from(`%PDF-1.4 falso ${this.chamadas}\n${html.length}`);
  }

  async fechar(): Promise<void> {}
}
