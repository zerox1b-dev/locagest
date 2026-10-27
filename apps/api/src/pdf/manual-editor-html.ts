import { CAMPOS_MODELO, GRUPOS_CAMPOS, MANUAL_EDITOR, type Aparencia, type SecaoManual } from '@locagest/shared';
import { COR_DESTAQUE_PADRAO, corValida, escapar, fonteEmbutida } from './comum';

function secaoHtml(s: SecaoManual): string {
  return `<section>
  <h2>${escapar(s.titulo)}</h2>
  ${(s.paragrafos ?? []).map((p) => `<p>${escapar(p)}</p>`).join('')}
  ${s.itens ? `<ul>${s.itens.map((i) => `<li>${escapar(i)}</li>`).join('')}</ul>` : ''}
  ${(s.exemplos ?? []).map((e) => `<figure><figcaption>${escapar(e.legenda)}</figcaption><pre>${escapar(e.codigo)}</pre></figure>`).join('')}
</section>`;
}

function camposHtml(): string {
  const grupos = GRUPOS_CAMPOS.map((grupo) => {
    const linhas = CAMPOS_MODELO.filter((c) => c.grupo === grupo)
      .map((c) => `<tr><td><code>{{${escapar(c.chave)}}}</code></td><td>${escapar(c.rotulo)}</td><td class="exemplo">${escapar(c.bloco ? 'Bloco pronto' : c.exemplo)}</td></tr>`)
      .join('');
    return `<h3>${escapar(grupo)}</h3><table><thead><tr><th>Campo</th><th>O que é</th><th>Exemplo</th></tr></thead><tbody>${linhas}</tbody></table>`;
  }).join('');
  return `<section class="campos"><h2>Lista de campos</h2><p>Estes são todos os campos que o editor reconhece. Escreva o nome exatamente como aparece.</p>${grupos}</section>`;
}

/** O manual do editor de modelos em HTML completo, pronto para virar PDF. Usa a cor e a fonte de Configurações > Aparência. */
export function manualEditorHtml(aparencia: Pick<Aparencia, 'corDestaque' | 'fonte'>): string {
  const destaque = corValida(aparencia.corDestaque ?? COR_DESTAQUE_PADRAO);
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${escapar(MANUAL_EDITOR.titulo)}</title>
<style>
  @font-face { font-family: 'FonteDoSistema'; font-weight: 100 900; src: url(data:font/woff2;base64,${fonteEmbutida(aparencia.fonte)}) format('woff2'); }
  :root { --destaque: ${destaque}; --texto: #1f2937; --suave: #6b7280; --linha: #e5e7eb; --fundo-suave: #f3f4f6; }
  * { box-sizing: border-box; }
  body { font-family: 'FonteDoSistema', sans-serif; font-size: 10.5pt; color: var(--texto); margin: 0; line-height: 1.5; }
  h1, h2, h3, p { margin: 0; }
  h1 { font-size: 20pt; color: var(--destaque); padding-bottom: 10px; border-bottom: 2px solid var(--destaque); }
  .intro { margin: 14px 0 6px; color: var(--suave); }
  section { margin-top: 20px; }
  h2 { font-size: 13pt; margin-bottom: 6px; break-after: avoid; }
  h3 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.05em; color: var(--suave); margin: 14px 0 4px; break-after: avoid; }
  p { margin-bottom: 6px; }
  ul { margin: 4px 0 8px; padding-left: 20px; }
  li { margin-bottom: 3px; }
  figure { margin: 8px 0; break-inside: avoid; }
  figcaption { font-size: 9pt; color: var(--suave); margin-bottom: 2px; }
  pre { margin: 0; padding: 8px 10px; background: var(--fundo-suave); border-left: 3px solid var(--destaque); border-radius: 4px; font-family: Consolas, 'Courier New', monospace; font-size: 9.5pt; white-space: pre-wrap; }
  code { font-family: Consolas, 'Courier New', monospace; font-size: 9.5pt; color: var(--destaque); }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: var(--suave); border-bottom: 1px solid var(--texto); padding: 5px 6px; }
  td { padding: 5px 6px; border-bottom: 1px solid var(--linha); vertical-align: top; }
  tr { break-inside: avoid; }
  .exemplo { color: var(--suave); font-size: 9.5pt; }
</style>
</head>
<body>
  <h1>${escapar(MANUAL_EDITOR.titulo)}</h1>
  <p class="intro">${escapar(MANUAL_EDITOR.introducao)}</p>
  ${MANUAL_EDITOR.antes.map(secaoHtml).join('')}
  ${camposHtml()}
  ${MANUAL_EDITOR.depois.map(secaoHtml).join('')}
</body>
</html>`;
}
