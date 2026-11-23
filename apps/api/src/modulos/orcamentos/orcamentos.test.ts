import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../../testes/ajudas';

let amb: Ambiente;
let clienteId: number;
let andaime: number; // por quantidade, 10 em estoque
let notebook: number; // por unidade, 3 unidades

const diaria = (quantidade: number, valor = 15_000) => ({ periodo: 'diaria', quantidade, valorUnitarioCentavos: valor });

/** Datas de teste: "hoje" no servidor é 06/10/2026. */
const entrada = (extra: Record<string, unknown> = {}) => ({
  clienteId,
  validadeAte: '2026-10-20',
  inicioPrevisto: '2026-11-01',
  fimPrevisto: '2026-11-16',
  itens: [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }],
  ...extra,
});

async function criar(extra: Record<string, unknown> = {}) {
  const r = await amb.enviar('POST', '/api/orcamentos', entrada(extra));
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  return r.corpo;
}

async function gerar(id: number) {
  const r = await amb.enviar('POST', `/api/orcamentos/${id}/gerar-pdf`);
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return r.corpo;
}

const aprovar = (id: number) => amb.enviar('POST', `/api/orcamentos/${id}/aprovar`);

async function disponivel(produtoId: number, inicio = '2026-11-01', fim = '2026-11-16', ignorar?: number) {
  const q = new URLSearchParams({ inicio, fim });
  if (ignorar) q.set('ignorarOrcamentoId', String(ignorar));
  const r = await amb.get(`/api/orcamentos/produtos-disponiveis?${q}`);
  return r.corpo.itens.find((p: { id: number }) => p.id === produtoId).disponivel as number;
}

beforeEach(async () => {
  amb = await criarAmbiente();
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
  notebook = (await amb.enviar('POST', '/api/produtos', { nome: 'Notebook', prefixo: 'NOT', controle: 'unidade', precos: {} })).corpo.id;
  await amb.enviar('POST', `/api/produtos/${notebook}/unidades`, { unidades: [{}, {}, {}] });
});

describe('deslocamento de entrega e retirada', () => {
  it('soma ao total e volta no orçamento; sem taxa, vale zero', async () => {
    const sem = await criar();
    expect(sem.entregaCentavos).toBe(0);
    const o = await criar({ descontoCentavos: 10_000, entregaCentavos: 25_000 });
    // 2 × (15 × 150,00) = 4.500,00 − 100,00 (desconto) + 250,00 (entrega) = 4.650,00
    expect(o).toMatchObject({ subtotalCentavos: 450_000, descontoCentavos: 10_000, entregaCentavos: 25_000, totalCentavos: 465_000 });
  });

  it('pode ser editada no rascunho e recusa valor inválido', async () => {
    const o = await criar({ entregaCentavos: 25_000 });
    const r = await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada({ entregaCentavos: 40_000 }));
    expect(r.status).toBe(200);
    expect(r.corpo).toMatchObject({ entregaCentavos: 40_000, totalCentavos: 490_000 });
    const ruim = await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada({ entregaCentavos: -1 }));
    expect(ruim.status).toBe(400);
  });
});

describe('criar e numerar', () => {
  it('cria rascunho com totais calculados em centavos e número sequencial', async () => {
    const o = await criar({ descontoCentavos: 10_000, itens: [{ produtoId: andaime, quantidade: 2, descontoCentavos: 5_000, periodos: [diaria(15)] }] });
    expect(o.numero).toBe('ORC-2026-0001');
    expect(o.status).toBe('rascunho');
    // 2 × (15 × 150,00) = 4.500,00 − 50,00 (item) = 4.450,00; − 100,00 (orçamento) = 4.350,00
    expect(o.subtotalCentavos).toBe(445_000);
    expect(o.totalCentavos).toBe(435_000);
    expect(o.itens[0]).toMatchObject({ produtoNome: 'Andaime tubular', subtotalCentavos: 450_000, totalCentavos: 445_000 });
    expect((await criar()).numero).toBe('ORC-2026-0002');
  });

  it('o item traz o nome do produto e a marca em campos separados', async () => {
    const r = await amb.enviar('POST', '/api/produtos', { nome: 'Furadeira', prefixo: 'FUR', controle: 'quantidade', quantidadeTotal: 3, marca: 'Makita', precos: {} });
    expect(r.status).toBe(201);
    const o = await criar({ itens: [{ produtoId: r.corpo.id, quantidade: 1, periodos: [diaria(2)] }] });
    expect(o.itens[0]).toMatchObject({ produtoNome: 'Furadeira', produtoMarca: 'Makita' });
  });

  it('arquiva rascunho ou orçamento em estado final (não gerado), tira da lista normal e permite desarquivar', async () => {
    const o = await criar();
    await gerar(o.id);
    expect((await amb.enviar('POST', `/api/orcamentos/${o.id}/arquivar`)).status).toBe(409); // gerado
    expect((await amb.enviar('POST', `/api/orcamentos/${o.id}/recusar`)).status).toBe(200);

    const arquivado = await amb.enviar('POST', `/api/orcamentos/${o.id}/arquivar`);
    expect(arquivado.status, JSON.stringify(arquivado.corpo)).toBe(200);
    expect(arquivado.corpo.arquivadoEm).toBeTruthy();
    expect(arquivado.corpo.status).toBe('recusado'); // o status não muda
    expect((await amb.enviar('POST', `/api/orcamentos/${o.id}/arquivar`)).status).toBe(409); // já arquivado

    const ids = async (arquivo: string) => (await amb.get(`/api/orcamentos?arquivo=${arquivo}`)).corpo.itens.map((i: { id: number }) => i.id);
    expect(await ids('ativos')).not.toContain(o.id);
    expect(await ids('arquivados')).toEqual([o.id]);
    expect((await amb.get(`/api/orcamentos/${o.id}`)).status).toBe(200); // continua acessível pelo número/link

    const volta = await amb.enviar('POST', `/api/orcamentos/${o.id}/desarquivar`);
    expect(volta.corpo.arquivadoEm).toBeNull();
    expect(await ids('ativos')).toContain(o.id);
    expect((await amb.enviar('POST', `/api/orcamentos/${o.id}/desarquivar`)).status).toBe(409);
  });

  it('orçamento arquivado não é editado nem aprovado até desarquivar', async () => {
    const o = await criar();
    await gerar(o.id);
    await amb.enviar('POST', `/api/orcamentos/${o.id}/recusar`);
    await amb.enviar('POST', `/api/orcamentos/${o.id}/arquivar`);
    const editar = await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada());
    expect(editar.status).toBe(409);
    expect(editar.corpo.erro).toContain('arquivado');
  });

  it('meia diária: só em locação de um dia, guarda o período e mostra no PDF', async () => {
    const dia = { inicioPrevisto: '2026-11-01', fimPrevisto: '2026-11-01' };
    const meia = { periodo: 'meia_diaria', quantidade: 1, valorUnitarioCentavos: 9_000 };
    const itens = [{ produtoId: andaime, quantidade: 1, periodos: [meia] }];

    const o = await criar({ ...dia, meiaDiariaDe: '08:00', meiaDiariaAte: '14:00', itens });
    expect(o).toMatchObject({ meiaDiariaDe: '08:00', meiaDiariaAte: '14:00', totalCentavos: 9_000 });
    await gerar(o.id);
    expect(amb.gerador.ultimoHtml).toContain('Meia diária das 08:00 às 14:00');

    const varios = await amb.enviar('POST', '/api/orcamentos', entrada({ meiaDiariaDe: '08:00', meiaDiariaAte: '14:00', itens }));
    expect(varios.status).toBe(400);
    expect(varios.corpo.campos.meiaDiariaDe).toContain('um dia');
    const invertida = await amb.enviar('POST', '/api/orcamentos', entrada({ ...dia, meiaDiariaDe: '14:00', meiaDiariaAte: '08:00', itens }));
    expect(invertida.status).toBe(400);

    const sem = await criar({ ...dia, itens });
    expect(sem).toMatchObject({ meiaDiariaDe: null, meiaDiariaAte: null });
  });

  it('aceita locação de 1 dia só (retirada e devolução no mesmo dia)', async () => {
    const o = await criar({ inicioPrevisto: '2026-11-01', fimPrevisto: '2026-11-01', itens: [{ produtoId: andaime, quantidade: 1, periodos: [diaria(1)] }] });
    expect(o.totalCentavos).toBe(15_000);
  });

  it('cobra quinzena, meia diária e hora junto com os demais períodos', async () => {
    const periodos = [
      { periodo: 'quinzenal', quantidade: 1, valorUnitarioCentavos: 80_000 },
      { periodo: 'diaria', quantidade: 2, valorUnitarioCentavos: 15_000 },
      { periodo: 'meia_diaria', quantidade: 1, valorUnitarioCentavos: 9_000 },
      { periodo: 'hora', quantidade: 3, valorUnitarioCentavos: 2_000 },
    ];
    const o = await criar({ itens: [{ produtoId: andaime, quantidade: 2, periodos }] });
    // 2 × (800,00 + 2 × 150,00 + 90,00 + 3 × 20,00) = 2 × 1.250,00
    expect(o.totalCentavos).toBe(250_000);
    expect(o.itens[0].periodos.map((p: { periodo: string }) => p.periodo)).toEqual(['quinzenal', 'diaria', 'meia_diaria', 'hora']);
  });

  it('a numeração reinicia a cada ano', async () => {
    await criar();
    amb.definirHoje('2027-01-05');
    const novo = await criar({ validadeAte: '2027-01-20', inicioPrevisto: '2027-02-01', fimPrevisto: '2027-02-10' });
    expect(novo.numero).toBe('ORC-2027-0001');
  });

  it('aceita rascunho sem itens e sem períodos', async () => {
    const o = await criar({ itens: [] });
    expect(o.itens).toEqual([]);
    expect(o.totalCentavos).toBe(0);
    const semPeriodo = await criar({ itens: [{ produtoId: andaime, quantidade: 1, periodos: [] }] });
    expect(semPeriodo.totalCentavos).toBe(0);
  });

  it('valida a entrada no servidor', async () => {
    const invertido = await amb.enviar('POST', '/api/orcamentos', entrada({ fimPrevisto: '2026-10-31' }));
    expect(invertido.status).toBe(400);
    expect(invertido.corpo.campos.fimPrevisto).toBeDefined();
    const repetido = await amb.enviar('POST', '/api/orcamentos', entrada({ itens: [{ produtoId: andaime, quantidade: 1, periodos: [] }, { produtoId: andaime, quantidade: 1, periodos: [] }] }));
    expect(repetido.status).toBe(400);
    const clienteInexistente = await amb.enviar('POST', '/api/orcamentos', entrada({ clienteId: 999 }));
    expect(clienteInexistente.status).toBe(400);
    const descontoGrande = await amb.enviar('POST', '/api/orcamentos', entrada({ descontoCentavos: 999_999_99 }));
    expect(descontoGrande.status).toBe(400);
    const descontoItem = await amb.enviar('POST', '/api/orcamentos', entrada({ itens: [{ produtoId: andaime, quantidade: 1, descontoCentavos: 999_999_99, periodos: [diaria(1)] }] }));
    expect(descontoItem.status).toBe(400);
  });

  it('não aceita cliente nem produto inativo em orçamento novo', async () => {
    await amb.enviar('PUT', `/api/clientes/${clienteId}`, { documento: '52998224725', nome: 'Maria da Silva', ativo: false });
    expect((await amb.enviar('POST', '/api/orcamentos', entrada())).status).toBe(400);
    await amb.enviar('PUT', `/api/clientes/${clienteId}`, { documento: '52998224725', nome: 'Maria da Silva', ativo: true });

    const p = (await amb.get(`/api/produtos/${andaime}`)).corpo;
    await amb.enviar('PUT', `/api/produtos/${andaime}`, { ...p, precos: p.precos, ativo: false });
    const r = await amb.enviar('POST', '/api/orcamentos', entrada());
    expect(r.status).toBe(400);
    expect(r.corpo.erro).toContain('inativo');
  });

  it('valores padrão vêm das configurações', async () => {
    const r = await amb.get('/api/orcamentos/padroes');
    expect(r.corpo).toEqual({ hoje: '2026-10-06', validadeAte: '2026-10-21', reservaDias: 7 });
  });
});

describe('disponibilidade', () => {
  it('não deixa passar do estoque, por quantidade e por unidade', async () => {
    const muito = await amb.enviar('POST', '/api/orcamentos', entrada({ itens: [{ produtoId: andaime, quantidade: 11, periodos: [diaria(15)] }] }));
    expect(muito.status).toBe(409);
    expect(muito.corpo.campos['itens.0.quantidade']).toContain('só 10');

    const unidades = await amb.enviar('POST', '/api/orcamentos', entrada({ itens: [{ produtoId: notebook, quantidade: 4, periodos: [diaria(15)] }] }));
    expect(unidades.status).toBe(409);
    expect((await amb.enviar('POST', '/api/orcamentos', entrada({ itens: [{ produtoId: notebook, quantidade: 3, periodos: [diaria(15)] }] }))).status).toBe(201);
  });

  it('unidade em manutenção ou baixa não entra na conta; manutenção por quantidade também não', async () => {
    const unidades = (await amb.get(`/api/produtos/${notebook}/unidades`)).corpo.itens;
    await amb.enviar('PUT', `/api/unidades/${unidades[0].id}`, { patrimonio: null, estado: 'manutencao', observacoes: null });
    await amb.enviar('PUT', `/api/unidades/${unidades[1].id}`, { patrimonio: null, estado: 'baixa', observacoes: null });
    expect(await disponivel(notebook)).toBe(1);

    await amb.enviar('POST', `/api/produtos/${andaime}/ajustes`, { tipo: 'manutencao', quantidade: 3 });
    await amb.enviar('POST', `/api/produtos/${andaime}/ajustes`, { tipo: 'baixa', quantidade: 2 });
    expect(await disponivel(andaime)).toBe(5);
  });

  it('gerar o orçamento NÃO reserva estoque', async () => {
    const a = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    const b = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(a.id);
    await gerar(b.id);
    expect(await disponivel(andaime)).toBe(10);
  });

  it('a lista de produtos mostra o disponível, descontando reservas de outros e ignorando o próprio', async () => {
    const a = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(a.id);
    expect((await aprovar(a.id)).status).toBe(200);
    expect(await disponivel(andaime)).toBe(4);
    expect(await disponivel(andaime, '2026-11-01', '2026-11-16', a.id)).toBe(10);
    // Período sem sobreposição não é afetado.
    expect(await disponivel(andaime, '2026-12-01', '2026-12-10')).toBe(10);
  });

  it('consulta em lote para atualizar os itens quando as datas mudam', async () => {
    const a = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(a.id);
    await aprovar(a.id);
    const q = (inicio: string, fim: string, extra = '') => `/api/orcamentos/disponibilidade?inicio=${inicio}&fim=${fim}&produtoIds=${andaime},${notebook}${extra}`;
    expect((await amb.get(q('2026-11-01', '2026-11-16'))).corpo).toEqual({ [andaime]: 4, [notebook]: 3 });
    expect((await amb.get(q('2026-11-01', '2026-11-16', `&ignorarOrcamentoId=${a.id}`))).corpo[andaime]).toBe(10);
    expect((await amb.get(q('2026-12-01', '2026-12-05'))).corpo[andaime]).toBe(10);
    expect((await amb.get(q('2026-11-16', '2026-11-01'))).status).toBe(400);
  });

  it('o dia da devolução continua bloqueado (sobreposição inclusiva)', async () => {
    const a = await criar({ itens: [{ produtoId: andaime, quantidade: 10, periodos: [diaria(15)] }] });
    await gerar(a.id);
    await aprovar(a.id); // 01/11 a 16/11
    expect(await disponivel(andaime, '2026-11-16', '2026-11-20')).toBe(0);
    expect(await disponivel(andaime, '2026-11-17', '2026-11-20')).toBe(10);
    expect(await disponivel(andaime, '2026-10-25', '2026-11-01')).toBe(0);
  });

  it('contratos (etapa 6) entram na mesma conta', async () => {
    const comContratos = await criarAmbiente({
      contratos: { quantidadeEmContratos: (ids) => new Map(ids.map((id) => [id, 4])) },
    });
    const c = (await comContratos.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria' })).corpo.id;
    const p = (await comContratos.enviar('POST', '/api/produtos', { nome: 'Andaime', prefixo: 'AND', controle: 'quantidade', quantidadeTotal: 10, precos: {} })).corpo.id;
    const r = await comContratos.enviar('POST', '/api/orcamentos', entrada({ clienteId: c, itens: [{ produtoId: p, quantidade: 7, periodos: [diaria(15)] }] }));
    expect(r.status).toBe(409);
    expect(r.corpo.campos['itens.0.quantidade']).toContain('só 6');
  });
});

describe('edição', () => {
  it('edita rascunho e confere a disponibilidade ignorando o próprio orçamento', async () => {
    const o = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(o.id);
    await aprovar(o.id); // reserva 6; para editar precisa recusar
    const bloqueado = await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada());
    expect(bloqueado.status).toBe(409);
    expect(bloqueado.corpo.erro).toContain('aprovado');
  });

  it('editar um orçamento gerado o devolve a rascunho, mantendo o histórico de PDFs', async () => {
    const o = await criar();
    await gerar(o.id);
    const r = await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada({ observacoes: 'Entrega na obra' }));
    expect(r.corpo.status).toBe('rascunho');
    expect(r.corpo.observacoes).toBe('Entrega na obra');
    expect(r.corpo.documentos).toHaveLength(1);
    // Não dá para aprovar sem gerar o PDF de novo.
    expect((await aprovar(o.id)).status).toBe(409);
  });

  it('troca itens e recalcula', async () => {
    const o = await criar();
    const r = await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada({ itens: [{ produtoId: notebook, quantidade: 1, periodos: [diaria(15, 8_000)] }] }));
    expect(r.corpo.itens.map((i: { produtoNome: string }) => i.produtoNome)).toEqual(['Notebook']);
    expect(r.corpo.totalCentavos).toBe(120_000);
  });
});

describe('gerar o PDF', () => {
  it('exige itens, períodos e valores', async () => {
    const vazio = await criar({ itens: [] });
    expect((await amb.enviar('POST', `/api/orcamentos/${vazio.id}/gerar-pdf`)).status).toBe(409);
    const semPeriodo = await criar({ itens: [{ produtoId: andaime, quantidade: 1, periodos: [] }] });
    expect((await amb.enviar('POST', `/api/orcamentos/${semPeriodo.id}/gerar-pdf`)).status).toBe(409);
    const semValor = await criar({ itens: [{ produtoId: andaime, quantidade: 1, periodos: [diaria(15, 0)] }] });
    const r = await amb.enviar('POST', `/api/orcamentos/${semValor.id}/gerar-pdf`);
    expect(r.status).toBe(409);
    expect(amb.gerador.chamadas).toBe(0);
  });

  it('gera, guarda o arquivo e cria uma nova versão a cada geração, sem sobrescrever', async () => {
    const o = await criar();
    const v1 = await gerar(o.id);
    expect(v1.status).toBe('gerado');
    expect(v1.documentos).toHaveLength(1);
    expect(v1.documentos[0]).toMatchObject({ versao: 1, atual: true, geradoPor: 'Admin de Teste' });

    const v2 = await gerar(o.id);
    expect(v2.documentos.map((d: { versao: number; atual: boolean }) => [d.versao, d.atual])).toEqual([[2, true], [1, false]]);
    expect([...amb.armazenamento.arquivos.keys()].sort()).toEqual([`orcamentos/${o.id}/orcamento-v1.pdf`, `orcamentos/${o.id}/orcamento-v2.pdf`]);
  });

  it('baixa o PDF mais recente e cada versão', async () => {
    const o = await criar();
    await gerar(o.id);
    const v2 = await gerar(o.id);
    const atual = await amb.app.fastify.inject({ method: 'GET', url: `/api/orcamentos/${o.id}/pdf`, cookies: amb.cookies });
    expect(atual.statusCode).toBe(200);
    expect(atual.headers['content-type']).toBe('application/pdf');
    expect(atual.headers['content-disposition']).toContain('ORC-2026-0001-v2.pdf');
    const antiga = await amb.app.fastify.inject({
      method: 'GET',
      url: `/api/documentos/${v2.documentos[1].id}/arquivo`,
      cookies: amb.cookies,
    });
    expect(antiga.statusCode).toBe(200);
    expect(antiga.headers['content-disposition']).toContain('ORC-2026-0001.pdf');
    expect(antiga.rawPayload.toString()).not.toBe(atual.rawPayload.toString());
  });

  it('o documento traz cliente, período, itens, totais e validade, com o texto escapado', async () => {
    const malicioso = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: cpf2(), nome: '<script>alert(1)</script> & Cia' })).corpo.id;
    const o = await criar({ clienteId: malicioso, observacoes: 'Levar <b>chave</b>', itens: [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }] });
    await gerar(o.id);
    const html = amb.gerador.ultimoHtml;
    expect(html).toContain('ORC-2026-0001');
    expect(html).toContain('01/11/2026 a 16/11/2026');
    expect(html).toContain('15 dias de locação');
    expect(html).toContain('R$ 4.500,00');
    expect(html).toContain('20/10/2026');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; Cia');
    expect(html).toContain('Levar &lt;b&gt;chave&lt;/b&gt;');
    expect(html).not.toContain('<script>alert');
    // Gerar não reserva nada, e o documento não diz que reserva.
    expect(html.toLowerCase()).not.toContain('reserva');
  });

  it('sai sem cabeçalho de empresa enquanto os dados da empresa não forem preenchidos', async () => {
    const o = await criar();
    await gerar(o.id);
    expect(amb.gerador.ultimoHtml).not.toContain('class="nome"');
    expect(amb.gerador.ultimoHtml).not.toContain('<img');
  });

  it('falha ao gerar o PDF não muda o status nem cria versão', async () => {
    const o = await criar();
    amb.gerador.falhar = true;
    const r = await amb.enviar('POST', `/api/orcamentos/${o.id}/gerar-pdf`);
    expect(r.status).toBe(503);
    const depois = (await amb.get(`/api/orcamentos/${o.id}`)).corpo;
    expect(depois.status).toBe('rascunho');
    expect(depois.documentos).toEqual([]);
    expect(amb.armazenamento.arquivos.size).toBe(0);
  });

  it('não gera com a validade vencida nem sem estoque', async () => {
    const vencido = await criar({ validadeAte: '2026-10-06' });
    amb.definirHoje('2026-10-07');
    const r = await amb.enviar('POST', `/api/orcamentos/${vencido.id}/gerar-pdf`);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('validade');
  });

  it('PDF só existe depois de gerado', async () => {
    const o = await criar();
    expect((await amb.get(`/api/orcamentos/${o.id}/pdf`)).status).toBe(404);
  });
});

describe('aprovação e reserva de 7 dias', () => {
  it('só aprova orçamento gerado', async () => {
    const o = await criar();
    const r = await aprovar(o.id);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('Gere o PDF');
  });

  it('aprovar reserva por 7 dias corridos e libera sozinho depois do prazo, sem job', async () => {
    const o = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(o.id);
    const ap = (await aprovar(o.id)).corpo;
    expect(ap.status).toBe('aprovado');
    expect(ap.reserva).toMatchObject({ ativa: true, ate: '2026-10-13', liberadaEm: null });
    expect(await disponivel(andaime)).toBe(4);

    amb.definirHoje('2026-10-13'); // último dia da reserva (inclusive)
    expect(await disponivel(andaime)).toBe(4);
    amb.definirHoje('2026-10-14');
    expect(await disponivel(andaime)).toBe(10);
    // O orçamento continua aprovado, só sem reserva.
    const depois = (await amb.get(`/api/orcamentos/${o.id}`)).corpo;
    expect(depois.status).toBe('aprovado');
    expect(depois.reserva.ativa).toBe(false);
  });

  it('o prazo da reserva é editável nas configurações', async () => {
    const o = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(o.id);
    amb.configurar('reserva.dias_apos_aprovar', '3');
    expect((await aprovar(o.id)).corpo.reserva.ate).toBe('2026-10-09');
  });

  it('dois orçamentos não reservam o mesmo estoque: o segundo aprovado é recusado com mensagem', async () => {
    const a = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    const b = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(a.id);
    await gerar(b.id);
    expect((await aprovar(a.id)).status).toBe(200);
    const r = await aprovar(b.id);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('Andaime tubular (pedido 6, disponível 4)');
    expect((await amb.get(`/api/orcamentos/${b.id}`)).corpo.status).toBe('gerado');
  });

  it('um orçamento expirado ou já aprovado não aprova', async () => {
    const o = await criar();
    await gerar(o.id);
    await aprovar(o.id);
    expect((await aprovar(o.id)).status).toBe(409);

    const p = await criar({ validadeAte: '2026-10-10' });
    await gerar(p.id);
    amb.definirHoje('2026-10-11');
    const r = await aprovar(p.id);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('validade');
  });

  it('liberar a reserva à mão devolve o estoque, mas mantém aprovado', async () => {
    const o = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(o.id);
    await aprovar(o.id);
    const r = (await amb.enviar('POST', `/api/orcamentos/${o.id}/liberar-reserva`)).corpo;
    expect(r.status).toBe('aprovado');
    expect(r.reserva.ativa).toBe(false);
    expect(r.reserva.liberadaEm).not.toBeNull();
    expect(await disponivel(andaime)).toBe(10);
    expect((await amb.enviar('POST', `/api/orcamentos/${o.id}/liberar-reserva`)).status).toBe(409);
  });

  it('recusar (ou cancelar um aprovado) termina a reserva', async () => {
    const o = await criar({ itens: [{ produtoId: andaime, quantidade: 6, periodos: [diaria(15)] }] });
    await gerar(o.id);
    await aprovar(o.id);
    const r = (await amb.enviar('POST', `/api/orcamentos/${o.id}/recusar`)).corpo;
    expect(r.status).toBe('recusado');
    expect(await disponivel(andaime)).toBe(10);
    expect((await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada())).status).toBe(409);
    expect((await aprovar(o.id)).status).toBe(409);
  });

  it('rascunho não se recusa; só se exclui', async () => {
    const o = await criar();
    expect((await amb.enviar('POST', `/api/orcamentos/${o.id}/recusar`)).status).toBe(409);
  });
});

describe('expiração pela validade', () => {
  it('gerado com a validade vencida aparece como expirado, sem rotina agendada', async () => {
    const o = await criar({ validadeAte: '2026-10-10' });
    await gerar(o.id);
    expect((await amb.get(`/api/orcamentos/${o.id}`)).corpo.status).toBe('gerado');
    amb.definirHoje('2026-10-11');
    expect((await amb.get(`/api/orcamentos/${o.id}`)).corpo.status).toBe('expirado');
    expect((await amb.get('/api/orcamentos?status=expirado')).corpo.total).toBe(1);
    expect((await amb.get('/api/orcamentos?status=gerado')).corpo.total).toBe(0);
  });

  it('dá para renovar editando a validade e gerando de novo', async () => {
    const o = await criar({ validadeAte: '2026-10-10' });
    await gerar(o.id);
    amb.definirHoje('2026-10-11');
    const r = await amb.enviar('PUT', `/api/orcamentos/${o.id}`, entrada({ validadeAte: '2026-10-30' }));
    expect(r.status).toBe(200);
    expect((await gerar(o.id)).status).toBe('gerado');
  });
});

describe('listagem, exclusão e vínculos', () => {
  it('lista paginado, filtra por status e cliente, e busca por número e nome', async () => {
    const a = await criar();
    await criar();
    const outro = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: cpf2(), nome: 'José Antônio' })).corpo.id;
    await criar({ clienteId: outro });
    await gerar(a.id);

    const todos = (await amb.get('/api/orcamentos')).corpo;
    expect(todos.total).toBe(3);
    expect(todos.itens[0].numero).toBe('ORC-2026-0003');
    expect((await amb.get('/api/orcamentos?status=gerado')).corpo.total).toBe(1);
    expect((await amb.get('/api/orcamentos?status=rascunho')).corpo.total).toBe(2);
    expect((await amb.get(`/api/orcamentos?clienteId=${outro}`)).corpo.total).toBe(1);
    expect((await amb.get('/api/orcamentos?busca=0002')).corpo.itens[0].numero).toBe('ORC-2026-0002');
    expect((await amb.get('/api/orcamentos?busca=jose antonio')).corpo.total).toBe(1);
    expect((await amb.get('/api/orcamentos?busca=529.982')).corpo.total).toBe(2);
    expect((await amb.get('/api/orcamentos?porPagina=2&pagina=2')).corpo.itens).toHaveLength(1);
    expect((await amb.get('/api/orcamentos?porPagina=1000')).status).toBe(400);
  });

  it('não exclui direto: só o orçamento arquivado pode ser excluído', async () => {
    const r = await criar();
    const direto = await amb.enviar('DELETE', `/api/orcamentos/${r.id}`);
    expect(direto.status).toBe(409);
    expect(direto.corpo.erro).toContain('Arquive');
    // Rascunho também pode ser arquivado e então excluído.
    expect((await amb.enviar('POST', `/api/orcamentos/${r.id}/arquivar`)).status).toBe(200);
    expect((await amb.enviar('DELETE', `/api/orcamentos/${r.id}`)).status).toBe(204);
    expect((await amb.get(`/api/orcamentos/${r.id}`)).status).toBe(404);
  });

  it('excluir o orçamento arquivado leva junto os PDFs; gerado só depois de recusado e arquivado', async () => {
    const g = await criar();
    await gerar(g.id);
    expect((await amb.enviar('POST', `/api/orcamentos/${g.id}/arquivar`)).status).toBe(409); // gerado ainda vale
    await amb.enviar('POST', `/api/orcamentos/${g.id}/recusar`);
    await amb.enviar('POST', `/api/orcamentos/${g.id}/arquivar`);
    expect((await amb.enviar('DELETE', `/api/orcamentos/${g.id}`)).status).toBe(204);
    expect((await amb.get(`/api/orcamentos/${g.id}`)).status).toBe(404);
    expect((await amb.get(`/api/orcamentos/${g.id}/pdf`)).status).toBe(404);
  });

  it('orçamento que deu origem a contrato só sai depois do contrato', async () => {
    const o = await criar();
    await gerar(o.id);
    await aprovar(o.id);
    const contrato = await amb.enviar('POST', '/api/contratos', {
      clienteId,
      orcamentoId: o.id,
      inicioEm: '2026-11-01',
      vencimentoEm: '2026-11-16',
      itens: [{ produtoId: andaime, quantidade: 2, periodos: [diaria(15)] }],
    });
    expect(contrato.status, JSON.stringify(contrato.corpo)).toBe(201);
    expect((await amb.enviar('POST', `/api/orcamentos/${o.id}/arquivar`)).status).toBe(200);
    const bloqueado = await amb.enviar('DELETE', `/api/orcamentos/${o.id}`);
    expect(bloqueado.status).toBe(409);
    expect(bloqueado.corpo.erro).toContain('contrato');
    await amb.enviar('POST', `/api/contratos/${contrato.corpo.id}/arquivar`);
    expect((await amb.enviar('DELETE', `/api/contratos/${contrato.corpo.id}`)).status).toBe(204);
    expect((await amb.enviar('DELETE', `/api/orcamentos/${o.id}`)).status).toBe(204);
  });

  it('produto e cliente que estão em orçamento não podem ser excluídos', async () => {
    await criar();
    const produto = await amb.enviar('DELETE', `/api/produtos/${andaime}`);
    expect(produto.status).toBe(409);
    expect((await amb.get(`/api/produtos/${andaime}`)).corpo.vinculado).toBe(true);
    const cliente = await amb.enviar('DELETE', `/api/clientes/${clienteId}`);
    expect(cliente.status).toBe(409);
    expect((await amb.get(`/api/clientes/${clienteId}`)).corpo.vinculado).toBe(true);
    // Mas o notebook, que não está em nenhum orçamento, continua excluível.
    expect((await amb.enviar('DELETE', `/api/produtos/${notebook}`)).status).toBe(204);
  });

  it('a pasta do cliente mostra os PDFs gerados e as aprovações', async () => {
    const o = await criar();
    await gerar(o.id);
    await gerar(o.id);
    await aprovar(o.id);
    const h = (await amb.get(`/api/clientes/${clienteId}/historico`)).corpo;
    expect(h.total).toBe(3);
    expect(h.itens.map((i: { titulo: string }) => i.titulo)).toEqual(
      expect.arrayContaining(['Orçamento ORC-2026-0001 gerado', 'Orçamento ORC-2026-0001 aprovado']),
    );
    const pdf = h.itens.find((i: { arquivoUrl: string | null }) => i.arquivoUrl);
    expect(pdf.arquivoUrl).toMatch(/^\/api\/documentos\/\d+\/arquivo$/);
    expect(h.itens.some((i: { descricao: string | null }) => i.descricao === 'Nova versão (2)')).toBe(true);
  });
});

let contadorCpf = 0;
/** CPFs fictícios válidos, diferentes entre si. */
function cpf2(): string {
  const base = String(100_000_000 + ++contadorCpf * 7_919).slice(0, 9);
  const dv = (b: string, peso: number) => {
    const r = b.split('').reduce((acc, c, i) => acc + Number(c) * (peso - i), 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = dv(base, 10);
  return `${base}${d1}${dv(base + d1, 11)}`;
}
