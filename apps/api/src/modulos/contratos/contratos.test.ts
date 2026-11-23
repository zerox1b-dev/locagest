import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../../testes/ajudas';
import { CORPO_MODELO_PADRAO, garantirModeloPadrao } from '../modelos-contrato/modelo-padrao';

let amb: Ambiente;
let clienteId: number;
let andaime: number; // por quantidade, 10 em estoque
let notebook: number; // por unidade (patrimoniado), 4 unidades
let unidadesNotebook: { id: number; codigo: string; patrimonio: string }[];
let modeloId: number;

const PDF = Buffer.from('%PDF-1.4\n%assinado de teste\n');
const diaria = (quantidade: number, valor = 15_000) => ({ periodo: 'diaria', quantidade, valorUnitarioCentavos: valor });

/** "Hoje" no servidor é 06/10/2026. Contrato de 01/11 a 16/11 (15 diárias). */
const dados = (extra: Record<string, unknown> = {}) => ({
  clienteId,
  inicioEm: '2026-11-01',
  vencimentoEm: '2026-11-16',
  itens: [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }],
  ...extra,
});

const itemNotebook = (unidades: number[], quantidade = unidades.length) => ({
  produtoId: notebook,
  quantidade,
  periodos: [diaria(15, 9_000)],
  unidadeIds: unidades,
});

async function criar(extra: Record<string, unknown> = {}) {
  const r = await amb.enviar('POST', '/api/contratos', dados(extra));
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  return r.corpo;
}

const condicoes = (extra: Record<string, unknown> = {}) => ({
  modeloId,
  condicoes: { multaTipo: 'percentual', multaValor: 5000, jurosMoraBp: 200, caucaoCentavos: 10_000, ...extra },
});

async function preparar(id: number, extra: Record<string, unknown> = {}) {
  const r = await amb.enviar('PUT', `/api/contratos/${id}/condicoes`, condicoes(extra));
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return r.corpo;
}

const gerarPdf = (id: number) => amb.enviar('POST', `/api/contratos/${id}/gerar-pdf`);

/** Cria o contrato, define as condições e gera o PDF. */
async function gerado(extra: Record<string, unknown> = {}) {
  const c = await criar(extra);
  await preparar(c.id);
  const r = await gerarPdf(c.id);
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return r.corpo;
}

async function ativo(extra: Record<string, unknown> = {}) {
  const c = await gerado(extra);
  const r = await amb.enviar('POST', `/api/contratos/${c.id}/ativar`);
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return r.corpo;
}

/** Quantos estão livres no período (mesma consulta que a tela usa). */
async function disponivel(produtoId: number, inicio = '2026-11-01', fim = '2026-11-16') {
  const r = await amb.get(`/api/orcamentos/disponibilidade?inicio=${inicio}&fim=${fim}&produtoIds=${produtoId}`);
  return r.corpo[produtoId] as number;
}

async function anexar(id: number, conteudo: Buffer = PDF, tipo = 'application/pdf', nome = 'Contrato assinado ç.pdf') {
  const r = await amb.app.fastify.inject({
    method: 'PUT',
    url: `/api/contratos/${id}/assinado`,
    cookies: amb.cookies,
    headers: { 'content-type': tipo, 'x-nome-arquivo': encodeURIComponent(nome) },
    payload: conteudo,
  });
  return { status: r.statusCode, corpo: r.body ? JSON.parse(r.body) : undefined };
}

beforeEach(async () => {
  amb = await criarAmbiente();
  garantirModeloPadrao(amb.app.db);
  clienteId = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria da Silva' })).corpo.id;
  andaime = (
    await amb.enviar('POST', '/api/produtos', {
      nome: 'Andaime tubular',
      prefixo: 'AND',
      controle: 'quantidade',
      quantidadeTotal: 10,
      precos: { diaria: 1500, semanal: 7000, mensal: 22000 },
    })
  ).corpo.id;
  notebook = (await amb.enviar('POST', '/api/produtos', { nome: 'Notebook', prefixo: 'NOT', controle: 'unidade', patrimoniado: true, precos: {} })).corpo.id;
  await amb.enviar('POST', `/api/produtos/${notebook}/unidades`, {
    unidades: [{ patrimonio: 'NB-1' }, { patrimonio: 'NB-2' }, { patrimonio: 'NB-3' }, { patrimonio: 'NB-4' }],
  });
  unidadesNotebook = (await amb.get(`/api/produtos/${notebook}/unidades`)).corpo.itens;
  modeloId = (await amb.get('/api/modelos-contrato')).corpo.itens[0].id;
});

describe('deslocamento de entrega e retirada', () => {
  it('soma ao total do contrato criado direto', async () => {
    const c = await criar({ descontoCentavos: 10_000, entregaCentavos: 25_000 });
    expect(c).toMatchObject({ subtotalCentavos: 450_000, descontoCentavos: 10_000, entregaCentavos: 25_000, totalCentavos: 465_000 });
  });
});

describe('criar e numerar', () => {
  it('cria rascunho com totais calculados em centavos e número CTR sequencial', async () => {
    const c = await criar({ descontoCentavos: 10_000 });
    expect(c).toMatchObject({
      numero: 'CTR-2026-0001',
      status: 'rascunho',
      subtotalCentavos: 450_000,
      descontoCentavos: 10_000,
      totalCentavos: 440_000,
      inicioEm: '2026-11-01',
      vencimentoEm: '2026-11-16',
      orcamento: null,
      modelo: null,
    });
    expect((await criar()).numero).toBe('CTR-2026-0002');
  });

  it('a numeração de contrato é independente da de orçamento', async () => {
    const o = await amb.enviar('POST', '/api/orcamentos', {
      clienteId,
      validadeAte: '2026-10-20',
      inicioPrevisto: '2026-11-01',
      fimPrevisto: '2026-11-16',
      itens: [{ produtoId: andaime, quantidade: 1, periodos: [diaria(15)] }],
    });
    expect(o.corpo.numero).toBe('ORC-2026-0001');
    expect((await criar()).numero).toBe('CTR-2026-0001');
  });

  it('valida a entrada', async () => {
    expect((await amb.enviar('POST', '/api/contratos', { ...dados(), vencimentoEm: '2026-10-31' })).status).toBe(400);
    expect((await amb.enviar('POST', '/api/contratos', dados({ clienteId: 9999 }))).status).toBe(400);
    const sobra = await amb.enviar('POST', '/api/contratos', dados({ itens: [{ produtoId: andaime, quantidade: 11, periodos: [diaria(15)] }] }));
    expect(sobra.status).toBe(409);
    expect(sobra.corpo.campos['itens.0.quantidade']).toContain('disponível');
    expect((await amb.get('/api/contratos/9999')).status).toBe(404);
  });

  it('permite período anterior ao dia atual e mantém a regra da data final', async () => {
    const retroativo = await criar({ inicioEm: '2026-09-01', vencimentoEm: '2026-09-10' });
    expect(retroativo).toMatchObject({ inicioEm: '2026-09-01', vencimentoEm: '2026-09-10', status: 'rascunho' });
    expect((await amb.enviar('POST', '/api/contratos', dados({ inicioEm: '2026-09-10', vencimentoEm: '2026-09-01' }))).status).toBe(400);
  });

  it('produto por quantidade não aceita unidades, e por unidade não aceita mais que a quantidade', async () => {
    const [a, b] = unidadesNotebook;
    const comUnidade = await amb.enviar('POST', '/api/contratos', dados({ itens: [{ produtoId: andaime, quantidade: 1, periodos: [diaria(15)], unidadeIds: [a!.id] }] }));
    expect(comUnidade.status).toBe(400);
    const demais = await amb.enviar('POST', '/api/contratos', dados({ itens: [{ ...itemNotebook([a!.id, b!.id], 1) }] }));
    expect(demais.status).toBe(400);
  });

  it('o rascunho aceita menos unidades que a quantidade (a escolha se completa depois)', async () => {
    const c = await criar({ itens: [itemNotebook([unidadesNotebook[0]!.id], 2)] });
    expect(c.itens[0].unidades).toHaveLength(1);
    expect(c.pendencias.join(' ')).toContain('escolha 2 unidades (1 escolhida)');
  });

  it('padrões das condições vêm das configurações', async () => {
    expect((await amb.get('/api/contratos/padroes')).corpo).toEqual({
      hoje: '2026-10-06',
      padroes: { multaPercentualBp: 5000, jurosMoraBp: 200, caucaoPercentualBp: 3000 },
    });
    amb.configurar('contrato.caucao_percentual_bp', '0');
    expect((await amb.get('/api/contratos/padroes')).corpo.padroes.caucaoPercentualBp).toBe(0);
  });
});

describe('o rascunho não segura estoque', () => {
  it('só passa a segurar ao gerar o PDF', async () => {
    const c = await criar();
    expect(await disponivel(andaime)).toBe(10);
    await preparar(c.id);
    expect(await disponivel(andaime)).toBe(10);
    await gerarPdf(c.id);
    expect(await disponivel(andaime)).toBe(8);
    expect(await disponivel(andaime, '2026-12-01', '2026-12-10')).toBe(10);
  });

  it('as consultas de disponibilidade das telas podem ignorar o próprio contrato', async () => {
    const c = await gerado();
    const lote = async (extra = '') =>
      (await amb.get(`/api/orcamentos/disponibilidade?inicio=2026-11-01&fim=2026-11-16&produtoIds=${andaime}${extra}`)).corpo[andaime];
    const lista = async (extra = '') =>
      (await amb.get(`/api/orcamentos/produtos-disponiveis?inicio=2026-11-01&fim=2026-11-16${extra}`)).corpo.itens.find((p: { id: number }) => p.id === andaime).disponivel;
    expect(await lote()).toBe(8);
    expect(await lote(`&ignorarContratoId=${c.id}`)).toBe(10);
    expect(await lista()).toBe(8);
    expect(await lista(`&ignorarContratoId=${c.id}`)).toBe(10);
  });

  it('o próprio contrato não bloqueia a si mesmo ao ser editado', async () => {
    const c = await gerado();
    const r = await amb.enviar('PUT', `/api/contratos/${c.id}`, dados({ itens: [{ produtoId: andaime, quantidade: 10, periodos: [diaria(15)] }] }));
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  });
});

describe('pendências e geração do PDF', () => {
  it('lista o que falta e não gera enquanto faltar', async () => {
    const c = await criar();
    expect(c.pendencias).toEqual(['Escolha o modelo do contrato.', 'Revise e salve as condições do contrato (multa, juros e caução).']);
    const r = await gerarPdf(c.id);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('Escolha o modelo');
    expect(amb.gerador.chamadas).toBe(0);
  });

  it('exige as unidades escolhidas nos produtos por unidade', async () => {
    const c = await criar({ itens: [itemNotebook([unidadesNotebook[0]!.id], 2)] });
    await preparar(c.id);
    const r = await gerarPdf(c.id);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('escolha 2 unidades');
  });

  it('gera: status gerado, versão 1, PDF guardado e dados reais no texto', async () => {
    const c = await gerado({
      itens: [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }, itemNotebook([unidadesNotebook[0]!.id, unidadesNotebook[1]!.id])],
      descontoCentavos: 10_000,
    });
    expect(c).toMatchObject({ status: 'gerado', pendencias: [], modelo: { id: modeloId, versao: 1 } });
    expect(c.pdfs).toHaveLength(1);
    expect(c.pdfs[0]).toMatchObject({ versao: 1, atual: true });
    expect(c.geradoEm).toBeTruthy();

    const html = amb.gerador.ultimoHtml;
    expect(html).toContain('Maria da Silva, pessoa física, inscrita no CPF sob o nº 529.982.247-25');
    expect(html).toContain('NB-1, NB-2'); // patrimônio, nunca o código interno
    expect(html).not.toMatch(/NOT0\d/);
    expect(html).toContain('50% do valor do contrato');
    expect(html).toContain('2% ao mês');
    expect(html).toContain('R$ 100,00 (cem reais)');
    expect(html).toContain('Desconto');
    expect(html).toContain('CTR-2026-0001');
    expect(amb.gerador.ultimasOpcoes?.rodape).toBe('Contrato CTR-2026-0001');
    expect(await amb.armazenamento.ler(`contratos/${c.id}/contrato-v1.pdf`)).not.toBeNull();
  });

  it('gerar de novo cria versão nova e mantém a anterior', async () => {
    const c = await gerado();
    const r = await gerarPdf(c.id);
    expect(r.corpo.pdfs.map((p: { versao: number }) => p.versao)).toEqual([2, 1]);
    expect(await amb.armazenamento.ler(`contratos/${c.id}/contrato-v1.pdf`)).not.toBeNull();
    expect(await amb.armazenamento.ler(`contratos/${c.id}/contrato-v2.pdf`)).not.toBeNull();
  });

  it('o texto fica gravado: editar o modelo depois não altera o contrato gerado', async () => {
    const c = await gerado();
    await amb.enviar('PUT', `/api/modelos-contrato/${modeloId}`, { nome: 'Modelo padrão', corpo: '# Texto totalmente novo {{contrato.numero}}', ativo: true });
    const r = await gerarPdf(c.id);
    expect(amb.gerador.ultimoHtml).toContain('Contrato de locação de equipamentos nº CTR-2026-0001');
    expect(amb.gerador.ultimoHtml).not.toContain('Texto totalmente novo');
    expect(r.corpo.modeloAlterado).toBe(true);
  });

  it('recusa modelo com avisos, com a linha do problema', async () => {
    const ruim = (await amb.enviar('POST', '/api/modelos-contrato', { nome: 'Com erro', corpo: 'Linha 1\nOlá {{cliente.apelido}}' })).corpo;
    const c = await criar();
    await amb.enviar('PUT', `/api/contratos/${c.id}/condicoes`, { ...condicoes(), modeloId: ruim.id });
    const r = await gerarPdf(c.id);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('linha 2');
    expect(amb.gerador.chamadas).toBe(0);
  });

  it('falha do gerador não muda nada nem deixa arquivo', async () => {
    const c = await criar();
    await preparar(c.id);
    amb.gerador.falhar = true;
    expect((await gerarPdf(c.id)).status).toBe(503);
    const depois = (await amb.get(`/api/contratos/${c.id}`)).corpo;
    expect(depois.status).toBe('rascunho');
    expect(depois.pdfs).toHaveLength(0);
    expect(await disponivel(andaime)).toBe(10);
  });

  it('recusa gerar quando outro contrato já segurou o estoque', async () => {
    const c = await criar({ itens: [{ produtoId: andaime, quantidade: 8, periodos: [diaria(15)] }] });
    await preparar(c.id);
    await gerado({ itens: [{ produtoId: andaime, quantidade: 5, periodos: [diaria(15)] }] });
    const r = await gerarPdf(c.id);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('Não há estoque suficiente de Andaime tubular');
  });

  it('avisa (sem bloquear) que os dados da empresa estão em branco', async () => {
    const c = await criar();
    expect(c.avisos[0]).toContain('dados da empresa');
    const { empresa } = await import('../../db/schema');
    amb.app.db.insert(empresa).values({ id: 1, razaoSocial: 'Aluga Tudo ME', atualizadoEm: new Date().toISOString() }).run();
    expect((await amb.get(`/api/contratos/${c.id}`)).corpo.avisos).toEqual([]);
  });

  it('a pré-visualização mostra o contrato com os dados reais e marca de rascunho', async () => {
    const c = await criar();
    expect((await amb.get(`/api/contratos/${c.id}/previa`)).status).toBe(409);
    await preparar(c.id);
    const r = await amb.get(`/api/contratos/${c.id}/previa`);
    expect(r.status).toBe(200);
    expect(r.corpo.html).toContain('Maria da Silva');
    expect(r.corpo.html).toContain('RASCUNHO');
    expect(r.corpo.problemas).toEqual([]);
  });

  it('o modelo padrão gera sem nenhum aviso', async () => {
    expect((await amb.get('/api/modelos-contrato')).corpo.itens[0].avisos).toBe(0);
    expect(CORPO_MODELO_PADRAO).toContain('{{tabela_itens}}');
  });
});

describe('testemunhas', () => {
  const salvar = (id: number, testemunhas: unknown) => amb.enviar('PUT', `/api/contratos/${id}/testemunhas`, { testemunhas });

  it('começa sem testemunhas e o passo ainda não confirmado', async () => {
    const c = await criar();
    expect(c.testemunhas).toEqual([]);
    expect(c.testemunhasDefinidas).toBe(false);
  });

  it('grava nome e CPF (só dígitos), na ordem, e marca o passo como confirmado', async () => {
    const c = await criar();
    const r = await salvar(c.id, [{ nome: 'João Pereira', cpf: '111.444.777-35' }, { nome: 'Ana Souza' }]);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo.testemunhas).toEqual([
      { nome: 'João Pereira', cpf: '11144477735' },
      { nome: 'Ana Souza', cpf: null },
    ]);
    expect(r.corpo.testemunhasDefinidas).toBe(true);
  });

  it('pode confirmar sem testemunhas (as linhas saem em branco) e regravar substitui a lista', async () => {
    const c = await criar();
    await salvar(c.id, [{ nome: 'João Pereira' }]);
    const r = await salvar(c.id, []);
    expect(r.corpo.testemunhas).toEqual([]);
    expect(r.corpo.testemunhasDefinidas).toBe(true);
  });

  it('valida: até duas, nome obrigatório e CPF com dígitos válidos', async () => {
    const c = await criar();
    expect((await salvar(c.id, [{ nome: 'A B C' }, { nome: 'D E F' }, { nome: 'G H I' }])).status).toBe(400);
    expect((await salvar(c.id, [{ nome: ' ' }])).status).toBe(400);
    const ruim = await salvar(c.id, [{ nome: 'João Pereira', cpf: '111.111.111-11' }]);
    expect(ruim.status).toBe(400);
    expect(ruim.corpo.campos['testemunhas.0.cpf']).toBe('CPF inválido.');
  });

  it('entram no bloco de assinaturas do contrato; a que falta fica em branco', async () => {
    const c = await criar();
    await preparar(c.id);
    await salvar(c.id, [{ nome: 'João Pereira', cpf: '11144477735' }]);
    const html = (await amb.get(`/api/contratos/${c.id}/previa`)).corpo.html as string;
    expect(html).toContain('João Pereira');
    expect(html).toContain('CPF 111.444.777-35');
    expect(html).toContain('Testemunha 2');
    expect(html).toContain('>Nome:<');
  });

  it('mudar as testemunhas reabre o contrato gerado; contrato ativo não se altera', async () => {
    const g = await gerado();
    const r = await salvar(g.id, [{ nome: 'João Pereira' }]);
    expect(r.corpo.status).toBe('rascunho');
    const a = await ativo();
    expect((await salvar(a.id, [{ nome: 'João Pereira' }])).status).toBe(409);
  });
});

describe('unidades', () => {
  it('lista só as unidades livres no período', async () => {
    const [a, b] = unidadesNotebook;
    const livres = async (inicio = '2026-11-01', fim = '2026-11-16', extra = '') =>
      (await amb.get(`/api/contratos/unidades-livres?produtoId=${notebook}&inicio=${inicio}&fim=${fim}${extra}`)).corpo;
    expect((await livres()).total).toBe(4);
    const c = await gerado({ itens: [itemNotebook([a!.id, b!.id])] });
    const depois = await livres();
    expect(depois.itens.map((u: { id: number }) => u.id)).toEqual([unidadesNotebook[2]!.id, unidadesNotebook[3]!.id]);
    expect((await livres('2026-12-01', '2026-12-10')).total).toBe(4);
    expect((await livres('2026-11-01', '2026-11-16', `&ignorarContratoId=${c.id}`)).total).toBe(4);
    expect((await livres('2026-11-01', '2026-11-16', '&busca=NB-3')).itens).toHaveLength(1);
  });

  it('só aceita produto por unidade', async () => {
    const r = await amb.get(`/api/contratos/unidades-livres?produtoId=${andaime}&inicio=2026-11-01&fim=2026-11-16`);
    expect(r.status).toBe(409);
  });

  it('a mesma unidade não entra em dois contratos que se sobrepõem', async () => {
    const [a] = unidadesNotebook;
    await gerado({ itens: [itemNotebook([a!.id])] });
    const outro = await amb.enviar('POST', '/api/contratos', dados({ inicioEm: '2026-11-10', vencimentoEm: '2026-11-20', itens: [itemNotebook([a!.id])] }));
    expect(outro.status).toBe(409);
    expect(outro.corpo.erro).toContain('NB-1');
    // Depois do vencimento, a mesma unidade pode ser alugada de novo.
    const depois = await amb.enviar('POST', '/api/contratos', dados({ inicioEm: '2026-11-17', vencimentoEm: '2026-11-25', itens: [itemNotebook([a!.id])] }));
    expect(depois.status).toBe(201);
  });

  it('o dia da devolução ainda segura a unidade', async () => {
    const [a] = unidadesNotebook;
    await gerado({ itens: [itemNotebook([a!.id])] });
    const mesmoDia = await amb.enviar('POST', '/api/contratos', dados({ inicioEm: '2026-11-16', vencimentoEm: '2026-11-20', itens: [itemNotebook([a!.id])] }));
    expect(mesmoDia.status).toBe(409);
  });

  it('o estoque por unidade desconta as unidades do contrato', async () => {
    expect(await disponivel(notebook)).toBe(4);
    await gerado({ itens: [itemNotebook([unidadesNotebook[0]!.id, unidadesNotebook[1]!.id])] });
    expect(await disponivel(notebook)).toBe(2);
  });

  it('recusa unidade em manutenção ou de outro produto', async () => {
    const [a] = unidadesNotebook;
    await amb.enviar('PUT', `/api/unidades/${a!.id}`, { patrimonio: 'NB-1', estado: 'manutencao' });
    const emManutencao = await amb.enviar('POST', '/api/contratos', dados({ itens: [itemNotebook([a!.id])] }));
    expect(emManutencao.status).toBe(409);
    expect(emManutencao.corpo.erro).toContain('manutenção');
    const deOutro = await amb.enviar('POST', '/api/contratos', dados({ itens: [{ ...itemNotebook([a!.id]), produtoId: andaime }] }));
    expect(deOutro.status).toBe(400);
  });
});

describe('contrato a partir de um orçamento aprovado', () => {
  async function orcamentoAprovado(quantidade = 10, extra: Record<string, unknown> = {}) {
    const o = (
      await amb.enviar('POST', '/api/orcamentos', {
        clienteId,
        validadeAte: '2026-10-20',
        inicioPrevisto: '2026-11-01',
        fimPrevisto: '2026-11-16',
        itens: [{ produtoId: andaime, quantidade, periodos: [diaria(15)] }],
        ...extra,
      })
    ).corpo;
    await amb.enviar('POST', `/api/orcamentos/${o.id}/gerar-pdf`);
    const r = await amb.enviar('POST', `/api/orcamentos/${o.id}/aprovar`);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    return r.corpo;
  }

  it('só orçamento aprovado vira contrato', async () => {
    const o = (
      await amb.enviar('POST', '/api/orcamentos', {
        clienteId,
        validadeAte: '2026-10-20',
        inicioPrevisto: '2026-11-01',
        fimPrevisto: '2026-11-16',
        itens: [{ produtoId: andaime, quantidade: 1, periodos: [diaria(15)] }],
      })
    ).corpo;
    const r = await amb.enviar('POST', '/api/contratos', dados({ orcamentoId: o.id }));
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('aprovado');
    expect((await amb.enviar('POST', '/api/contratos', dados({ orcamentoId: 9999 }))).status).toBe(400);
  });

  it('o contrato vindo de orçamento aprovado guarda o deslocamento enviado pelo passo a passo', async () => {
    const o = await orcamentoAprovado(2, { entregaCentavos: 30_000 });
    expect(o.entregaCentavos).toBe(30_000);
    const c = await criar({ orcamentoId: o.id, entregaCentavos: o.entregaCentavos, itens: [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }] });
    expect(c.entregaCentavos).toBe(30_000);
    expect(c.totalCentavos).toBe(c.subtotalCentavos + 30_000);
  });

  it('o cliente precisa ser o do orçamento', async () => {
    const o = await orcamentoAprovado(2);
    const outro = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '111.444.777-35', nome: 'João' })).corpo.id;
    const r = await amb.enviar('POST', '/api/contratos', dados({ orcamentoId: o.id, clienteId: outro }));
    expect(r.status).toBe(400);
  });

  it('o contrato usa a reserva do orçamento: gera mesmo com todo o estoque reservado', async () => {
    const o = await orcamentoAprovado(10);
    expect(await disponivel(andaime)).toBe(0);
    // Um contrato direto no mesmo período não cabe...
    expect((await amb.enviar('POST', '/api/contratos', dados())).status).toBe(409);
    // ...mas o que nasce do orçamento aprovado, sim.
    const c = await criar({ orcamentoId: o.id, itens: [{ produtoId: andaime, quantidade: 10, periodos: [diaria(15)] }] });
    expect(c.orcamento).toMatchObject({ id: o.id, numero: o.numero });
    await preparar(c.id);
    expect((await gerarPdf(c.id)).status).toBe(200);
    // O contrato assumiu a retenção: o estoque segue indisponível, agora por causa dele.
    expect(await disponivel(andaime)).toBe(0);
  });

  it('gerar o contrato termina a reserva do orçamento', async () => {
    const o = await orcamentoAprovado(4);
    expect(o.reserva.ativa).toBe(true);
    const c = await criar({ orcamentoId: o.id, itens: [{ produtoId: andaime, quantidade: 4, periodos: [diaria(15)] }] });
    await preparar(c.id);
    // Rascunho: a reserva continua segurando.
    expect((await amb.get(`/api/orcamentos/${o.id}`)).corpo.reserva.ativa).toBe(true);
    await gerarPdf(c.id);
    const depois = (await amb.get(`/api/orcamentos/${o.id}`)).corpo;
    expect(depois.reserva).toMatchObject({ ativa: false });
    expect(depois.reserva.liberadaEm).toBeTruthy();
    expect(depois.status).toBe('aprovado');
    expect(depois.contrato).toMatchObject({ id: c.id, numero: c.numero, status: 'gerado' });
    // Estoque: 4 no contrato (e não 8, contando a reserva e o contrato juntos).
    expect(await disponivel(andaime)).toBe(6);
  });

  it('um orçamento tem um contrato por vez; cancelado, libera para outro', async () => {
    const o = await orcamentoAprovado(2);
    const itens = [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }];
    const c = await criar({ orcamentoId: o.id, itens });
    const duplicado = await amb.enviar('POST', '/api/contratos', dados({ orcamentoId: o.id, itens }));
    expect(duplicado.status).toBe(409);
    expect(duplicado.corpo.erro).toContain(c.numero);
    await amb.enviar('POST', `/api/contratos/${c.id}/cancelar`);
    expect((await amb.enviar('POST', '/api/contratos', dados({ orcamentoId: o.id, itens }))).status).toBe(201);
  });
});

describe('editar, excluir e cancelar', () => {
  it('editar um contrato gerado o devolve a rascunho e libera o estoque', async () => {
    const c = await gerado();
    expect(await disponivel(andaime)).toBe(8);
    const r = await amb.enviar('PUT', `/api/contratos/${c.id}`, dados({ itens: [{ produtoId: andaime, quantidade: 3, periodos: [diaria(15)] }] }));
    expect(r.corpo).toMatchObject({ status: 'rascunho', geradoEm: null, modelo: { id: modeloId } });
    expect(r.corpo.pdfs).toHaveLength(1); // o PDF antigo continua no histórico
    expect(await disponivel(andaime)).toBe(10);
    // As condições seguem salvas; falta só gerar de novo.
    expect(r.corpo.pendencias).toEqual([]);
  });

  it('guarda a hora da retirada (só hora cheia) e ela vai para o texto do contrato', async () => {
    const c = await criar();
    const ruim = await amb.enviar('PUT', `/api/contratos/${c.id}/condicoes`, condicoes({ retiradaHora: '09:30' }));
    expect(ruim.status).toBe(400);
    const r = await amb.enviar('PUT', `/api/contratos/${c.id}/condicoes`, condicoes({ retiradaHora: '09:00' }));
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo.condicoes.retiradaHora).toBe('09:00');
    await amb.enviar('PUT', `/api/contratos/${c.id}/condicoes`, condicoes({ retiradaHora: null }));
    expect((await amb.get(`/api/contratos/${c.id}`)).corpo.condicoes.retiradaHora).toBeNull();
  });

  it('o logotipo da empresa vira marca d\'água do contrato, a menos que seja desligado', async () => {
    const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
    const sem = await gerado();
    expect(amb.gerador.ultimoHtml).not.toContain('marca-logo"'); // sem logotipo, nada de marca d'água

    const up = await amb.app.fastify.inject({ method: 'PUT', url: '/api/empresa/logotipo', cookies: amb.cookies, headers: { 'content-type': 'image/png' }, payload: PNG });
    expect(up.statusCode).toBe(200);
    expect((await gerarPdf(sem.id)).status).toBe(200);
    expect(amb.gerador.ultimoHtml).toContain('<img class="marca-logo" src="data:image/png;base64,');

    expect((await amb.enviar('PUT', '/api/empresa', { logotipoMarcaDagua: false })).corpo.logotipoMarcaDagua).toBe(false);
    expect((await gerarPdf(sem.id)).status).toBe(200);
    expect(amb.gerador.ultimoHtml).not.toContain('<img class="marca-logo"');
    expect(amb.gerador.ultimoHtml).toContain('data:image/png;base64,'); // o logotipo do cabeçalho continua
  });

  it('meia diária no contrato: guarda o período e ele sai no texto da retirada', async () => {
    const meia = { periodo: 'meia_diaria', quantidade: 1, valorUnitarioCentavos: 9_000 };
    const c = await criar({ inicioEm: '2026-11-01', vencimentoEm: '2026-11-01', meiaDiariaDe: '09:00', meiaDiariaAte: '15:00', itens: [{ produtoId: andaime, quantidade: 1, periodos: [meia] }] });
    expect(c).toMatchObject({ meiaDiariaDe: '09:00', meiaDiariaAte: '15:00' });
    const ruim = await amb.enviar('POST', '/api/contratos', dados({ meiaDiariaDe: '09:00', meiaDiariaAte: '15:00' }));
    expect(ruim.status).toBe(400); // período de vários dias não aceita meia diária
  });

  it('mudar as condições também reabre o contrato gerado', async () => {
    const c = await gerado();
    const r = await amb.enviar('PUT', `/api/contratos/${c.id}/condicoes`, condicoes({ caucaoCentavos: 20_000 }));
    expect(r.corpo.status).toBe('rascunho');
    expect(r.corpo.condicoes.caucaoCentavos).toBe(20_000);
  });

  it('contrato ativo não se edita', async () => {
    const c = await ativo();
    const r = await amb.enviar('PUT', `/api/contratos/${c.id}`, dados());
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('Renovar');
    expect((await amb.enviar('PUT', `/api/contratos/${c.id}/condicoes`, condicoes())).status).toBe(409);
  });

  it('não exclui direto: só o contrato arquivado pode ser excluído', async () => {
    const novo = await criar();
    const direto = await amb.enviar('DELETE', `/api/contratos/${novo.id}`);
    expect(direto.status).toBe(409);
    expect(direto.corpo.erro).toContain('Arquive');
    // Rascunho também pode ser arquivado e então excluído.
    expect((await amb.enviar('POST', `/api/contratos/${novo.id}/arquivar`)).status).toBe(200);
    expect((await amb.enviar('DELETE', `/api/contratos/${novo.id}`)).status).toBe(204);
    expect((await amb.get(`/api/contratos/${novo.id}`)).status).toBe(404);
  });

  it('excluir o contrato arquivado leva junto os PDFs guardados', async () => {
    const g = await gerado();
    expect((await amb.get(`/api/contratos/${g.id}`)).corpo.pdfs.length).toBeGreaterThan(0);
    await amb.enviar('POST', `/api/contratos/${g.id}/cancelar`);
    expect((await amb.enviar('DELETE', `/api/contratos/${g.id}`)).status).toBe(409); // cancelado, mas ainda fora de "Arquivados"
    await amb.enviar('POST', `/api/contratos/${g.id}/arquivar`);
    expect((await amb.enviar('DELETE', `/api/contratos/${g.id}`)).status).toBe(204);
    expect((await amb.get(`/api/contratos/${g.id}`)).status).toBe(404);
    expect((await amb.get(`/api/contratos/${g.id}/pdf`)).status).toBe(404);
  });

  it('arquiva rascunho, encerrado ou cancelado (não gerado nem ativo), tira da lista normal e permite desarquivar', async () => {
    const g = await gerado();
    expect((await amb.enviar('POST', `/api/contratos/${g.id}/arquivar`)).status).toBe(409); // gerado
    const a = await ativo();
    const recusado = await amb.enviar('POST', `/api/contratos/${a.id}/arquivar`);
    expect(recusado.status).toBe(409); // ativo segue gerando aviso de vencimento
    expect(recusado.corpo.erro).toContain('ativo');

    await amb.enviar('POST', `/api/contratos/${g.id}/cancelar`);
    const r = await amb.enviar('POST', `/api/contratos/${g.id}/arquivar`);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo).toMatchObject({ status: 'cancelado' });
    expect(r.corpo.arquivadoEm).toBeTruthy();
    expect((await amb.enviar('POST', `/api/contratos/${g.id}/arquivar`)).status).toBe(409);

    const ids = async (arquivo: string) => (await amb.get(`/api/contratos?arquivo=${arquivo}`)).corpo.itens.map((i: { id: number }) => i.id);
    expect(await ids('ativos')).not.toContain(g.id);
    expect(await ids('arquivados')).toEqual([g.id]);

    const volta = await amb.enviar('POST', `/api/contratos/${g.id}/desarquivar`);
    expect(volta.corpo.arquivadoEm).toBeNull();
    expect(await ids('ativos')).toContain(g.id);
  });

  it('cancelar libera o estoque e não vale para encerrado', async () => {
    const c = await gerado();
    expect(await disponivel(andaime)).toBe(8);
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/cancelar`);
    expect(r.corpo).toMatchObject({ status: 'cancelado' });
    expect(r.corpo.canceladoEm).toBeTruthy();
    expect(await disponivel(andaime)).toBe(10);
    expect((await amb.enviar('POST', `/api/contratos/${c.id}/cancelar`)).status).toBe(409);

    const a = await ativo();
    await amb.enviar('POST', `/api/contratos/${a.id}/encerrar`, {});
    expect((await amb.enviar('POST', `/api/contratos/${a.id}/cancelar`)).status).toBe(409);
  });

  it('cancelar um contrato ativo também libera', async () => {
    const c = await ativo();
    expect((await amb.enviar('POST', `/api/contratos/${c.id}/cancelar`)).corpo.status).toBe('cancelado');
    expect(await disponivel(andaime)).toBe(10);
  });
});

describe('ativação e contrato assinado', () => {
  it('o botão ativa um contrato gerado', async () => {
    const c = await gerado();
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/ativar`);
    expect(r.corpo).toMatchObject({ status: 'ativo', ativadoVia: 'manual' });
    expect(r.corpo.ativadoEm).toBeTruthy();
    expect((await amb.enviar('POST', `/api/contratos/${c.id}/ativar`)).status).toBe(409);
  });

  it('não ativa rascunho', async () => {
    const c = await criar();
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/ativar`);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('Gere o PDF');
  });

  it('anexar o PDF assinado ativa o contrato e guarda as duas versões', async () => {
    const c = await gerado();
    const r = await anexar(c.id);
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo).toMatchObject({ status: 'ativo', ativadoVia: 'pdf_assinado' });
    expect(r.corpo.assinados).toHaveLength(1);
    expect(r.corpo.assinados[0]).toMatchObject({ versao: 1, atual: true, nomeOriginal: 'Contrato assinado ç.pdf' });
    expect(r.corpo.pdfs).toHaveLength(1); // a versão sem assinatura continua lá
    expect(await amb.armazenamento.ler(`contratos/${c.id}/assinado-v1.pdf`)).toEqual(PDF);
  });

  it('anexar de novo cria nova versão, sem sobrescrever e sem reativar', async () => {
    const c = await gerado();
    await anexar(c.id);
    const segunda = Buffer.from('%PDF-1.4\n%segunda assinatura\n');
    const r = await anexar(c.id, segunda, 'application/pdf', 'v2.pdf');
    expect(r.corpo.assinados.map((a: { versao: number }) => a.versao)).toEqual([2, 1]);
    expect(await amb.armazenamento.ler(`contratos/${c.id}/assinado-v1.pdf`)).toEqual(PDF);
    expect(await amb.armazenamento.ler(`contratos/${c.id}/assinado-v2.pdf`)).toEqual(segunda);
  });

  it('aceita foto do contrato assinado, conferindo o conteúdo real', async () => {
    const c = await gerado();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const r = await anexar(c.id, png, 'image/png', 'foto.png');
    expect(r.status).toBe(200);
    expect(await amb.armazenamento.ler(`contratos/${c.id}/assinado-v1.png`)).not.toBeNull();
  });

  it('recusa arquivo que não é PDF nem imagem, mesmo com o tipo certo no cabeçalho', async () => {
    const c = await gerado();
    const r = await anexar(c.id, Buffer.from('isto é só texto, não um PDF'), 'application/pdf');
    expect(r.status).toBe(415);
    expect((await amb.get(`/api/contratos/${c.id}`)).corpo.status).toBe('gerado');
    expect((await anexar(c.id, Buffer.alloc(0))).status).toBe(400);
  });

  it('não anexa em rascunho nem em contrato cancelado', async () => {
    const r = await criar();
    expect((await anexar(r.id)).status).toBe(409);
    const c = await gerado();
    await amb.enviar('POST', `/api/contratos/${c.id}/cancelar`);
    expect((await anexar(c.id)).status).toBe(409);
  });

  it('respeita o limite de tamanho configurado', async () => {
    amb = await criarAmbiente({ anexoMaxBytes: 64 });
    garantirModeloPadrao(amb.app.db);
    // Contrato mínimo para ter onde anexar: o limite é conferido antes de qualquer regra.
    const r = await anexar(1, Buffer.concat([PDF, Buffer.alloc(200)]));
    expect(r.status).toBe(413);
  });

  it('baixa o PDF atual, o assinado e qualquer versão pelo documento', async () => {
    const c = await gerado();
    await anexar(c.id);
    const pdf = await amb.app.fastify.inject({ method: 'GET', url: `/api/contratos/${c.id}/pdf`, cookies: amb.cookies });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toContain('CTR-2026-0001.pdf');
    const assinado = await amb.app.fastify.inject({ method: 'GET', url: `/api/contratos/${c.id}/assinado`, cookies: amb.cookies });
    expect(assinado.statusCode).toBe(200);
    expect(assinado.headers['content-disposition']).toContain('CTR-2026-0001-assinado.pdf');
    expect(assinado.rawPayload).toEqual(PDF);

    const doc = (await amb.get(`/api/contratos/${c.id}`)).corpo.assinados[0];
    const porDocumento = await amb.app.fastify.inject({ method: 'GET', url: `/api/documentos/${doc.id}/arquivo`, cookies: amb.cookies });
    expect(porDocumento.statusCode).toBe(200);
    expect(porDocumento.rawPayload).toEqual(PDF);
    expect((await amb.get('/api/documentos/9999/arquivo')).status).toBe(404);
  });

  it('sem PDF assinado, o download do assinado dá 404 claro', async () => {
    const c = await gerado();
    const r = await amb.get(`/api/contratos/${c.id}/assinado`);
    expect(r.status).toBe(404);
    expect(r.corpo.erro).toContain('assinado');
  });
});

describe('contrato ativo vencido', () => {
  it('continua segurando o estoque até ser encerrado', async () => {
    const c = await ativo();
    amb.definirHoje('2026-12-01'); // venceu em 16/11
    const lista = (await amb.get('/api/contratos')).corpo.itens[0];
    expect(lista).toMatchObject({ vencido: true, diasParaVencer: -15 });
    // Em janeiro o equipamento ainda não voltou: continua indisponível.
    expect(await disponivel(andaime, '2027-01-10', '2027-01-20')).toBe(8);
    await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, {});
    expect(await disponivel(andaime, '2027-01-10', '2027-01-20')).toBe(10);
  });

  it('contrato gerado vencido não segura nada além do próprio período', async () => {
    await gerado();
    amb.definirHoje('2026-12-01');
    expect(await disponivel(andaime, '2027-01-10', '2027-01-20')).toBe(10);
  });

  it('calcula os dias até o vencimento só para contratos ativos', async () => {
    await ativo();
    await gerado({ inicioEm: '2026-12-01', vencimentoEm: '2026-12-10' });
    const itens = (await amb.get('/api/contratos?ordem=numero&direcao=asc')).corpo.itens;
    expect(itens[0]).toMatchObject({ status: 'ativo', diasParaVencer: 41, vencido: false });
    expect(itens[1]).toMatchObject({ status: 'gerado', diasParaVencer: null, vencido: false });
  });
});

describe('encerrar', () => {
  it('libera o estoque e marca o contrato como encerrado', async () => {
    const c = await ativo();
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, {});
    expect(r.corpo.status).toBe('encerrado');
    expect(r.corpo.encerradoEm).toBeTruthy();
    expect(await disponivel(andaime)).toBe(10);
  });

  it('só encerra contrato ativo', async () => {
    const g = await gerado();
    expect((await amb.enviar('POST', `/api/contratos/${g.id}/encerrar`, {})).status).toBe(409);
    const a = await amb.enviar('POST', `/api/contratos/${g.id}/ativar`);
    expect(a.status).toBe(200);
    await amb.enviar('POST', `/api/contratos/${g.id}/encerrar`, {});
    expect((await amb.enviar('POST', `/api/contratos/${g.id}/encerrar`, {})).status).toBe(409);
  });

  it('unidades que voltaram com problema vão para manutenção ou baixa; as outras seguem ativas', async () => {
    const [a, b, c3] = unidadesNotebook;
    const c = await ativo({ itens: [itemNotebook([a!.id, b!.id, c3!.id])] });
    const item = c.itens[0];
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, {
      itens: [{ itemId: item.id, unidades: [{ unidadeId: a!.id, destino: 'manutencao' }, { unidadeId: b!.id, destino: 'baixa' }] }],
    });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    const estados = Object.fromEntries(
      (await amb.get(`/api/produtos/${notebook}/unidades`)).corpo.itens.map((u: { id: number; estado: string }) => [u.id, u.estado]),
    );
    expect(estados).toMatchObject({ [a!.id]: 'manutencao', [b!.id]: 'baixa', [c3!.id]: 'ativo' });
    // A unidade que voltou boa e a que nunca saiu estão livres; as outras duas saíram do estoque.
    expect(await disponivel(notebook)).toBe(2);
  });

  it('lança manutenção e baixa de produto por quantidade', async () => {
    const c = await ativo({ itens: [{ produtoId: andaime, quantidade: 4, periodos: [diaria(15)] }] });
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, { itens: [{ itemId: c.itens[0].id, manutencao: 1, baixa: 2 }] });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    const produto = (await amb.get(`/api/produtos/${andaime}`)).corpo;
    expect(produto.estoque).toMatchObject({ total: 10, ativas: 7, manutencao: 1, baixa: 2 });
    const ajustes = (await amb.get(`/api/produtos/${andaime}/ajustes`)).corpo.itens;
    expect(ajustes.map((x: { observacoes: string }) => x.observacoes)).toEqual(['Devolução do contrato CTR-2026-0001', 'Devolução do contrato CTR-2026-0001']);
  });

  it('valida o que foi marcado e não encerra pela metade', async () => {
    const c = await ativo({ itens: [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }] });
    const itemId = c.itens[0].id;
    const demais = await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, { itens: [{ itemId, manutencao: 2, baixa: 1 }] });
    expect(demais.status).toBe(400);
    const naoExiste = await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, { itens: [{ itemId: 9999, manutencao: 1 }] });
    expect(naoExiste.status).toBe(400);
    const comUnidade = await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, { itens: [{ itemId, unidades: [{ unidadeId: unidadesNotebook[0]!.id, destino: 'baixa' }] }] });
    expect(comUnidade.status).toBe(400);
    expect((await amb.get(`/api/contratos/${c.id}`)).corpo.status).toBe('ativo');
  });

  it('recusa unidade que não é do contrato', async () => {
    const [a, b] = unidadesNotebook;
    const c = await ativo({ itens: [itemNotebook([a!.id])] });
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, {
      itens: [{ itemId: c.itens[0].id, unidades: [{ unidadeId: b!.id, destino: 'baixa' }] }],
    });
    expect(r.status).toBe(400);
    expect((await amb.get(`/api/produtos/${notebook}/unidades`)).corpo.itens.find((u: { id: number }) => u.id === b!.id).estado).toBe('ativo');
  });
});

describe('renovar', () => {
  it('estende o vencimento, soma o valor e guarda o histórico', async () => {
    const c = await ativo();
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/renovar`, { vencimentoEm: '2026-12-01', valorCentavos: 100_000, observacoes: 'Mais 15 dias' });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo).toMatchObject({ vencimentoEm: '2026-12-01', totalCentavos: c.totalCentavos + 100_000, status: 'ativo' });
    expect(r.corpo.renovacoes).toHaveLength(1);
    expect(r.corpo.renovacoes[0]).toMatchObject({ vencimentoAnterior: '2026-11-16', vencimentoNovo: '2026-12-01', valorCentavos: 100_000, observacoes: 'Mais 15 dias' });
    // O estoque passa a ficar segurado até o novo vencimento.
    expect(await disponivel(andaime, '2026-11-25', '2026-11-30')).toBe(8);
  });

  it('só renova contrato ativo, para uma data depois do vencimento', async () => {
    const g = await gerado();
    expect((await amb.enviar('POST', `/api/contratos/${g.id}/renovar`, { vencimentoEm: '2026-12-01' })).status).toBe(409);
    await amb.enviar('POST', `/api/contratos/${g.id}/ativar`);
    const volta = await amb.enviar('POST', `/api/contratos/${g.id}/renovar`, { vencimentoEm: '2026-11-10' });
    expect(volta.status).toBe(400);
    expect(volta.corpo.campos.vencimentoEm).toBeDefined();
  });

  it('não renova quando outro contrato já ocupa o período novo', async () => {
    const c = await ativo({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerado({ inicioEm: '2026-11-20', vencimentoEm: '2026-11-30', itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/renovar`, { vencimentoEm: '2026-11-25' });
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('Não há estoque suficiente');
    expect((await amb.get(`/api/contratos/${c.id}`)).corpo.vencimentoEm).toBe('2026-11-16');
  });

  it('não renova quando a mesma unidade já está em outro contrato no período novo', async () => {
    const [a, b] = unidadesNotebook;
    const c = await ativo({ itens: [itemNotebook([a!.id])] });
    // Outro contrato começa no dia seguinte ao vencimento e ficou com a mesma unidade.
    await gerado({ inicioEm: '2026-11-17', vencimentoEm: '2026-11-30', itens: [itemNotebook([a!.id])] });
    const r = await amb.enviar('POST', `/api/contratos/${c.id}/renovar`, { vencimentoEm: '2026-11-25' });
    expect(r.status).toBe(409);
    expect((await amb.get(`/api/contratos/${c.id}`)).corpo.vencimentoEm).toBe('2026-11-16');
    // Se o outro contrato usa uma unidade diferente, a renovação passa.
    const d = await ativo({ inicioEm: '2026-12-10', vencimentoEm: '2026-12-20', itens: [itemNotebook([b!.id])] });
    await gerado({ inicioEm: '2026-12-21', vencimentoEm: '2026-12-30', itens: [itemNotebook([unidadesNotebook[2]!.id])] });
    expect((await amb.enviar('POST', `/api/contratos/${d.id}/renovar`, { vencimentoEm: '2026-12-25' })).status).toBe(200);
  });
});

describe('listar', () => {
  it('filtra por situação, vencidos e busca (número, cliente e documento)', async () => {
    const outroCliente = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '111.444.777-35', nome: 'João Pereira' })).corpo.id;
    const a = await ativo();
    await criar({ clienteId: outroCliente });
    await gerado({ inicioEm: '2026-12-01', vencimentoEm: '2026-12-10' });

    const lista = async (q = '') => (await amb.get(`/api/contratos${q}`)).corpo;
    expect((await lista()).total).toBe(3);
    expect((await lista('?status=ativo')).itens.map((c: { id: number }) => c.id)).toEqual([a.id]);
    expect((await lista('?status=rascunho')).total).toBe(1);
    expect((await lista('?vencidos=true')).total).toBe(0);
    expect((await lista('?busca=joao')).itens[0].clienteNome).toBe('João Pereira');
    expect((await lista('?busca=529.982')).total).toBe(2);
    expect((await lista('?busca=CTR-2026-0002')).total).toBe(1);
    expect((await lista(`?clienteId=${outroCliente}`)).total).toBe(1);

    amb.definirHoje('2026-12-05');
    expect((await lista('?vencidos=true')).itens.map((c: { id: number }) => c.id)).toEqual([a.id]);
  });

  it('pagina e ordena por vencimento', async () => {
    await criar({ vencimentoEm: '2026-11-20' });
    await criar({ vencimentoEm: '2026-11-10' });
    const r = (await amb.get('/api/contratos?ordem=vencimento&direcao=asc&porPagina=1')).corpo;
    expect(r).toMatchObject({ total: 2, porPagina: 1 });
    expect(r.itens[0].vencimentoEm).toBe('2026-11-10');
  });
});

describe('vínculos e pasta do cliente', () => {
  it('cliente, produto, unidade e modelo usados em contrato não são excluídos', async () => {
    const [a] = unidadesNotebook;
    await criar({ itens: [itemNotebook([a!.id])] });
    expect((await amb.enviar('DELETE', `/api/clientes/${clienteId}`)).status).toBe(409);
    expect((await amb.enviar('DELETE', `/api/produtos/${notebook}`)).status).toBe(409);
    expect((await amb.enviar('DELETE', `/api/unidades/${a!.id}`)).status).toBe(409);
    // Produto, cliente e unidade livres continuam podendo ser excluídos.
    expect((await amb.enviar('DELETE', `/api/unidades/${unidadesNotebook[3]!.id}`)).status).toBe(204);
  });

  it('modelo usado por contrato não é excluído', async () => {
    const copia = (await amb.enviar('POST', `/api/modelos-contrato/${modeloId}/duplicar`)).corpo;
    const c = await criar();
    await amb.enviar('PUT', `/api/contratos/${c.id}/condicoes`, { ...condicoes(), modeloId: copia.id });
    const r = await amb.enviar('DELETE', `/api/modelos-contrato/${copia.id}`);
    expect(r.status).toBe(409);
    expect((await amb.get(`/api/modelos-contrato/${copia.id}`)).corpo.emUso).toBe(true);
  });

  it('a pasta do cliente mostra os eventos do contrato, com link para os PDFs', async () => {
    const c = await gerado();
    await anexar(c.id);
    await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, {});
    const h = (await amb.get(`/api/clientes/${clienteId}/historico`)).corpo;
    const titulos = h.itens.map((i: { titulo: string }) => i.titulo);
    expect(titulos).toEqual(
      expect.arrayContaining([
        'Contrato CTR-2026-0001 gerado',
        'PDF assinado do contrato CTR-2026-0001 anexado',
        'Contrato CTR-2026-0001 ativado',
        'Contrato CTR-2026-0001 encerrado',
      ]),
    );
    expect(h.total).toBe(4);
    const linhaGerado = h.itens.find((i: { titulo: string }) => i.titulo.endsWith('gerado'));
    expect(linhaGerado.arquivoUrl).toMatch(/^\/api\/documentos\/\d+\/arquivo$/);
    expect(h.itens.find((i: { tipo: string }) => i.tipo === 'anexo').descricao).toBe('Contrato assinado ç.pdf');
  });

  it('a pasta mistura orçamentos e contratos do mais recente ao mais antigo, e pagina', async () => {
    const o = (
      await amb.enviar('POST', '/api/orcamentos', {
        clienteId,
        validadeAte: '2026-10-20',
        inicioPrevisto: '2026-11-01',
        fimPrevisto: '2026-11-16',
        itens: [{ produtoId: andaime, quantidade: 1, periodos: [diaria(15)] }],
      })
    ).corpo;
    await amb.enviar('POST', `/api/orcamentos/${o.id}/gerar-pdf`);
    amb.definirHoje('2026-10-07'); // o contrato é gerado um dia depois do orçamento
    await gerado();
    const h = (await amb.get(`/api/clientes/${clienteId}/historico?porPagina=2`)).corpo;
    expect(h.total).toBe(2);
    expect(h.itens.map((i: { tipo: string }) => i.tipo)).toEqual(['contrato', 'orcamento']);
    const p1 = (await amb.get(`/api/clientes/${clienteId}/historico?porPagina=1&pagina=2`)).corpo;
    expect(p1.itens.map((i: { tipo: string }) => i.tipo)).toEqual(['orcamento']);
  });
});

describe('segurança', () => {
  it('exige login em todas as rotas', async () => {
    for (const [metodo, url] of [
      ['GET', '/api/contratos'],
      ['GET', '/api/contratos/1'],
      ['POST', '/api/contratos'],
      ['GET', '/api/contratos/1/pdf'],
      ['PUT', '/api/contratos/1/assinado'],
      ['GET', '/api/documentos/1/arquivo'],
    ] as const) {
      const r = await amb.app.fastify.inject({ method: metodo, url });
      expect(r.statusCode, `${metodo} ${url}`).toBe(401);
    }
  });
});
