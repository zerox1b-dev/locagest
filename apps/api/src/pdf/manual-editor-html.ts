import { CAMPOS_MODELO, GRUPOS_CAMPOS, ID_SECAO_CAMPOS, indiceManual, MANUAL_EDITOR, type Aparencia, type AvisoManual, type SecaoManual } from '@locagest/shared';
import { COR_DESTAQUE_PADRAO, corValida, escapar, fonteEmbutida, type DadosEmpresaPdf } from './comum';

export interface DadosManualPdf {
  aparencia: Pick<Aparencia, 'corDestaque' | 'fonte'>;
  empresa: DadosEmpresaPdf | null;
  /** Versão do sistema que gerou o manual. */
  versao: string;
  /** Data da geração, já formatada (dd/mm/aaaa). */
  geradoEm: string;
}

/** Texto em que `{{campo}}` vira código. */
function texto(t: string): string {
  return escapar(t).replace(/\{\{[^{}]*\}\}/g, (m) => `<code>${m}</code>`);
}

function avisoHtml(a: AvisoManual): string {
  const atencao = a.tipo === 'atencao';
  return `<div class="aviso ${atencao ? 'atencao' : 'dica'}"><strong>${atencao ? 'Atenção' : 'Dica'}</strong><p>${texto(a.texto)}</p></div>`;
}

function secaoHtml(s: SecaoManual, numero: number): string {
  return `<section id="${escapar(s.id)}">
  <h2><span class="num">${String(numero).padStart(2, '0')}</span>${escapar(s.titulo)}</h2>
  ${(s.paragrafos ?? []).map((p) => `<p>${texto(p)}</p>`).join('')}
  ${s.itens ? `<ul>${s.itens.map((i) => `<li>${texto(i)}</li>`).join('')}</ul>` : ''}
  ${(s.exemplos ?? []).map((e) => `<figure><figcaption>${escapar(e.legenda)}</figcaption><pre>${escapar(e.codigo)}</pre></figure>`).join('')}
  ${(s.avisos ?? []).map(avisoHtml).join('')}
</section>`;
}

function camposHtml(numero: number): string {
  const grupos = GRUPOS_CAMPOS.map((grupo) => {
    const linhas = CAMPOS_MODELO.filter((c) => c.grupo === grupo)
      .map((c) => `<tr><td class="chave"><code>{{${escapar(c.chave)}}}</code></td><td>${escapar(c.rotulo)}</td><td class="exemplo">${escapar(c.bloco ? 'Bloco pronto' : c.exemplo)}</td></tr>`)
      .join('');
    return `<h3>${escapar(grupo)}</h3><table><thead><tr><th>Campo</th><th>O que é</th><th>Exemplo</th></tr></thead><tbody>${linhas}</tbody></table>`;
  }).join('');
  return `<section id="${ID_SECAO_CAMPOS}"><h2><span class="num">${String(numero).padStart(2, '0')}</span>Lista de campos</h2><p>Estes são os campos que o editor reconhece. Escreva o nome exatamente como aparece.</p>${grupos}</section>`;
}

function capaHtml(d: DadosManualPdf): string {
  const e = d.empresa;
  const nomeEmpresa = e?.razaoSocial ?? null;
  return `<div class="capa">
  <div class="capa-topo">
    ${e?.logotipo ? `<img src="${escapar(e.logotipo)}" alt="">` : ''}
    ${nomeEmpresa ? `<span>${escapar(nomeEmpresa)}</span>` : ''}
  </div>
  <div class="capa-centro">
    <p class="capa-etiqueta">Manual do usuário</p>
    <h1>${escapar(MANUAL_EDITOR.titulo)}</h1>
    <p class="capa-resumo">${escapar(MANUAL_EDITOR.introducao)}</p>
  </div>
  <dl class="capa-rodape">
    <div><dt>Sistema</dt><dd>LocaGest</dd></div>
    <div><dt>Versão</dt><dd>${escapar(d.versao)}</dd></div>
    <div><dt>Gerado em</dt><dd>${escapar(d.geradoEm)}</dd></div>
  </dl>
</div>`;
}

/** O manual do editor de modelos em HTML completo, pronto para virar PDF: capa, sumário e as seções numeradas. */
export function manualEditorHtml(d: DadosManualPdf): string {
  const destaque = corValida(d.aparencia.corDestaque ?? COR_DESTAQUE_PADRAO);
  const indice = indiceManual(MANUAL_EDITOR);
  const numero = (id: string) => indice.find((e) => e.id === id)?.numero ?? 0;
  const sumario = `<div class="sumario"><h2 class="titulo-sumario">Sumário</h2><ol>${indice
    .map((e) => `<li><a href="#${escapar(e.id)}"><span class="num">${String(e.numero).padStart(2, '0')}</span>${escapar(e.titulo)}</a></li>`)
    .join('')}</ol></div>`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${escapar(MANUAL_EDITOR.titulo)}</title>
<style>
  @font-face { font-family: 'FonteDoSistema'; font-weight: 100 900; src: url(data:font/woff2;base64,${fonteEmbutida(d.aparencia.fonte)}) format('woff2'); }
  :root { --destaque: ${destaque}; --texto: #1f2937; --suave: #6b7280; --linha: #e5e7eb; --fundo-suave: #f3f4f6; }
  * { box-sizing: border-box; }
  body { font-family: 'FonteDoSistema', sans-serif; font-size: 10.5pt; color: var(--texto); margin: 0; line-height: 1.55; }
  h1, h2, h3, p, ol, dl, dd { margin: 0; }
  a { color: inherit; text-decoration: none; }
  code { font-family: Consolas, 'Courier New', monospace; font-size: 9.5pt; color: var(--destaque); background: var(--fundo-suave); padding: 0 3px; border-radius: 3px; }

  /* Capa: ocupa a primeira página inteira (A4 menos as margens). */
  .capa { height: 262mm; display: flex; flex-direction: column; justify-content: space-between; break-after: page; border-left: 6px solid var(--destaque); padding: 8mm 0 4mm 12mm; }
  .capa-topo { display: flex; align-items: center; gap: 12px; font-weight: 600; font-size: 12pt; }
  .capa-topo img { max-height: 48px; max-width: 160px; object-fit: contain; }
  .capa-etiqueta { text-transform: uppercase; letter-spacing: 0.14em; font-size: 9.5pt; font-weight: 600; color: var(--destaque); margin-bottom: 10px; }
  .capa h1 { font-size: 30pt; line-height: 1.15; font-weight: 700; max-width: 150mm; }
  .capa-resumo { margin-top: 16px; max-width: 135mm; font-size: 11.5pt; color: var(--suave); }
  .capa-rodape { display: flex; gap: 34px; border-top: 1px solid var(--linha); padding-top: 12px; }
  .capa-rodape dt { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.08em; color: var(--suave); }
  .capa-rodape dd { font-weight: 600; }

  /* Sumário */
  .sumario { break-after: page; }
  .titulo-sumario { font-size: 18pt; padding-bottom: 8px; border-bottom: 2px solid var(--destaque); margin-bottom: 14px; }
  .sumario ol { list-style: none; padding: 0; }
  .sumario li { border-bottom: 1px dotted var(--linha); }
  .sumario a { display: flex; gap: 14px; padding: 8px 2px; font-size: 11pt; }
  .num { font-family: Consolas, 'Courier New', monospace; font-size: 0.85em; color: var(--destaque); font-weight: 600; margin-right: 10px; }
  .sumario .num { margin: 0; min-width: 22px; }

  /* Conteúdo */
  section { margin-top: 22px; }
  h2 { font-size: 15pt; padding-bottom: 5px; border-bottom: 1px solid var(--linha); margin-bottom: 10px; break-after: avoid; }
  h3 { font-size: 9pt; text-transform: uppercase; letter-spacing: 0.07em; color: var(--suave); margin: 14px 0 4px; break-after: avoid; }
  p { margin-bottom: 7px; }
  ul { margin: 4px 0 9px; padding-left: 20px; }
  li { margin-bottom: 4px; }
  figure { margin: 10px 0; break-inside: avoid; border: 1px solid var(--linha); border-radius: 5px; overflow: hidden; }
  figcaption { font-size: 8.5pt; color: var(--suave); background: var(--fundo-suave); padding: 4px 10px; border-bottom: 1px solid var(--linha); }
  pre { margin: 0; padding: 9px 11px; font-family: Consolas, 'Courier New', monospace; font-size: 9.2pt; white-space: pre-wrap; }
  pre, figure code { background: none; }
  .aviso { margin: 10px 0; padding: 8px 12px; border-radius: 5px; border: 1px solid; break-inside: avoid; }
  .aviso strong { display: block; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 1px; }
  .aviso p { margin: 0; }
  .aviso.dica { background: #eff6ff; border-color: #bfdbfe; } .aviso.dica strong { color: #1d4ed8; }
  .aviso.atencao { background: #fff7e0; border-color: #f3d27a; } .aviso.atencao strong { color: #92580a; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: var(--suave); border-bottom: 1px solid var(--texto); padding: 5px 6px; }
  td { padding: 5px 6px; border-bottom: 1px solid var(--linha); vertical-align: top; }
  tr { break-inside: avoid; }
  td.chave { white-space: nowrap; }
  .exemplo { color: var(--suave); font-size: 9.5pt; }
</style>
</head>
<body>
  ${capaHtml(d)}
  ${sumario}
  ${MANUAL_EDITOR.antes.map((s) => secaoHtml(s, numero(s.id))).join('')}
  ${camposHtml(numero(ID_SECAO_CAMPOS))}
  ${MANUAL_EDITOR.depois.map((s) => secaoHtml(s, numero(s.id))).join('')}
</body>
</html>`;
}
