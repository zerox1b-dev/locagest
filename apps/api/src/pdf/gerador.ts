import { chromium, type Browser } from 'playwright-core';
import { ErroNegocio } from '../erros';

/** Converte um HTML completo em PDF. Trocável (e falsificável nos testes). */
export interface GeradorPdf {
  gerar(html: string): Promise<Buffer>;
  fechar(): Promise<void>;
}

/**
 * PDF pelo Chromium (Playwright), para ficar igual à tela. O navegador é aberto uma vez e
 * reaproveitado; um limite de gerações simultâneas evita que um pico de uso derrube a máquina.
 */
export class GeradorPdfChromium implements GeradorPdf {
  private navegador: Promise<Browser> | null = null;
  private emAndamento = 0;
  private fila: (() => void)[] = [];

  constructor(
    private readonly limite = 2,
    /** Caminho de um Chromium/Chrome/Edge já instalado; sem ele, usa o baixado pelo Playwright. */
    private readonly executavel: string | undefined = process.env.PDF_BROWSER_PATH || undefined,
  ) {}

  private abrir(): Promise<Browser> {
    this.navegador ??= chromium
      .launch({ headless: true, executablePath: this.executavel })
      .then((b) => {
        b.on('disconnected', () => {
          this.navegador = null;
        });
        return b;
      })
      .catch((e: unknown) => {
        this.navegador = null;
        const msg = e instanceof Error ? e.message : '';
        if (/Executable doesn't exist|executable/i.test(msg)) {
          throw new ErroNegocio(
            'O gerador de PDF (Chromium) não está instalado neste computador. Rode "pnpm pdf:instalar" na pasta do projeto e tente de novo.',
            503,
          );
        }
        throw e;
      });
    return this.navegador;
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

  async gerar(html: string): Promise<Buffer> {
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

/** Para testes: devolve um "PDF" mínimo e guarda o último HTML recebido. */
export class GeradorPdfFalso implements GeradorPdf {
  ultimoHtml = '';
  chamadas = 0;
  falhar = false;

  async gerar(html: string): Promise<Buffer> {
    this.chamadas++;
    this.ultimoHtml = html;
    if (this.falhar) throw new ErroNegocio('Falha simulada ao gerar o PDF.', 503);
    return Buffer.from(`%PDF-1.4 falso ${this.chamadas}\n${html.length}`);
  }

  async fechar(): Promise<void> {}
}
