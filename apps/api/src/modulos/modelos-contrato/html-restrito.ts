import { comMarcaHtml, ehCorpoHtml, semMarcaHtml, FAMILIAS_DE_FONTE, TAMANHOS_DE_FONTE_PT } from '@locagest/shared';
import sanitizeHtml from 'sanitize-html';

/**
 * Limpeza do texto de um modelo no formato HTML restrito. Só passa o que o editor "Normal" produz:
 * parágrafos, títulos (1 a 3), listas, negrito, itálico, sublinhado, quebra de linha e `span`; nos blocos e no `span`,
 * apenas alinhamento, cor (#rrggbb), tamanho (lista fixa em pt) e família de fonte (lista fixa). Todo o resto é descartado:
 * scripts, eventos (onclick...), links, imagens, estilos livres (url(), position...) e qualquer outra tag.
 */
const TAGS = ['p', 'h1', 'h2', 'h3', 'strong', 'em', 'u', 'br', 'ul', 'ol', 'li', 'span'];

const normalizarFamilia = (v: string) => v.replace(/["']/g, '').replace(/\s*,\s*/g, ', ').trim().toLowerCase();
const FAMILIAS_PERMITIDAS = new Set(FAMILIAS_DE_FONTE.map((f) => normalizarFamilia(f.css)));
const TAMANHOS_PERMITIDOS = new Set(TAMANHOS_DE_FONTE_PT.map((n) => `${n}pt`));

const OPCOES: sanitizeHtml.IOptions = {
  allowedTags: TAGS,
  allowedAttributes: { '*': ['style'] },
  allowedStyles: {
    '*': {
      'text-align': [/^(left|center|right|justify)$/],
      color: [/^#[0-9a-f]{6}$/i, /^rgb\(\s*(?:\d{1,3}\s*,\s*){2}\d{1,3}\s*\)$/i],
      'font-size': [/^\d{1,2}pt$/],
      'font-family': [/^[\w\s,"'-]{1,80}$/],
    },
  },
  disallowedTagsMode: 'discard',
  nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'template', 'iframe', 'object', 'embed'],
  transformTags: { b: 'strong', i: 'em' },
};

/** Segunda passada: valores de tamanho e de família só valem se estiverem nas listas fixas. */
function conferirEstilos(html: string): string {
  return html.replace(/ style="([^"]*)"/g, (_m, estilo: string) => {
    const mantidos = estilo
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .filter((d) => {
        const [prop, ...resto] = d.split(':');
        const valor = resto.join(':').trim().replace(/&quot;/g, '"');
        if (prop?.trim() === 'font-size') return TAMANHOS_PERMITIDOS.has(valor.toLowerCase());
        if (prop?.trim() === 'font-family') return FAMILIAS_PERMITIDAS.has(normalizarFamilia(valor));
        return true;
      });
    return mantidos.length > 0 ? ` style="${mantidos.join('; ')}"` : '';
  });
}

/** HTML limpo, sem a marca de formato. Idempotente: limpar de novo não muda nada. */
export function sanitizarCorpoHtml(html: string): string {
  // O navegador escreve famílias com mais de uma palavra entre aspas (font-family: Georgia, &quot;Times New Roman&quot;, serif).
  // As famílias permitidas valem sem aspas, e as aspas (que quebrariam a leitura do estilo) saem antes da limpeza.
  const semAspasNosEstilos = html.replace(/ style="([^"]*)"/g, (_m, estilo: string) => ` style="${estilo.replace(/&quot;|&#34;|&#39;|&apos;|'/g, '')}"`);
  return conferirEstilos(sanitizeHtml(semAspasNosEstilos, OPCOES)).trim();
}

/** Guarda o texto do modelo: HTML é limpo e leva a marca de formato; Markdown segue como está. */
export function normalizarCorpoDoModelo(corpo: string): string {
  return ehCorpoHtml(corpo) ? comMarcaHtml(sanitizarCorpoHtml(semMarcaHtml(corpo))) : corpo;
}
