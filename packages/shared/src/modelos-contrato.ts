import { z } from 'zod';
import { ehCorpoHtml, semMarcaHtml, textoPlanoDoHtml } from './formato-corpo';
import { paginacaoSchema } from './paginacao';

/**
 * Modelos de contrato: texto simples com campos entre chaves duplas, por exemplo
 * `{{cliente.nome}}`. A marcação do texto é mínima e fica sob controle do sistema (nada de HTML
 * digitado), então o PDF sai sempre igual à pré-visualização:
 *
 *   # Título do documento        (centralizado)
 *   ## Título de cláusula
 *   - item de lista
 *   **negrito**
 *   linha em branco separa parágrafos; a quebra de linha simples é mantida
 *   {{#se campo}} ... {{/se}}    só aparece se o campo estiver preenchido (não aninha)
 *   {{tabela_itens}} e {{assinaturas}}  blocos prontos, sozinhos numa linha
 */

export type GrupoCampo = 'Cliente' | 'Empresa (locadora)' | 'Contrato' | 'Blocos prontos';

export interface CampoModelo {
  chave: string;
  rotulo: string;
  grupo: GrupoCampo;
  /** Como o campo aparece de exemplo na pré-visualização e no menu. */
  exemplo: string;
  /** Bloco pronto: ocupa uma linha inteira (tabela de itens, assinaturas). */
  bloco?: boolean;
}

export const CAMPOS_MODELO: readonly CampoModelo[] = [
  { chave: 'cliente.nome', rotulo: 'Nome ou razão social', grupo: 'Cliente', exemplo: 'Construtora Exemplo Ltda' },
  { chave: 'cliente.nome_fantasia', rotulo: 'Nome fantasia', grupo: 'Cliente', exemplo: 'Exemplo Construções' },
  { chave: 'cliente.tipo_documento', rotulo: 'Tipo do documento (CPF ou CNPJ)', grupo: 'Cliente', exemplo: 'CNPJ' },
  { chave: 'cliente.documento', rotulo: 'CPF ou CNPJ', grupo: 'Cliente', exemplo: '11.222.333/0001-81' },
  { chave: 'cliente.endereco', rotulo: 'Endereço', grupo: 'Cliente', exemplo: 'Rua das Obras, 100 - Centro - Curitiba/PR - 80000-000' },
  { chave: 'cliente.telefone', rotulo: 'Telefone', grupo: 'Cliente', exemplo: '(41) 3000-0000' },
  { chave: 'cliente.email', rotulo: 'E-mail', grupo: 'Cliente', exemplo: 'contato@exemplo.com.br' },
  {
    chave: 'cliente.qualificacao',
    rotulo: 'Qualificação completa (nome, documento e endereço)',
    grupo: 'Cliente',
    exemplo: 'Construtora Exemplo Ltda, pessoa jurídica inscrita no CNPJ sob o nº 11.222.333/0001-81, com sede na Rua das Obras, 100 ...',
  },

  { chave: 'empresa.razao_social', rotulo: 'Razão social', grupo: 'Empresa (locadora)', exemplo: 'Locadora Modelo Ltda' },
  { chave: 'empresa.cnpj', rotulo: 'CNPJ', grupo: 'Empresa (locadora)', exemplo: '44.555.666/0001-60' },
  { chave: 'empresa.endereco', rotulo: 'Endereço', grupo: 'Empresa (locadora)', exemplo: 'Av. Principal, 500 - Industrial - Curitiba/PR' },
  { chave: 'empresa.telefone', rotulo: 'Telefone', grupo: 'Empresa (locadora)', exemplo: '(41) 3222-0000' },
  { chave: 'empresa.email', rotulo: 'E-mail', grupo: 'Empresa (locadora)', exemplo: 'contato@locadoramodelo.com.br' },
  {
    chave: 'empresa.qualificacao',
    rotulo: 'Qualificação completa (razão social, CNPJ e endereço)',
    grupo: 'Empresa (locadora)',
    exemplo: 'Locadora Modelo Ltda, inscrita no CNPJ sob o nº 44.555.666/0001-60, com sede na Av. Principal, 500 ...',
  },

  { chave: 'contrato.numero', rotulo: 'Número do contrato', grupo: 'Contrato', exemplo: 'CTR-2026-0001' },
  { chave: 'contrato.data_emissao', rotulo: 'Data de emissão', grupo: 'Contrato', exemplo: '06/10/2026' },
  { chave: 'contrato.data_emissao_extenso', rotulo: 'Data de emissão por extenso', grupo: 'Contrato', exemplo: '6 de outubro de 2026' },
  { chave: 'contrato.data_inicio', rotulo: 'Data de início da locação', grupo: 'Contrato', exemplo: '01/11/2026' },
  { chave: 'contrato.data_fim', rotulo: 'Data de devolução (vencimento)', grupo: 'Contrato', exemplo: '16/11/2026' },
  { chave: 'contrato.hora_retirada', rotulo: 'Hora da retirada do material', grupo: 'Contrato', exemplo: '09:00' },
  { chave: 'contrato.retirada', rotulo: 'Data e hora da retirada', grupo: 'Contrato', exemplo: '01/11/2026 às 09:00' },
  { chave: 'contrato.prazo', rotulo: 'Prazo em dias', grupo: 'Contrato', exemplo: '15 dias' },
  { chave: 'contrato.valor_total', rotulo: 'Valor total', grupo: 'Contrato', exemplo: 'R$ 4.800,00' },
  { chave: 'contrato.valor_total_extenso', rotulo: 'Valor total por extenso', grupo: 'Contrato', exemplo: 'quatro mil e oitocentos reais' },
  { chave: 'contrato.multa_atraso', rotulo: 'Multa por atraso', grupo: 'Contrato', exemplo: '50% do valor do contrato' },
  { chave: 'contrato.juros_mora', rotulo: 'Juros de mora', grupo: 'Contrato', exemplo: '2% ao mês' },
  { chave: 'contrato.caucao', rotulo: 'Valor da caução', grupo: 'Contrato', exemplo: 'R$ 1.440,00 (mil quatrocentos e quarenta reais)' },
  { chave: 'contrato.caucao_condicoes', rotulo: 'Condições de devolução da caução', grupo: 'Contrato', exemplo: 'devolvida em até 5 dias úteis após a vistoria' },
  { chave: 'contrato.condicoes_extras', rotulo: 'Outras condições', grupo: 'Contrato', exemplo: 'Entrega e retirada por conta do locatário.' },
  { chave: 'contrato.observacoes', rotulo: 'Observações', grupo: 'Contrato', exemplo: 'Retirar na loja matriz.' },

  { chave: 'tabela_itens', rotulo: 'Tabela de equipamentos (com patrimônio)', grupo: 'Blocos prontos', exemplo: 'tabela', bloco: true },
  { chave: 'assinaturas', rotulo: 'Local de assinaturas (locadora, locatário e testemunhas)', grupo: 'Blocos prontos', exemplo: 'assinaturas', bloco: true },
] as const;

export const GRUPOS_CAMPOS: readonly GrupoCampo[] = ['Cliente', 'Empresa (locadora)', 'Contrato', 'Blocos prontos'];

const POR_CHAVE = new Map(CAMPOS_MODELO.map((c) => [c.chave, c]));
export const campoDoModelo = (chave: string): CampoModelo | undefined => POR_CHAVE.get(chave);

export interface ProblemaModelo {
  /** Linha do texto (a partir de 1). */
  linha: number;
  mensagem: string;
}

export interface AnaliseModelo {
  problemas: ProblemaModelo[];
  /** Campos usados no texto, sem repetição. */
  campos: string[];
}

const PADRAO_CAMPO = /\{\{([^{}]*)\}\}/g;

/** Confere campos desconhecidos, chaves mal fechadas e blocos `{{#se}}` sem fechar. */
export function analisarModelo(corpo: string): AnaliseModelo {
  // No formato HTML do editor Normal, a análise vê o texto puro (uma linha por parágrafo).
  const texto = (ehCorpoHtml(corpo) ? textoPlanoDoHtml(semMarcaHtml(corpo)) : corpo).replace(/\r\n?/g, '\n');
  const problemas: ProblemaModelo[] = [];
  const usados = new Set<string>();
  let seAberto: { linha: number; campo: string } | null = null;

  let linha = 1;
  let posicao = 0;
  for (const m of texto.matchAll(PADRAO_CAMPO)) {
    const inicio = m.index!;
    linha += contarLinhas(texto, posicao, inicio);
    posicao = inicio;
    const interno = m[1]!.trim();

    if (interno === '') {
      problemas.push({ linha, mensagem: 'Há um campo vazio entre chaves duplas.' });
    } else if (interno === '/se') {
      if (seAberto) seAberto = null;
      else problemas.push({ linha, mensagem: '{{/se}} sem um {{#se ...}} antes dele.' });
    } else if (interno === '#se' || interno.startsWith('#se ')) {
      const campo = interno.slice(3).trim();
      const definicao = campoDoModelo(campo);
      if (!definicao || definicao.bloco) {
        problemas.push({ linha, mensagem: `{{#se}} precisa de um campo conhecido: "${campo}" não serve.` });
      } else {
        usados.add(campo);
      }
      if (seAberto) {
        problemas.push({ linha, mensagem: `{{#se ${campo}}} não pode ficar dentro de outro {{#se}} (o da linha ${seAberto.linha}).` });
      }
      seAberto = { linha, campo };
    } else {
      const definicao = campoDoModelo(interno);
      if (!definicao) {
        problemas.push({ linha, mensagem: `Campo desconhecido: {{${interno}}}. Use o menu "Inserir campo".` });
      } else {
        usados.add(interno);
        if (definicao.bloco && !estaSozinhoNaLinha(texto, inicio, inicio + m[0].length)) {
          problemas.push({ linha, mensagem: `{{${interno}}} precisa ficar sozinho numa linha.` });
        }
      }
    }
  }
  if (seAberto) {
    problemas.push({ linha: seAberto.linha, mensagem: `{{#se ${seAberto.campo}}} não foi fechado com {{/se}}.` });
  }

  // O que sobrar de chaves duplas, depois de tirar os campos válidos, está mal fechado.
  const resto = texto.replace(PADRAO_CAMPO, (m) => m.replace(/[^\n]/g, ' '));
  for (const m of resto.matchAll(/\{\{|\}\}/g)) {
    const l = 1 + contarLinhas(resto, 0, m.index!);
    problemas.push({
      linha: l,
      mensagem: m[0] === '{{' ? 'Há "{{" sem o "}}" correspondente.' : 'Há "}}" sem o "{{" correspondente.',
    });
  }

  problemas.sort((a, b) => a.linha - b.linha);
  return { problemas, campos: [...usados] };
}

function contarLinhas(texto: string, de: number, ate: number): number {
  let n = 0;
  for (let i = de; i < ate; i++) if (texto.charCodeAt(i) === 10) n++;
  return n;
}

function estaSozinhoNaLinha(texto: string, inicio: number, fim: number): boolean {
  const comecoLinha = texto.lastIndexOf('\n', inicio - 1) + 1;
  const fimLinhaIdx = texto.indexOf('\n', fim);
  const fimLinha = fimLinhaIdx === -1 ? texto.length : fimLinhaIdx;
  return texto.slice(comecoLinha, inicio).trim() === '' && texto.slice(fim, fimLinha).trim() === '';
}

// ---------- Entrada e saída da API ----------

export const MODELO_TEXTO_MAXIMO = 100_000;

export const salvarModeloSchema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome do modelo.').max(80, 'O nome é longo demais.'),
  corpo: z
    .string()
    .transform((t) => t.replace(/\r\n?/g, '\n').trim())
    .pipe(
      z
        .string()
        .min(1, 'Escreva o texto do modelo.')
        .max(MODELO_TEXTO_MAXIMO, 'O texto do modelo é longo demais.'),
    ),
  ativo: z.boolean().default(true),
});
export type SalvarModeloInput = z.output<typeof salvarModeloSchema>;

export const previaModeloSchema = z.object({
  corpo: z.string().max(MODELO_TEXTO_MAXIMO, 'O texto do modelo é longo demais.'),
});

export const listarModelosSchema = paginacaoSchema.extend({
  busca: z.string().trim().max(80).optional(),
  situacao: z.enum(['ativos', 'inativos', 'todos']).default('todos'),
});
export type ListarModelosParams = z.infer<typeof listarModelosSchema>;

export interface ModeloContratoResumoDto {
  id: number;
  nome: string;
  ativo: boolean;
  /** Modelo que vem instalado no sistema (não pode ser excluído). */
  padrao: boolean;
  /** Sobe a cada vez que o texto muda. */
  versao: number;
  /** Quantidade de problemas no texto (campo desconhecido, chave mal fechada...). */
  avisos: number;
  emUso: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ModeloContratoDto extends ModeloContratoResumoDto {
  corpo: string;
  problemas: ProblemaModelo[];
}

export interface PreviaModeloDto {
  /** Documento HTML completo, o mesmo que vira PDF, com dados fictícios. */
  html: string;
  problemas: ProblemaModelo[];
}
