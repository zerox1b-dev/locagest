import {
  campoDoModelo,
  dataPorExtenso,
  diasCobrados,
  textoDaMeiaDiaria,
  ehCorpoHtml,
  formatarCnpj,
  formatarCpf,
  formatarDataIso,
  formatarReais,
  formatarTelefone,
  semMarcaHtml,
  valorPorExtenso,
  type TipoCliente,
} from '@locagest/shared';
import { escapar, type DadosEmpresaPdf } from '../../pdf/comum';
import { sanitizarCorpoHtml } from './html-restrito';

export interface ItemContrato {
  /** Nome do equipamento (a marca sai em coluna própria). */
  descricao: string;
  /** Marca do equipamento; vazio sai como traço. */
  marca?: string | null;
  /** Patrimônio da empresa de cada unidade (só as que têm). Vai no contrato; o código interno não. */
  patrimonios: string[];
  quantidade: number;
  /** Valor do item no período, já com desconto. */
  valorCentavos: number;
}

/** Tudo o que o texto de um contrato pode usar. A etapa de contratos monta isto a partir do banco. */
export interface DadosContrato {
  numero: string;
  /** Datas em "AAAA-MM-DD". */
  emitidoEm: string;
  inicio: string;
  fim: string;
  /** Meia diária (locação de um dia): período dentro das 24 horas; vazio = locação normal. */
  meiaDiariaDe?: string | null;
  meiaDiariaAte?: string | null;
  totalCentavos: number;
  /** Desconto geral do contrato, já abatido no total (aparece na tabela de equipamentos). */
  descontoGeralCentavos?: number;
  /** Deslocamento de entrega e retirada, já somado ao total (aparece na tabela de equipamentos). */
  entregaCentavos?: number;
  /** Condições já em forma de texto (ex.: "50% do valor do contrato"); vazio some do texto. */
  multaAtraso: string | null;
  jurosMora: string | null;
  caucao: string | null;
  caucaoCondicoes: string | null;
  /** Hora da retirada do material ("09:00"); vazio = não informada. */
  retiradaHora?: string | null;
  condicoesExtras: string | null;
  observacoes: string | null;
  cliente: {
    tipo: TipoCliente;
    documento: string;
    nome: string;
    nomeFantasia: string | null;
    endereco: string;
    telefone: string | null;
    email: string | null;
  };
  empresa: DadosEmpresaPdf | null;
  /** Testemunhas informadas (até duas); as que faltam saem em branco para preencher à mão. */
  testemunhas?: { nome: string; cpf: string | null }[];
  itens: ItemContrato[];
}

export interface ValoresRender {
  campos: Record<string, string>;
  blocos: { tabela_itens: string; assinaturas: string };
}

export const MARCADOR_SEM_EMPRESA = '[dados da LOCADORA não preenchidos]';

const ou = (v: string | null | undefined) => (v ?? '').trim();

function qualificacaoCliente(c: DadosContrato['cliente'], documento: string): string {
  if (c.tipo === 'PJ') {
    return [
      `${c.nome}, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${documento}`,
      c.endereco ? `com sede em ${c.endereco}` : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
  return [
    `${c.nome}, pessoa física, inscrita no CPF sob o nº ${documento}`,
    c.endereco ? `residente e domiciliada em ${c.endereco}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

function qualificacaoEmpresa(e: DadosEmpresaPdf | null): string {
  if (!e || !ou(e.razaoSocial)) return '';
  return [
    ou(e.razaoSocial),
    ou(e.cnpj) ? `inscrita no CNPJ sob o nº ${ou(e.cnpj)}` : '',
    ou(e.endereco) ? `com sede em ${ou(e.endereco)}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/** Valor de cada campo do modelo e os blocos prontos (tabela de equipamentos e assinaturas). */
export function valoresDoContrato(d: DadosContrato): ValoresRender {
  const c = d.cliente;
  const e = d.empresa;
  const documento = c.tipo === 'PF' ? formatarCpf(c.documento) : formatarCnpj(c.documento);
  const dias = diasCobrados(d.inicio, d.fim);

  const campos: Record<string, string> = {
    'cliente.nome': c.nome,
    'cliente.nome_fantasia': ou(c.nomeFantasia),
    'cliente.tipo_documento': c.tipo === 'PF' ? 'CPF' : 'CNPJ',
    'cliente.documento': documento,
    'cliente.endereco': c.endereco,
    'cliente.telefone': c.telefone ? formatarTelefone(c.telefone) : '',
    'cliente.email': ou(c.email),
    'cliente.qualificacao': qualificacaoCliente(c, documento),

    'empresa.razao_social': ou(e?.razaoSocial),
    'empresa.cnpj': ou(e?.cnpj),
    'empresa.endereco': ou(e?.endereco),
    'empresa.telefone': ou(e?.telefone),
    'empresa.email': ou(e?.email),
    // Sem os dados da empresa, um marcador visível no lugar (e não um buraco no texto): o aviso da tela explica.
    'empresa.qualificacao': qualificacaoEmpresa(e) || MARCADOR_SEM_EMPRESA,

    'contrato.numero': d.numero,
    'contrato.data_emissao': formatarDataIso(d.emitidoEm),
    'contrato.data_emissao_extenso': dataPorExtenso(d.emitidoEm),
    'contrato.data_inicio': formatarDataIso(d.inicio),
    'contrato.data_fim': formatarDataIso(d.fim),
    'contrato.hora_retirada': ou(d.retiradaHora),
    'contrato.retirada':
      d.meiaDiariaDe && d.meiaDiariaAte
        ? `${formatarDataIso(d.inicio)}, meia diária ${textoDaMeiaDiaria(d.meiaDiariaDe, d.meiaDiariaAte)}`
        : d.retiradaHora
          ? `${formatarDataIso(d.inicio)} às ${d.retiradaHora}`
          : formatarDataIso(d.inicio),
    'contrato.prazo': `${dias} ${dias === 1 ? 'dia' : 'dias'}`,
    'contrato.valor_total': formatarReais(d.totalCentavos),
    'contrato.valor_total_extenso': valorPorExtenso(d.totalCentavos),
    'contrato.multa_atraso': ou(d.multaAtraso),
    'contrato.juros_mora': ou(d.jurosMora),
    'contrato.caucao': ou(d.caucao),
    'contrato.caucao_condicoes': ou(d.caucaoCondicoes),
    'contrato.condicoes_extras': ou(d.condicoesExtras),
    'contrato.observacoes': ou(d.observacoes),
  };

  return { campos, blocos: { tabela_itens: tabelaItensHtml(d), assinaturas: assinaturasHtml(d, documento) } };
}

function tabelaItensHtml(d: DadosContrato): string {
  const linhas = d.itens
    .map(
      (i) => `<tr>
        <td class="forte">${escapar(i.descricao)}</td>
        <td>${ou(i.marca) ? escapar(ou(i.marca)) : '—'}</td>
        <td>${i.patrimonios.length > 0 ? escapar(i.patrimonios.join(', ')) : '—'}</td>
        <td class="num">${i.quantidade}</td>
        <td class="num">${formatarReais(i.valorCentavos)}</td>
      </tr>`,
    )
    .join('');
  return `<table class="itens">
    <thead><tr><th>Equipamento</th><th>Marca</th><th>Patrimônio</th><th class="num">Qtd.</th><th class="num">Valor</th></tr></thead>
    <tbody>${linhas}</tbody>
    <tfoot>${
      (d.descontoGeralCentavos ?? 0) > 0
        ? `<tr class="desconto"><td colspan="4">Desconto</td><td class="num">−${formatarReais(d.descontoGeralCentavos!)}</td></tr>`
        : ''
    }${
      (d.entregaCentavos ?? 0) > 0
        ? `<tr class="desconto"><td colspan="4">Deslocamento de entrega e retirada</td><td class="num">${formatarReais(d.entregaCentavos!)}</td></tr>`
        : ''
    }<tr><td colspan="4">Valor total</td><td class="num">${formatarReais(d.totalCentavos)}</td></tr></tfoot>
  </table>`;
}

function assinaturasHtml(d: DadosContrato, documentoCliente: string): string {
  const e = d.empresa;
  const parte = (papel: string, nome: string, documento: string) => `<div class="assina">
      <div class="traco"></div>
      <div class="papel">${papel}</div>
      <div>${escapar(nome)}</div>
      ${documento ? `<div class="suave">${escapar(documento)}</div>` : ''}
    </div>`;
  const testemunha = (n: number) => {
    const t = d.testemunhas?.[n - 1];
    const cpf = t?.cpf ? formatarCpf(t.cpf) : '';
    return `<div class="assina">
      <div class="traco"></div>
      <div class="papel">Testemunha ${n}</div>
      <div${t ? '' : ' class="suave"'}>${t ? escapar(t.nome) : 'Nome:'}</div>
      <div class="suave">${cpf ? `CPF ${cpf}` : 'CPF:'}</div>
    </div>`;
  };
  return `<div class="assinaturas">
    <div class="par">
      ${parte('LOCADORA', ou(e?.razaoSocial), ou(e?.cnpj) ? `CNPJ ${ou(e?.cnpj)}` : '')}
      ${parte('LOCATÁRIO(A)', d.cliente.nome, `${d.cliente.tipo === 'PF' ? 'CPF' : 'CNPJ'} ${documentoCliente}`)}
    </div>
    <div class="par">${testemunha(1)}${testemunha(2)}</div>
  </div>`;
}

// Caracteres de uso privado: marcam onde entra o valor de um campo, para que o valor nunca seja
// lido como marcação (`**`, `#`...) nem como HTML.
const ABRE = '';
const FECHA = '';
const MARCA = /[]/g;
const BLOCO = /^\s*\{\{\s*(tabela_itens|assinaturas)\s*\}\}\s*$/;

/**
 * Converte o texto do modelo em HTML (só o corpo do documento). Tolerante: campo desconhecido
 * aparece como texto, para a pré-visualização mostrar o problema; quem gera o contrato de
 * verdade confere `analisarModelo` antes.
 */
export function renderizarCorpo(corpo: string, valores: ValoresRender): string {
  if (ehCorpoHtml(corpo)) return renderizarCorpoHtml(semMarcaHtml(corpo), valores);
  let texto =corpo.replace(/\r\n?/g, '\n').replace(MARCA, '');
  const preenchido = (chave: string) => ou(valores.campos[chave]) !== '';

  // {{#se campo}} ... {{/se}}: some se o campo está vazio. As quebras de linha ao redor das marcas
  // não deixam linha em branco sobrando.
  texto = texto.replace(
    /(\n?)\{\{\s*#se\s+([\w.]+)\s*\}\}\n?([\s\S]*?)\n?\{\{\s*\/se\s*\}\}(\n?)/g,
    (_m, antes: string, chave: string, interior: string, depois: string) =>
      preenchido(chave) ? antes + interior + depois : antes && depois ? '\n' : antes + depois,
  );
  texto = texto.replace(/\n{3,}/g, '\n\n');

  const textos: string[] = [];
  texto = texto.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, chave: string) => {
    const campo = campoDoModelo(chave);
    if (!campo || campo.bloco) return m;
    textos.push(valores.campos[chave] ?? '');
    return `${ABRE}${textos.length - 1}${FECHA}`;
  });

  const inline = (linha: string) =>
    escapar(linha)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(new RegExp(`${ABRE}(\\d+)${FECHA}`, 'g'), (_m, i: string) =>
        escapar(textos[Number(i)] ?? '').replace(/\n/g, '<br>'),
      );

  const saida: string[] = [];
  let paragrafo: string[] = [];
  let lista: string[] = [];
  const fecharParagrafo = () => {
    if (paragrafo.length > 0) saida.push(`<p>${paragrafo.map(inline).join('<br>')}</p>`);
    paragrafo = [];
  };
  const fecharLista = () => {
    if (lista.length > 0) saida.push(`<ul>${lista.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`);
    lista = [];
  };

  for (const bruta of texto.split('\n')) {
    const linha = bruta.trimEnd();
    if (linha.trim() === '') {
      fecharParagrafo();
      fecharLista();
      continue;
    }
    const bloco = BLOCO.exec(linha);
    if (bloco) {
      fecharParagrafo();
      fecharLista();
      saida.push(valores.blocos[bloco[1] as keyof ValoresRender['blocos']]);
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
    paragrafo.push(linha.trim());
  }
  fecharParagrafo();
  fecharLista();
  return saida.join('\n');
}

/**
 * Texto no formato HTML restrito (editor Normal): limpa de novo (nunca confia no que está gravado), resolve `{{#se campo}}` ... `{{/se}}`
 * (marcas em parágrafo próprio ou no meio do texto), troca os blocos prontos e, por último, os campos. Os valores entram escapados
 * e só no fim, então um nome de cliente com `<b>` ou `{{contrato.numero}}` aparece como texto e nunca vira marcação.
 */
export function renderizarCorpoHtml(htmlGravado: string, valores: ValoresRender): string {
  let html = sanitizarCorpoHtml(htmlGravado);
  const preenchido = (chave: string) => ou(valores.campos[chave]) !== '';

  // Formatação no meio de um campo (negrito só em parte do nome) não pode partir o campo: tira as etiquetas de dentro das chaves.
  html = html.replace(/\{\{[^{}]{0,200}\}\}/g, (m) => m.replace(/<[^>]*>/g, ''));

  const parte = (chave: string, interior: string) => (preenchido(chave) ? interior : '');
  // Marcas cada uma no seu parágrafo: some o trecho inteiro, com os parágrafos das marcas.
  html = html.replace(
    /<p[^>]*>\s*\{\{\s*#se\s+([\w.]+)\s*\}\}\s*<\/p>([\s\S]*?)<p[^>]*>\s*\{\{\s*\/se\s*\}\}\s*<\/p>/g,
    (_m, chave: string, interior: string) => parte(chave, interior),
  );
  // Marcas no meio de um parágrafo.
  html = html.replace(/\{\{\s*#se\s+([\w.]+)\s*\}\}([\s\S]*?)\{\{\s*\/se\s*\}\}/g, (_m, chave: string, interior: string) => parte(chave, interior));

  html = html.replace(/<p[^>]*>\s*\{\{\s*(tabela_itens|assinaturas)\s*\}\}\s*<\/p>/g, (_m, bloco: string) => valores.blocos[bloco as keyof ValoresRender['blocos']]);

  return html.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, chave: string) => {
    const campo = campoDoModelo(chave);
    if (!campo || campo.bloco) return m;
    return escapar(valores.campos[chave] ?? '').replace(/\n/g, '<br>');
  });
}
