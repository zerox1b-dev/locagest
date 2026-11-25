/**
 * Formatos do texto de um modelo de contrato:
 *  - Markdown (o de sempre): `# Título`, `## Cláusula`, `- item`, `**negrito**`.
 *  - HTML restrito (editor "Normal", estilo Word): só parágrafos, títulos, listas, negrito, itálico, sublinhado e, em `span`/blocos,
 *    alinhamento, cor, tamanho e família da fonte, tudo de uma lista fechada (o servidor limpa o que não estiver nela).
 * O formato vem escrito no próprio texto: o HTML começa com a marca abaixo; sem a marca é Markdown. Assim modelos e contratos
 * antigos continuam valendo e um contrato guarda o texto no formato em que foi gerado.
 */

export const MARCA_HTML = '<!--locagest:html-->';

/** Famílias de fonte oferecidas no editor (nomes genéricos, para o PDF sair parecido em qualquer computador). */
export const FAMILIAS_DE_FONTE = [
  { chave: 'sem-serifa', rotulo: 'Sem serifa', css: 'Arial, Helvetica, sans-serif' },
  { chave: 'serifada', rotulo: 'Serifada', css: 'Georgia, Times New Roman, serif' },
  { chave: 'monoespacada', rotulo: 'Monoespaçada', css: 'Courier New, monospace' },
] as const;

/** Tamanhos de letra oferecidos (pt). O texto sem tamanho usa o do contrato (10 pt). */
export const TAMANHOS_DE_FONTE_PT = [9, 10, 11, 12, 14, 16, 18, 20, 24] as const;

/** Cores do texto oferecidas no editor (qualquer #rrggbb é aceito, estas são as sugeridas). */
export const CORES_DO_TEXTO = [
  { rotulo: 'Preto', hex: '#1f2937' },
  { rotulo: 'Cinza', hex: '#6b7280' },
  { rotulo: 'Azul', hex: '#1d4ed8' },
  { rotulo: 'Verde', hex: '#15803d' },
  { rotulo: 'Vermelho', hex: '#b91c1c' },
  { rotulo: 'Laranja', hex: '#c2410c' },
] as const;

export const ehCorpoHtml = (corpo: string): boolean => corpo.trimStart().startsWith(MARCA_HTML);

/** O HTML do corpo, sem a marca de formato (Markdown volta como está). */
export const semMarcaHtml = (corpo: string): string => (ehCorpoHtml(corpo) ? corpo.trimStart().slice(MARCA_HTML.length).trimStart() : corpo);

export const comMarcaHtml = (html: string): string => `${MARCA_HTML}\n${html.trim()}`;

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decodificar(t: string): string {
  return t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[e.toLowerCase()] ?? m;
  });
}

const BLOCO_ISOLADO = /^\{\{\s*(?:#se\s+[\w.]+|\/se|tabela_itens|assinaturas)\s*\}\}$/;

/**
 * Markdown do sistema -> HTML do editor. Cada linha com só uma marca do sistema (`{{#se campo}}`, `{{/se}}`, `{{tabela_itens}}`,
 * `{{assinaturas}}`) vira um parágrafo próprio, que é como o editor e o gerador de PDF as enxergam.
 */
export function markdownParaHtml(markdown: string): string {
  const texto = markdown.replace(/\r\n?/g, '\n');
  const saida: string[] = [];
  let paragrafo: string[] = [];
  let lista: string[] = [];
  const inline = (linha: string) => escapar(linha).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const fecharParagrafo = () => {
    if (paragrafo.length > 0) saida.push(`<p>${paragrafo.map(inline).join('<br>')}</p>`);
    paragrafo = [];
  };
  const fecharLista = () => {
    if (lista.length > 0) saida.push(`<ul>${lista.map((i) => `<li><p>${inline(i)}</p></li>`).join('')}</ul>`);
    lista = [];
  };

  for (const bruta of texto.split('\n')) {
    const linha = bruta;
    if (linha.trim() === '') {
      fecharParagrafo();
      fecharLista();
      continue;
    }
    if (BLOCO_ISOLADO.test(linha.trim())) {
      fecharParagrafo();
      fecharLista();
      saida.push(`<p>${escapar(linha.trim())}</p>`);
      continue;
    }
    const titulo = /^(#{1,2})\s+(.+)$/.exec(linha);
    if (titulo) {
      fecharParagrafo();
      fecharLista();
      saida.push(`<h${titulo[1]!.length}>${inline(titulo[2]!)}</h${titulo[1]!.length}>`);
      continue;
    }
    const item = /^\s*-\s+(.+)$/.exec(linha);
    if (item) {
      fecharParagrafo();
      lista.push(item[1]!);
      continue;
    }
    fecharLista();
    paragrafo.push(linha);
  }
  fecharParagrafo();
  fecharLista();
  return saida.join('\n');
}

export interface MarkdownDoHtml {
  markdown: string;
  /** O que o HTML tinha e o Markdown não guarda (aviso ao trocar de modo). */
  perdas: string[];
}

/**
 * HTML do editor -> Markdown do sistema. O HTML aqui é o que o editor e o servidor produzem (lista fechada de tags), então um
 * leitor simples de etiquetas basta. Formatação que o Markdown não tem (fonte, cor, tamanho, alinhamento, itálico, sublinhado,
 * lista numerada) é descartada e entra em `perdas`.
 */
export function htmlParaMarkdown(html: string): MarkdownDoHtml {
  const perdas = new Set<string>();
  const blocos: { tipo: 'p' | 'h1' | 'h2' | 'li'; texto: string }[] = [];
  const ctx: { atual: { tipo: 'p' | 'h1' | 'h2' | 'li'; texto: string } | null } = { atual: null };
  let negrito = 0;

  const abrir = (tipo: 'p' | 'h1' | 'h2' | 'li') => {
    if (ctx.atual && ctx.atual.tipo === 'li' && tipo === 'p') return; // <li><p>: o texto continua no item
    ctx.atual = { tipo, texto: '' };
    blocos.push(ctx.atual);
  };
  const anotarEstilo = (atributos: string) => {
    const estilo = /style\s*=\s*"([^"]*)"/i.exec(atributos)?.[1] ?? '';
    if (/text-align\s*:\s*(center|right|justify)/i.test(estilo)) perdas.add('alinhamento do texto');
    if (/font-size|font-family|color/i.test(estilo)) perdas.add('fonte, tamanho ou cor');
  };

  const fonte = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of fonte.matchAll(/<(\/?)([a-z][a-z0-9]*)([^>]*)>|([^<]+)/gi)) {
    if (m[4] !== undefined) {
      const texto = decodificar(m[4]);
      if (!ctx.atual) {
        if (texto.trim() === '') continue;
        abrir('p');
      }
      ctx.atual!.texto += negrito > 0 && texto.trim() !== '' ? `**${texto}**` : texto;
      continue;
    }
    const fecha = m[1] === '/';
    const tag = m[2]!.toLowerCase();
    if (fecha) {
      if (tag === 'strong' || tag === 'b') negrito = Math.max(0, negrito - 1);
      else if (tag === 'p' || tag === 'h1' || tag === 'h2' || tag === 'h3') {
        if (!(tag === 'p' && ctx.atual?.tipo === 'li')) ctx.atual = null;
      } else if (tag === 'li') ctx.atual = null;
      continue;
    }
    anotarEstilo(m[3] ?? '');
    if (tag === 'p') abrir('p');
    else if (tag === 'h1') abrir('h1');
    else if (tag === 'h2') abrir('h2');
    else if (tag === 'h3') {
      perdas.add('títulos de 3º nível (viram título de cláusula)');
      abrir('h2');
    } else if (tag === 'li') abrir('li');
    else if (tag === 'ol') perdas.add('listas numeradas (viram listas com marcador)');
    else if (tag === 'strong' || tag === 'b') negrito++;
    else if (tag === 'em' || tag === 'i') perdas.add('itálico');
    else if (tag === 'u') perdas.add('sublinhado');
    else if (tag === 'br') {
      if (!ctx.atual) abrir('p');
      ctx.atual!.texto += '\n';
    }
  }

  // Junta negritos que ficaram colados por causa da separação em trechos (**a****b** -> **ab**).
  const limpa = (t: string) => t.replace(/\*\*\*\*/g, '').replace(/[ \t]+\n/g, '\n').trimStart().replace(/\n$/, '');
  const linhas: string[] = [];
  let anteriorLista = false;
  for (const b of blocos) {
    const t = limpa(b.texto);
    if (b.tipo === 'li') {
      if (t === '') continue;
      linhas.push(anteriorLista ? `- ${t}` : `\n- ${t}`);
      anteriorLista = true;
      continue;
    }
    anteriorLista = false;
    if (t === '') {
      linhas.push('');
      continue;
    }
    linhas.push(`\n${b.tipo === 'h1' ? '# ' : b.tipo === 'h2' ? '## ' : ''}${t}`);
  }
  const markdown = linhas
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { markdown, perdas: [...perdas] };
}

/** Texto puro do HTML, uma linha por parágrafo, título ou item (usado para conferir campos e achar o número da linha). */
export function textoPlanoDoHtml(html: string): string {
  return decodificar(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|h[1-6]|li)>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  ).replace(/\n+$/, '');
}
