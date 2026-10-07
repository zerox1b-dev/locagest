/**
 * Edições de texto do editor de modelos. Funções puras: recebem o texto e a seleção e devolvem o
 * novo texto com a nova seleção, para a tela só aplicar e para dar para testar sem navegador.
 */

export interface Edicao {
  texto: string;
  inicio: number;
  fim: number;
}

const PREFIXO_DE_LINHA = /^(#{1,2}\s+|-\s+)/;

/** Liga ou desliga um prefixo ("# ", "## ", "- ") em todas as linhas tocadas pela seleção. */
export function alternarPrefixoDeLinha(texto: string, inicio: number, fim: number, prefixo: string): Edicao {
  const comecoBloco = texto.lastIndexOf('\n', inicio - 1) + 1;
  const fimIdx = texto.indexOf('\n', Math.max(fim, inicio));
  const fimBloco = fimIdx === -1 ? texto.length : fimIdx;

  const linhas = texto.slice(comecoBloco, fimBloco).split('\n');
  const todasJaTem = linhas.filter((l) => l.trim() !== '').every((l) => l.startsWith(prefixo));
  const novas = linhas.map((l) => {
    if (l.trim() === '') return l;
    return todasJaTem ? l.slice(prefixo.length) : prefixo + l.replace(PREFIXO_DE_LINHA, '');
  });

  const novoBloco = novas.join('\n');
  return {
    texto: texto.slice(0, comecoBloco) + novoBloco + texto.slice(fimBloco),
    inicio: comecoBloco,
    fim: comecoBloco + novoBloco.length,
  };
}

/** Envolve a seleção (ou um texto de exemplo, já selecionado) com marcas como `**`. */
export function envolverSelecao(texto: string, inicio: number, fim: number, marca: string, exemplo: string): Edicao {
  const escolhido = texto.slice(inicio, fim);
  const miolo = escolhido === '' ? exemplo : escolhido;
  const novo = texto.slice(0, inicio) + marca + miolo + marca + texto.slice(fim);
  return { texto: novo, inicio: inicio + marca.length, fim: inicio + marca.length + miolo.length };
}

/** Insere um trecho na seleção, com o cursor logo depois dele. */
export function inserirNoCursor(texto: string, inicio: number, fim: number, trecho: string): Edicao {
  const posicao = inicio + trecho.length;
  return { texto: texto.slice(0, inicio) + trecho + texto.slice(fim), inicio: posicao, fim: posicao };
}

/** Insere um bloco que precisa de uma linha só para ele (tabela de itens, assinaturas). */
export function inserirBloco(texto: string, inicio: number, fim: number, bloco: string): Edicao {
  const antes = texto.slice(0, inicio);
  const depois = texto.slice(fim);
  const separadorAntes = antes === '' || antes.endsWith('\n\n') ? '' : antes.endsWith('\n') ? '\n' : '\n\n';
  const separadorDepois = depois.startsWith('\n\n') ? '' : depois.startsWith('\n') ? '\n' : depois === '' ? '\n' : '\n\n';
  const trecho = separadorAntes + bloco + separadorDepois;
  const posicao = inicio + trecho.length;
  return { texto: antes + trecho + depois, inicio: posicao, fim: posicao };
}

/** Posição de início e fim (sem a quebra) da linha `linha` (a partir de 1). */
export function limitesDaLinha(texto: string, linha: number): [number, number] {
  let inicio = 0;
  for (let i = 1; i < linha; i++) {
    const proxima = texto.indexOf('\n', inicio);
    if (proxima === -1) return [texto.length, texto.length];
    inicio = proxima + 1;
  }
  const fim = texto.indexOf('\n', inicio);
  return [inicio, fim === -1 ? texto.length : fim];
}
