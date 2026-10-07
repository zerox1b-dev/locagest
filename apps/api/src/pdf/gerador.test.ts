import type { Browser, LaunchOptions } from 'playwright-core';
import { describe, expect, it, vi } from 'vitest';
import { GeradorPdfChromium, type Instalador, type Lancador } from './gerador';

const FALTA = () => new Error("browserType.launch: Executable doesn't exist at C:\\x\\chrome.exe\nPlease run: npx playwright install");

/** Navegador de mentira: gera "PDF" e marca qual veio de onde. */
function navegadorFalso(origem: string) {
  const pagina = {
    setContent: vi.fn(async () => undefined),
    evaluate: vi.fn(async () => undefined),
    pdf: vi.fn(async () => Uint8Array.from(Buffer.from(`pdf-de-${origem}`))),
    close: vi.fn(async () => undefined),
  };
  return { on: vi.fn(), newPage: vi.fn(async () => pagina), close: vi.fn(async () => undefined) } as unknown as Browser;
}

const texto = (b: Buffer) => b.toString();

/** Computador onde só o que está em `disponiveis` abre (ex.: ['bundled'], ['msedge'], []). */
function computador(disponiveis: string[], extra: { jaInstalado?: () => boolean } = {}) {
  const abertos: string[] = [];
  const lancar: Lancador = vi.fn(async (o: LaunchOptions) => {
    const alvo = o.executablePath ? 'executavel' : (o.channel ?? 'bundled');
    const ok = alvo === 'bundled' ? disponiveis.includes('bundled') || (extra.jaInstalado?.() ?? false) : disponiveis.includes(alvo);
    if (!ok) throw alvo === 'bundled' ? FALTA() : new Error(`Chromium distribution '${alvo}' is not found`);
    abertos.push(alvo);
    return navegadorFalso(alvo);
  });
  return { lancar, abertos };
}

describe('GeradorPdfChromium: o cliente não precisa instalar nada', () => {
  it('com o Chromium já instalado, só usa ele (sem baixar nem procurar Edge)', async () => {
    const pc = computador(['bundled']);
    const instalar = vi.fn<Instalador>(async () => undefined);
    const g = new GeradorPdfChromium(2, undefined, { lancar: pc.lancar, instalar, informar: () => undefined });
    expect(texto(await g.gerar('<p>x</p>'))).toBe('pdf-de-bundled');
    expect(instalar).not.toHaveBeenCalled();
    expect(pc.abertos).toEqual(['bundled']);
  });

  it('sem Chromium, mas com Edge no computador: gera na hora, sem esperar download', async () => {
    const pc = computador(['msedge']);
    const instalar = vi.fn<Instalador>(async () => undefined);
    const g = new GeradorPdfChromium(2, undefined, { lancar: pc.lancar, instalar, informar: () => undefined });
    expect(texto(await g.gerar('<p>x</p>'))).toBe('pdf-de-msedge');
    expect(instalar).not.toHaveBeenCalled();
  });

  it('sem Chromium e sem nenhum navegador: baixa sozinho, uma vez só, mesmo com vários PDFs pedidos juntos', async () => {
    let instalado = false;
    const pc = computador([], { jaInstalado: () => instalado });
    const instalar = vi.fn<Instalador>(async () => {
      await new Promise((r) => setTimeout(r, 20));
      instalado = true;
    });
    const g = new GeradorPdfChromium(3, undefined, { lancar: pc.lancar, instalar, informar: () => undefined });
    const pdfs = await Promise.all([g.gerar('<p>1</p>'), g.gerar('<p>2</p>'), g.gerar('<p>3</p>')]);
    expect(pdfs.map(texto)).toEqual(['pdf-de-bundled', 'pdf-de-bundled', 'pdf-de-bundled']);
    expect(instalar).toHaveBeenCalledTimes(1);
  });

  it('download falhou (sem internet): avisa em português e tenta de novo no próximo PDF', async () => {
    let instalado = false;
    let tentativas = 0;
    const pc = computador([], { jaInstalado: () => instalado });
    const instalar: Instalador = async () => {
      tentativas++;
      if (tentativas === 1) throw new Error('getaddrinfo ENOTFOUND cdn.playwright.dev');
      instalado = true;
    };
    const g = new GeradorPdfChromium(2, undefined, { lancar: pc.lancar, instalar, informar: () => undefined });

    await expect(g.gerar('<p>x</p>')).rejects.toMatchObject({ status: 503, message: expect.stringContaining('conexão com a internet') });
    expect(texto(await g.gerar('<p>x</p>'))).toBe('pdf-de-bundled');
    expect(tentativas).toBe(2);
  });

  it('erro que não é "navegador faltando" aparece como está, sem baixar nada', async () => {
    const lancar: Lancador = async () => {
      throw new Error('Falha estranha ao abrir');
    };
    const instalar = vi.fn<Instalador>(async () => undefined);
    const g = new GeradorPdfChromium(2, undefined, { lancar, instalar, informar: () => undefined });
    await expect(g.gerar('<p>x</p>')).rejects.toThrow('Falha estranha');
    expect(instalar).not.toHaveBeenCalled();
  });

  it('respeita o caminho de navegador informado (PDF_BROWSER_PATH), sem procurar nem baixar', async () => {
    const pc = computador(['executavel']);
    const instalar = vi.fn<Instalador>(async () => undefined);
    const g = new GeradorPdfChromium(2, 'C:\\Navegador\\chrome.exe', { lancar: pc.lancar, instalar, informar: () => undefined });
    expect(texto(await g.gerar('<p>x</p>'))).toBe('pdf-de-executavel');
    await g.preparar();
    expect(instalar).not.toHaveBeenCalled();
  });
});

describe('preparar (ao iniciar o sistema)', () => {
  it('Chromium presente: confere em silêncio e não baixa', async () => {
    const pc = computador(['bundled']);
    const instalar = vi.fn<Instalador>(async () => undefined);
    const mensagens: string[] = [];
    await new GeradorPdfChromium(2, undefined, { lancar: pc.lancar, instalar, informar: (m) => mensagens.push(m) }).preparar();
    expect(instalar).not.toHaveBeenCalled();
    expect(mensagens).toEqual([]);
  });

  it('Chromium faltando: baixa e avisa no terminal, sem lançar erro', async () => {
    let instalado = false;
    const pc = computador([], { jaInstalado: () => instalado });
    const instalar = vi.fn<Instalador>(async () => {
      instalado = true;
    });
    const mensagens: string[] = [];
    await new GeradorPdfChromium(2, undefined, { lancar: pc.lancar, instalar, informar: (m) => mensagens.push(m) }).preparar();
    expect(instalar).toHaveBeenCalledTimes(1);
    expect(mensagens[0]).toContain('baixando o Chromium');
    expect(mensagens.at(-1)).toContain('pronto');
  });

  it('sem internet: só avisa; o sistema continua de pé', async () => {
    const pc = computador([]);
    const instalar: Instalador = async () => {
      throw new Error('sem rede');
    };
    const mensagens: string[] = [];
    await expect(
      new GeradorPdfChromium(2, undefined, { lancar: pc.lancar, instalar, informar: (m) => mensagens.push(m) }).preparar(),
    ).resolves.toBeUndefined();
    expect(mensagens.at(-1)).toContain('não foi possível baixar');
  });
});
