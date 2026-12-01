import { corValida, escapar, fonteEmbutida, type DadosEmpresaPdf } from './comum';
import type { ChaveFonte } from '@locagest/shared';

export interface DadosLayoutContrato {
  /** Título da aba/arquivo (não aparece no papel). */
  titulo: string;
  /** Corpo já convertido em HTML (ver `renderizarCorpo`). */
  corpoHtml: string;
  empresa: DadosEmpresaPdf | null;
  corDestaque?: string;
  /** Fonte escolhida em Configurações (padrão: Inter). */
  fonte?: ChaveFonte;
  /** Marca d'água em todas as páginas (pré-visualização, rascunho). */
  marca?: { titulo: string; subtitulo?: string };
}

/** Documento HTML completo de um contrato: serve de pré-visualização na tela e vira PDF no Chromium. */
export function montarHtmlContrato(d: DadosLayoutContrato): string {
  const destaque = corValida(d.corDestaque);
  const e = d.empresa;
  const empresaPreenchida = e && (e.razaoSocial || e.cnpj || e.endereco || e.telefone || e.email || e.logotipo);
  const marcaLogo = e?.logotipo && e.logotipoMarcaDagua ? `<img class="marca-logo" src="${escapar(e.logotipo)}" alt="">` : '';
  const marca = d.marca ? `<div class="marca">${escapar(d.marca.titulo)}${d.marca.subtitulo ? `<small>${escapar(d.marca.subtitulo)}</small>` : ''}</div>` : '';
  const empresaHtml = empresaPreenchida
    ? `<div class="empresa">
      ${e!.logotipo ? `<img src="${escapar(e!.logotipo)}" alt="">` : ''}
      <div>
        ${e!.razaoSocial ? `<div class="nome">${escapar(e!.razaoSocial)}</div>` : ''}
        <div class="dados">${[e!.cnpj ? `CNPJ ${escapar(e!.cnpj)}` : '', escapar(e!.endereco), escapar(e!.telefone), escapar(e!.email)].filter(Boolean).join(' · ')}</div>
      </div>
    </div>`
    : '';

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${escapar(d.titulo)}</title>
<style>
  @font-face { font-family: 'FonteDoSistema'; font-weight: 100 900; src: url(data:font/woff2;base64,${fonteEmbutida(d.fonte)}) format('woff2'); }
  :root { --destaque: ${destaque}; --texto: #1f2937; --suave: #6b7280; --linha: #d1d5db; }
  * { box-sizing: border-box; }
  body { font-family: 'FonteDoSistema', sans-serif; font-size: 10pt; color: var(--texto); margin: 0; line-height: 1.5; font-variant-numeric: tabular-nums; white-space: pre-wrap; }
  @media screen {
    body { max-width: 794px; margin: 0 auto; padding: 48px 53px; background: #fff; }
    html { background: #e5e7eb; }
  }
  p, h1, h2, h3, ul, ol { margin: 0; }
  .empresa { display: flex; gap: 12px; align-items: center; padding-bottom: 10px; margin-bottom: 18px; border-bottom: 2px solid var(--destaque); white-space: normal; }
  .empresa img { max-height: 48px; max-width: 140px; object-fit: contain; }
  .empresa .nome { font-weight: 700; font-size: 11pt; }
  .empresa .dados { color: var(--suave); font-size: 8.5pt; }
  h1 { font-size: 13pt; text-align: center; text-transform: uppercase; letter-spacing: 0.02em; margin: 6px 0 16px; }
  h2 { font-size: 10pt; text-transform: uppercase; margin: 16px 0 6px; break-after: avoid; color: var(--destaque); }
  p { text-align: justify; margin-bottom: 7px; hyphens: manual; }
  h3 { font-size: 10pt; margin: 12px 0 4px; break-after: avoid; }
  ul, ol { margin: 0 0 7px 18px; padding: 0; }
  li { text-align: justify; margin-bottom: 2px; }
  /* Texto escrito no editor Normal: cada item de lista traz um parágrafo, que não deve ganhar espaço extra. */
  li > p { margin: 0; text-align: inherit; }
  p:empty::after { content: '\\00a0'; }
  table.itens { width: 100%; border-collapse: collapse; margin: 6px 0 10px; font-size: 9pt; }
  table.itens th { text-align: left; font-size: 8pt; text-transform: uppercase; letter-spacing: 0.04em; color: var(--suave); border-bottom: 1px solid var(--texto); padding: 5px 6px; }
  table.itens td { padding: 5px 6px; border-bottom: 1px solid var(--linha); vertical-align: top; }
  table.itens tr { break-inside: avoid; }
  table.itens th.num, table.itens td.num { text-align: right; white-space: nowrap; }
  table.itens td.forte { font-weight: 600; }
  table.itens tfoot td { font-weight: 700; border-bottom: 0; border-top: 1px solid var(--texto); }
  table.itens tfoot tr.desconto td { font-weight: 400; border-top: 0; color: var(--suave); }
  .assinaturas { margin-top: 34px; break-inside: avoid; }
  .assinaturas .par { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-bottom: 30px; }
  .assinaturas .traco { border-top: 1px solid var(--texto); margin-bottom: 4px; }
  .assinaturas .papel { font-weight: 700; font-size: 9pt; letter-spacing: 0.04em; }
  .assinaturas .assina { font-size: 9pt; min-height: 54px; padding-top: 22px; }
  .assinaturas .suave { color: var(--suave); }
  .marca-logo { position: fixed; top: 50%; left: 50%; width: 62%; max-height: 62%; object-fit: contain; transform: translate(-50%, -50%); opacity: 0.07; pointer-events: none; z-index: 0; }
  .marca { position: fixed; top: 38%; left: 0; right: 0; text-align: center; transform: rotate(-28deg); font-size: 46pt; font-weight: 800; color: rgba(31, 41, 55, 0.07); letter-spacing: 0.05em; pointer-events: none; z-index: 10; line-height: 1.1; }
  .marca small { display: block; font-size: 18pt; letter-spacing: 0.1em; }
</style>
</head>
<body>${marcaLogo}${marca}${empresaHtml}${d.corpoHtml}
</body>
</html>`;
}
