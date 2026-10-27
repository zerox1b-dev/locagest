/**
 * Manual do editor de modelos de contrato. É a fonte única: a tela de Ajuda (Configurações) e o PDF do manual
 * são montados a partir daqui, e a lista de campos vem de `CAMPOS_MODELO`, então um campo novo entra sozinho.
 */

export interface ExemploManual {
  legenda: string;
  /** Texto exatamente como se escreve no modelo. */
  codigo: string;
}

/** Caixa de destaque dentro de uma seção: dica (azul) ou atenção (âmbar). */
export interface AvisoManual {
  tipo: 'dica' | 'atencao';
  texto: string;
}

export interface SecaoManual {
  id: string;
  titulo: string;
  paragrafos?: string[];
  itens?: string[];
  exemplos?: ExemploManual[];
  avisos?: AvisoManual[];
}

export interface ManualEditor {
  titulo: string;
  introducao: string;
  /** Seções antes da lista de campos (que é gerada do catálogo). */
  antes: SecaoManual[];
  /** Seções depois da lista de campos. */
  depois: SecaoManual[];
}

/** Seção do índice (a lista de campos é gerada do catálogo e entra entre `antes` e `depois`). */
export interface EntradaIndiceManual {
  id: string;
  titulo: string;
  /** Número da seção, a partir de 1. */
  numero: number;
}

export const ID_SECAO_CAMPOS = 'campos';

export function indiceManual(manual: ManualEditor): EntradaIndiceManual[] {
  const titulos = [
    ...manual.antes.map((s) => ({ id: s.id, titulo: s.titulo })),
    { id: ID_SECAO_CAMPOS, titulo: 'Lista de campos' },
    ...manual.depois.map((s) => ({ id: s.id, titulo: s.titulo })),
  ];
  return titulos.map((t, i) => ({ ...t, numero: i + 1 }));
}

export const NOME_ARQUIVO_MANUAL_EDITOR = 'manual-editor-de-modelos.pdf';

export const MANUAL_EDITOR: ManualEditor = {
  titulo: 'Manual do editor de modelos de contrato',
  introducao:
    'O modelo é o texto-base do contrato. Você escreve uma vez, com campos no lugar dos dados que mudam (cliente, datas, valores), e o sistema preenche tudo ao gerar o PDF de cada contrato. O modelo é escolhido no passo a passo do contrato.',
  antes: [
    {
      id: 'comecar',
      titulo: 'Como abrir e criar um modelo',
      itens: [
        'Abra Modelos de contrato no menu lateral. Já vem instalado um modelo padrão para equipamentos de obra; você pode usá-lo como está ou criar o seu.',
        'Clique em Novo modelo, dê um nome e escreva o texto. Para criar ou alterar modelos, o seu perfil de acesso precisa ter essa permissão; sem ela, o texto aparece só para leitura.',
        'Alterar um modelo não muda os contratos cujo PDF já foi gerado: cada contrato guarda o texto que foi usado nele no momento da geração.',
      ],
      avisos: [{ tipo: 'dica', texto: 'Antes de mexer no modelo padrão, duplique o texto em um modelo novo. Assim você sempre tem o original para voltar.' }],
    },
    {
      id: 'modos',
      titulo: 'Os dois modos de edição',
      paragrafos: ['Troque de modo no próprio editor. O conteúdo é o mesmo; muda só a forma de escrever.'],
      itens: [
        'Normal: funciona como um editor de texto. A barra de formatação tem título, negrito, itálico, sublinhado, alinhamento, fonte, tamanho, cor, listas e desfazer/refazer.',
        'Markdown: texto puro com marcações simples (veja a seção seguinte). Útil para colar um texto pronto. Este modo não guarda fonte, tamanho, cor nem alinhamento; para isso, use o modo Normal.',
      ],
    },
    {
      id: 'campos-como',
      titulo: 'Como inserir campos',
      paragrafos: [
        'Um campo é um nome entre chaves duplas, por exemplo {{cliente.nome}}. Ao gerar o contrato, o sistema troca o campo pelo dado real.',
      ],
      itens: [
        'Clique em Inserir campo, ou use o botão direito no texto, e escolha o dado na lista (cliente, empresa, contrato e blocos prontos).',
        'No modo Normal, os campos aparecem em azul. Um nome que não existe aparece em vermelho com sublinhado ondulado: corrija antes de salvar.',
        'Também dá para digitar o campo à mão, desde que o nome seja exatamente um da lista de campos deste manual.',
      ],
      exemplos: [
        { legenda: 'Frase com campos', codigo: 'Pelo presente instrumento, {{empresa.qualificacao}} aluga a {{cliente.qualificacao}} os equipamentos abaixo.' },
      ],
      avisos: [{ tipo: 'atencao', texto: 'Um campo com o nome errado aparece em vermelho no editor. Corrija antes de salvar.' }],
    },
    {
      id: 'markdown',
      titulo: 'Marcações do modo Markdown',
      itens: [
        '# Título: no início de uma linha, vira o título do documento, centralizado.',
        '## Cláusula 1ª: título de cláusula.',
        '- item: item de lista.',
        '**texto**: negrito.',
        'Uma linha em branco separa parágrafos; uma quebra de linha simples é mantida.',
      ],
      exemplos: [
        {
          legenda: 'Trecho de contrato em Markdown',
          codigo: '# CONTRATO DE LOCAÇÃO Nº {{contrato.numero}}\n\n## Cláusula 1ª - Do objeto\nO locador cede ao locatário, em locação, os equipamentos relacionados abaixo.\n\n{{tabela_itens}}',
        },
      ],
    },
  ],
  depois: [
    {
      id: 'condicional',
      titulo: 'Trecho que só aparece quando há valor',
      avisos: [{ tipo: 'dica', texto: 'Use o bloco condicional em tudo que é opcional (caução, multa, observações). Assim o contrato não fica com frases soltas quando o dado não existe.' }],
      paragrafos: [
        'Alguns dados são opcionais, como a caução, a multa ou as observações. Para o trecho inteiro sumir quando o campo estiver vazio, envolva-o com {{#se campo}} e {{/se}}. No modo Normal, escolha Só se preenchido ao inserir o campo.',
        'O bloco condicional não pode ser colocado dentro de outro.',
      ],
      exemplos: [
        {
          legenda: 'Caução só aparece se houver valor',
          codigo: '{{#se contrato.caucao}}\nO locatário entrega a título de caução {{contrato.caucao}}, {{contrato.caucao_condicoes}}.\n{{/se}}',
        },
      ],
    },
    {
      id: 'blocos',
      titulo: 'Blocos prontos',
      paragrafos: ['Dois blocos já vêm formatados pelo sistema e devem ficar sozinhos em um parágrafo (ou numa linha, no modo Markdown):'],
      itens: [
        '{{tabela_itens}}: tabela de equipamentos, com colunas de equipamento, marca, patrimônio, quantidade e valor.',
        '{{assinaturas}}: local de assinaturas da locadora, do locatário e das testemunhas.',
      ],
    },
    {
      id: 'previa',
      titulo: 'Conferir antes de salvar',
      itens: [
        'Pré-visualizar mostra o contrato com dados fictícios, como ficará o PDF.',
        'Linhas com problema (campo que não existe, bloco condicional aberto e não fechado) aparecem como avisos; clicar no aviso leva o cursor até a linha.',
        'Com o modelo salvo, escolha-o no passo Modelo ao criar um contrato.',
      ],
    },
  ],
};
