import {
  diasCobrados,
  formatarCnpj,
  formatarCpf,
  formatarDataIso,
  formatarReais,
  formatarTelefone,
  NOME_PERIODO,
  ROTULO_PERIODO,
  subtotalDoItem,
  textoDaMeiaDiaria,
  totalDoItem,
  type ChaveFonte,
  type ItemOrcamentoDto,
  type TipoCliente,
} from '@locagest/shared';
import { corValida, escapar, fonteEmbutida, type DadosEmpresaPdf } from './comum';

export { escapar, type DadosEmpresaPdf };

export interface DadosOrcamentoPdf {
  numero: string;
  versao: number;
  geradoEm: Date;
  validadeAte: string;
  inicioPrevisto: string;
  fimPrevisto: string;
  /** Meia diária (locação de um dia): período dentro das 24 horas. */
  meiaDiariaDe: string | null;
  meiaDiariaAte: string | null;
  observacoes: string | null;
  itens: ItemOrcamentoDto[];
  subtotalCentavos: number;
  descontoCentavos: number;
  /** Deslocamento de entrega e retirada (0 = sem entrega). */
  entregaCentavos: number;
  totalCentavos: number;
  cliente: {
    tipo: TipoCliente;
    documento: string;
    nome: string;
    nomeFantasia: string | null;
    telefone: string | null;
    email: string | null;
    endereco: string;
  };
  empresa: DadosEmpresaPdf | null;
  /** Cor de destaque (vem das configurações de aparência; padrão azul). */
  corDestaque?: string;
  /** Fonte escolhida em Configurações (padrão: Inter). */
  fonte?: ChaveFonte;
}

function descreverComposicao(item: ItemOrcamentoDto): string {
  return item.periodos
    .filter((p) => p.quantidade > 0)
    .map((p) => {
      const [singular, plural] = NOME_PERIODO[p.periodo];
      return `${p.quantidade} ${p.quantidade === 1 ? singular : plural} × ${formatarReais(p.valorUnitarioCentavos)} (${ROTULO_PERIODO[p.periodo].toLowerCase()})`;
    })
    .join('<br>');
}

const dataHora = (d: Date) =>
  `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

/** Bloco de assinaturas no mesmo estilo do contrato: empresa e cliente, com local e data para preencher. */
export function assinaturasOrcamentoHtml(d: DadosOrcamentoPdf, documentoCliente: string): string {
  const e = d.empresa;
  const parte = (papel: string, nome: string, documento: string) => `<div class="assina">
      <div class="traco"></div>
      <div class="papel">${papel}</div>
      <div>${escapar(nome)}</div>
      ${documento ? `<div class="suave">${escapar(documento)}</div>` : ''}
    </div>`;
  return `<div class="assinaturas">
    <div class="local">Local e data: ______________________________, ____ / ____ / ________</div>
    <div class="par">
      ${parte('LOCADORA', (e?.razaoSocial ?? '').trim(), e?.cnpj?.trim() ? `CNPJ ${escapar(e.cnpj.trim())}` : '')}
      ${parte('CLIENTE', d.cliente.nome, `${d.cliente.tipo === 'PF' ? 'CPF' : 'CNPJ'} ${escapar(documentoCliente)}`)}
    </div>
  </div>`;
}

export function montarHtmlOrcamento(d: DadosOrcamentoPdf): string {
  const destaque = corValida(d.corDestaque);
  const dias = diasCobrados(d.inicioPrevisto, d.fimPrevisto);
  const e = d.empresa;
  const empresaPreenchida = e && (e.razaoSocial || e.cnpj || e.endereco || e.telefone || e.email || e.logotipo);
  const documento = d.cliente.tipo === 'PF' ? formatarCpf(d.cliente.documento) : formatarCnpj(d.cliente.documento);

  const linhasItens = d.itens
    .map(
      (i) => `
      <tr>
        <td class="produto">${escapar(i.produtoNome)}</td>
        <td class="marca-item">${i.produtoMarca ? escapar(i.produtoMarca) : '—'}</td>
        <td class="num">${i.quantidade}</td>
        <td class="composicao">${descreverComposicao(i)}</td>
        <td class="num">${formatarReais(subtotalDoItem(i))}${
          i.descontoCentavos > 0 ? `<div class="desconto">desconto −${formatarReais(i.descontoCentavos)}</div>` : ''
        }</td>
        <td class="num forte">${formatarReais(totalDoItem(i))}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Orçamento ${escapar(d.numero)}</title>
<style>
  @font-face { font-family: 'FonteDoSistema'; font-weight: 100 900; src: url(data:font/woff2;base64,${fonteEmbutida(d.fonte)}) format('woff2'); }
  :root { --destaque: ${destaque}; --texto: #1f2937; --suave: #6b7280; --linha: #e5e7eb; --fundo-suave: #f3f4f6; }
  * { box-sizing: border-box; }
  body { font-family: 'FonteDoSistema', sans-serif; font-size: 10.5pt; color: var(--texto); margin: 0; line-height: 1.45; font-variant-numeric: tabular-nums; white-space: pre-wrap; }
  h1, h2, p { margin: 0; }
  .topo { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 14px; border-bottom: 2px solid var(--destaque); }
  .empresa { display: flex; gap: 12px; align-items: center; }
  .empresa img { max-height: 52px; max-width: 150px; object-fit: contain; }
  .empresa .nome { font-weight: 700; font-size: 12pt; }
  .empresa .dados { color: var(--suave); font-size: 9pt; }
  .titulo { text-align: right; }
  .titulo h1 { font-size: 18pt; color: var(--destaque); letter-spacing: 0.02em; }
  .titulo .numero { font-size: 11pt; font-weight: 600; margin-top: 2px; }
  .titulo .meta { color: var(--suave); font-size: 9pt; }
  .blocos { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 16px 0; }
  .bloco { border: 1px solid var(--linha); border-radius: 6px; padding: 10px 12px; }
  .bloco h2 { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.06em; color: var(--suave); margin-bottom: 4px; font-weight: 600; }
  .bloco .forte { font-weight: 600; }
  .bloco .suave { color: var(--suave); font-size: 9.5pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th { text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.05em; color: var(--suave); border-bottom: 1px solid var(--texto); padding: 6px 8px; font-weight: 600; }
  td { padding: 8px; border-bottom: 1px solid var(--linha); vertical-align: top; }
  tr { break-inside: avoid; }
  th.num, td.num { text-align: right; white-space: nowrap; }
  td.produto { font-weight: 600; }
  td.marca-item { color: var(--suave); }
  td.composicao { font-size: 9pt; color: var(--suave); }
  td.forte { font-weight: 600; }
  .desconto { color: var(--suave); font-size: 8.5pt; }
  .totais { margin: 14px 0 0 auto; width: 55%; break-inside: avoid; }
  .totais .linha { display: flex; justify-content: space-between; padding: 4px 8px; }
  .totais .total { background: var(--destaque); color: #fff; font-weight: 700; font-size: 12pt; border-radius: 6px; padding: 8px 10px; margin-top: 6px; }
  .obs { margin-top: 18px; break-inside: avoid; }
  .obs h2 { font-size: 8.5pt; text-transform: uppercase; letter-spacing: 0.06em; color: var(--suave); font-weight: 600; margin-bottom: 4px; }
  .obs p { white-space: pre-line; }
  .assinaturas { margin-top: 34px; break-inside: avoid; }
  .assinaturas .local { font-size: 9pt; color: var(--suave); margin-bottom: 8px; }
  .assinaturas .par { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; }
  .assinaturas .traco { border-top: 1px solid var(--texto); margin-bottom: 4px; }
  .assinaturas .papel { font-weight: 700; font-size: 9pt; letter-spacing: 0.04em; }
  .assinaturas .assina { font-size: 9pt; min-height: 54px; padding-top: 22px; }
  .assinaturas .suave { color: var(--suave); }
  .validade { margin-top: 16px; padding: 8px 12px; background: var(--fundo-suave); border-radius: 6px; font-size: 9.5pt; break-inside: avoid; }
  .rodape { margin-top: 22px; padding-top: 8px; border-top: 1px solid var(--linha); color: var(--suave); font-size: 8.5pt; display: flex; justify-content: space-between; gap: 16px; }
</style>
</head>
<body>
  <div class="topo">
    <div class="empresa">
      ${e?.logotipo ? `<img src="${escapar(e.logotipo)}" alt="">` : ''}
      ${
        empresaPreenchida
          ? `<div>
        ${e!.razaoSocial ? `<div class="nome">${escapar(e!.razaoSocial)}</div>` : ''}
        <div class="dados">${[e!.cnpj ? `CNPJ ${escapar(e!.cnpj)}` : '', escapar(e!.endereco), escapar(e!.telefone), escapar(e!.email)].filter(Boolean).join(' · ')}</div>
      </div>`
          : ''
      }
    </div>
    <div class="titulo">
      <h1>ORÇAMENTO</h1>
      <div class="numero">${escapar(d.numero)}</div>
      <div class="meta">Emitido em ${dataHora(d.geradoEm)}${d.versao > 1 ? ` · versão ${d.versao}` : ''}</div>
    </div>
  </div>

  <div class="blocos">
    <div class="bloco">
      <h2>Cliente</h2>
      <p class="forte">${escapar(d.cliente.nome)}</p>
      ${d.cliente.nomeFantasia ? `<p class="suave">${escapar(d.cliente.nomeFantasia)}</p>` : ''}
      <p class="suave">${d.cliente.tipo === 'PF' ? 'CPF' : 'CNPJ'} ${escapar(documento)}</p>
      ${d.cliente.endereco ? `<p class="suave">${escapar(d.cliente.endereco)}</p>` : ''}
      <p class="suave">${[d.cliente.telefone ? escapar(formatarTelefone(d.cliente.telefone)) : '', escapar(d.cliente.email)].filter(Boolean).join(' · ')}</p>
    </div>
    <div class="bloco">
      <h2>Período de locação</h2>
      <p class="forte">${formatarDataIso(d.inicioPrevisto)} a ${formatarDataIso(d.fimPrevisto)}</p>
      <p class="suave">${d.meiaDiariaDe && d.meiaDiariaAte ? `Meia diária ${textoDaMeiaDiaria(d.meiaDiariaDe, d.meiaDiariaAte)}` : `${dias} ${dias === 1 ? 'dia' : 'dias'} de locação${d.inicioPrevisto === d.fimPrevisto ? '' : ' (o dia da devolução não é cobrado)'}`}</p>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Equipamento</th>
        <th>Marca</th>
        <th class="num">Qtd.</th>
        <th>Período cobrado (por unidade)</th>
        <th class="num">Valor</th>
        <th class="num">Total</th>
      </tr>
    </thead>
    <tbody>${linhasItens}</tbody>
  </table>

  <div class="totais">
    <div class="linha"><span>Subtotal</span><span>${formatarReais(d.subtotalCentavos)}</span></div>
    ${d.descontoCentavos > 0 ? `<div class="linha"><span>Desconto</span><span>−${formatarReais(d.descontoCentavos)}</span></div>` : ''}
    ${d.entregaCentavos > 0 ? `<div class="linha"><span>Deslocamento de entrega e retirada</span><span>${formatarReais(d.entregaCentavos)}</span></div>` : ''}
    <div class="linha total"><span>Total</span><span>${formatarReais(d.totalCentavos)}</span></div>
  </div>

  ${d.observacoes ? `<div class="obs"><h2>Observações</h2><p>${escapar(d.observacoes)}</p></div>` : ''}

  <div class="validade">Orçamento válido até <strong>${formatarDataIso(d.validadeAte)}</strong>.</div>

  ${assinaturasOrcamentoHtml(d, documento)}

  <div class="rodape">
    <span>${escapar(e?.rodape ?? '')}</span>
    <span>${escapar(d.numero)}</span>
  </div>
</body>
</html>`;
}
