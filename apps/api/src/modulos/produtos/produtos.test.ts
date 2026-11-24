import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../../testes/ajudas';

let amb: Ambiente;

beforeEach(async () => {
  amb = await criarAmbiente();
});

const precos = { diaria: 15000, semanal: null, mensal: 300000 };

const produtoUnidade = (extra: object = {}) => ({
  nome: 'Notebook',
  prefixo: 'NOT',
  controle: 'unidade',
  patrimoniado: false,
  precos,
  ...extra,
});

const produtoQuantidade = (extra: object = {}) => ({
  nome: 'Andaime tubular',
  prefixo: 'AND',
  controle: 'quantidade',
  quantidadeTotal: 20,
  precos: {},
  ...extra,
});

async function criarProduto(corpo: object) {
  const r = await amb.enviar('POST', '/api/produtos', corpo);
  expect(r.status).toBe(201);
  return r.corpo;
}

describe('produtos', () => {
  it('exige login', async () => {
    const res = await amb.app.fastify.inject({ method: 'GET', url: '/api/produtos' });
    expect(res.statusCode).toBe(401);
  });

  it('cria produto por unidade com preços opcionais', async () => {
    const p = await criarProduto(produtoUnidade());
    expect(p.prefixo).toBe('NOT');
    expect(p.precos).toEqual({ mensal: 300000, quinzenal: null, semanal: null, diaria: 15000, meia_diaria: null, hora: null });
    expect(p.estoque).toEqual({ total: 0, ativas: 0, manutencao: 0, baixa: 0 });
    expect(p.prefixoTravado).toBe(false);
  });

  it('valida a entrada no servidor', async () => {
    const r = await amb.enviar('POST', '/api/produtos', produtoUnidade({ nome: '', prefixo: 'x', precos: { diaria: -5 } }));
    expect(r.status).toBe(400);
    expect(r.corpo.campos).toHaveProperty('nome');
    expect(r.corpo.campos).toHaveProperty('prefixo');
  });

  it('não aceita patrimônio em produto por quantidade', async () => {
    const r = await amb.enviar('POST', '/api/produtos', produtoQuantidade({ patrimoniado: true }));
    expect(r.status).toBe(400);
    expect(r.corpo.campos).toHaveProperty('patrimoniado');
  });

  it('não repete prefixo', async () => {
    await criarProduto(produtoUnidade());
    const r = await amb.enviar('POST', '/api/produtos', produtoUnidade({ nome: 'Notebook gamer' }));
    expect(r.status).toBe(409);
    expect(r.corpo.campos.prefixo).toBeDefined();
  });

  it('sugere prefixo sem repetir os usados', async () => {
    await criarProduto(produtoUnidade());
    const a = await amb.get('/api/produtos/sugerir-prefixo?nome=Betoneira');
    expect(a.corpo.prefixo).toBe('BET');
    const b = await amb.get('/api/produtos/sugerir-prefixo?nome=Notebook');
    expect(b.corpo.prefixo).not.toBe('NOT');
    // Ao editar o próprio produto, o prefixo dele conta como livre.
    const c = await amb.get('/api/produtos/sugerir-prefixo?nome=Notebook&produtoId=1');
    expect(c.corpo.prefixo).toBe('NOT');
  });

  it('o prefixo só muda enquanto não existe unidade', async () => {
    const p = await criarProduto(produtoUnidade());
    const livre = await amb.enviar('PUT', `/api/produtos/${p.id}`, produtoUnidade({ prefixo: 'NTB' }));
    expect(livre.status).toBe(200);
    expect(livre.corpo.prefixo).toBe('NTB');

    await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}] });
    const travado = await amb.enviar('PUT', `/api/produtos/${p.id}`, produtoUnidade({ prefixo: 'NOT' }));
    expect(travado.status).toBe(409);
    // Editar outros campos continua permitido.
    const ok = await amb.enviar('PUT', `/api/produtos/${p.id}`, produtoUnidade({ prefixo: 'NTB', nome: 'Notebook Dell' }));
    expect(ok.status).toBe(200);
    expect(ok.corpo.nome).toBe('Notebook Dell');
  });

  it('o preço pode ser removido ao editar', async () => {
    const p = await criarProduto(produtoUnidade());
    const r = await amb.enviar('PUT', `/api/produtos/${p.id}`, produtoUnidade({ precos: { diaria: 20000 } }));
    expect(r.corpo.precos).toEqual({ mensal: null, quinzenal: null, semanal: null, diaria: 20000, meia_diaria: null, hora: null });
  });
});

describe('unidades', () => {
  it('gera código sequencial (NOT01, NOT02...) e nunca reaproveita número', async () => {
    const p = await criarProduto(produtoUnidade());
    const r = await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}, {}, {}] });
    expect(r.status).toBe(201);
    expect(r.corpo.map((u: { codigo: string }) => u.codigo)).toEqual(['NOT01', 'NOT02', 'NOT03']);

    await amb.enviar('DELETE', `/api/unidades/${r.corpo[2].id}`);
    const mais = await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}] });
    expect(mais.corpo[0].codigo).toBe('NOT04');
  });

  it('produto patrimoniado exige patrimônio em toda unidade', async () => {
    const p = await criarProduto(produtoUnidade({ patrimoniado: true }));
    const sem = await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{ patrimonio: 'P-100' }, {}] });
    expect(sem.status).toBe(400);
    const lista = await amb.get(`/api/produtos/${p.id}/unidades`);
    expect(lista.corpo.total).toBe(0);

    const ok = await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{ patrimonio: 'P-100' }] });
    expect(ok.status).toBe(201);
    expect(ok.corpo[0].patrimonio).toBe('P-100');
  });

  it('patrimônio é único, mesmo entre produtos', async () => {
    const a = await criarProduto(produtoUnidade({ patrimoniado: true }));
    const b = await criarProduto(produtoUnidade({ nome: 'Monitor', prefixo: 'MON', patrimoniado: true }));
    await amb.enviar('POST', `/api/produtos/${a.id}/unidades`, { unidades: [{ patrimonio: 'P-1' }] });
    const dup = await amb.enviar('POST', `/api/produtos/${b.id}/unidades`, { unidades: [{ patrimonio: 'P-1' }] });
    expect(dup.status).toBe(409);
    const repetidoNoLote = await amb.enviar('POST', `/api/produtos/${b.id}/unidades`, {
      unidades: [{ patrimonio: 'P-2' }, { patrimonio: 'P-2' }],
    });
    expect(repetidoNoLote.status).toBe(409);
  });

  it('falha de uma unidade desfaz o lote inteiro', async () => {
    const p = await criarProduto(produtoUnidade({ patrimoniado: true }));
    await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{ patrimonio: 'P-1' }] });
    await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{ patrimonio: 'P-9' }, { patrimonio: 'P-1' }] });
    const lista = await amb.get(`/api/produtos/${p.id}/unidades`);
    expect(lista.corpo.total).toBe(1);
    // O contador também não avançou.
    const prox = await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{ patrimonio: 'P-3' }] });
    expect(prox.corpo[0].codigo).toBe('NOT02');
  });

  it('não deixa marcar como patrimoniado com unidades sem patrimônio', async () => {
    const p = await criarProduto(produtoUnidade());
    await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}, {}] });
    const r = await amb.enviar('PUT', `/api/produtos/${p.id}`, produtoUnidade({ patrimoniado: true }));
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('2 unidades');
  });

  it('muda o estado (manutenção e baixa) e reflete no estoque', async () => {
    const p = await criarProduto(produtoUnidade());
    const un = (await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}, {}, {}] })).corpo;
    await amb.enviar('PUT', `/api/unidades/${un[0].id}`, { patrimonio: null, estado: 'manutencao', observacoes: 'tela quebrada' });
    await amb.enviar('PUT', `/api/unidades/${un[1].id}`, { patrimonio: null, estado: 'baixa', observacoes: null });
    const atual = await amb.get(`/api/produtos/${p.id}`);
    expect(atual.corpo.estoque).toEqual({ total: 3, ativas: 1, manutencao: 1, baixa: 1 });
    // Baixa não apaga: segue na lista.
    expect((await amb.get(`/api/produtos/${p.id}/unidades?estado=baixa`)).corpo.total).toBe(1);
  });

  it('pagina e filtra a lista de unidades', async () => {
    const p = await criarProduto(produtoUnidade());
    await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: Array.from({ length: 25 }, () => ({})) });
    const pag1 = await amb.get(`/api/produtos/${p.id}/unidades?porPagina=10`);
    expect(pag1.corpo.itens).toHaveLength(10);
    expect(pag1.corpo.total).toBe(25);
    const busca = await amb.get(`/api/produtos/${p.id}/unidades?busca=not07`);
    expect(busca.corpo.itens.map((u: { codigo: string }) => u.codigo)).toEqual(['NOT07']);
  });
});

describe('produtos por quantidade', () => {
  it('controla manutenção e baixa por quantidade', async () => {
    const p = await criarProduto(produtoQuantidade());
    expect(p.estoque).toEqual({ total: 20, ativas: 20, manutencao: 0, baixa: 0 });

    let r = await amb.enviar('POST', `/api/produtos/${p.id}/ajustes`, { tipo: 'manutencao', quantidade: 5 });
    expect(r.corpo.estoque).toEqual({ total: 20, ativas: 15, manutencao: 5, baixa: 0 });
    r = await amb.enviar('POST', `/api/produtos/${p.id}/ajustes`, { tipo: 'baixa', quantidade: 2 });
    expect(r.corpo.estoque).toEqual({ total: 20, ativas: 13, manutencao: 5, baixa: 2 });
    r = await amb.enviar('POST', `/api/produtos/${p.id}/ajustes`, { tipo: 'ativo', quantidade: 3 });
    expect(r.corpo.estoque).toEqual({ total: 20, ativas: 16, manutencao: 2, baixa: 2 });

    const hist = await amb.get(`/api/produtos/${p.id}/ajustes`);
    expect(hist.corpo.total).toBe(3);
    expect(hist.corpo.itens[0].tipo).toBe('ativo');
    expect(hist.corpo.itens[0].criadoPor).toBe('Admin de Teste');
  });

  it('não deixa passar do que existe', async () => {
    const p = await criarProduto(produtoQuantidade());
    const muito = await amb.enviar('POST', `/api/produtos/${p.id}/ajustes`, { tipo: 'manutencao', quantidade: 21 });
    expect(muito.status).toBe(409);
    const semManutencao = await amb.enviar('POST', `/api/produtos/${p.id}/ajustes`, { tipo: 'ativo', quantidade: 1 });
    expect(semManutencao.status).toBe(409);
    const zero = await amb.enviar('POST', `/api/produtos/${p.id}/ajustes`, { tipo: 'baixa', quantidade: 0 });
    expect(zero.status).toBe(400);
  });

  it('não reduz o total abaixo do que está em manutenção ou baixado', async () => {
    const p = await criarProduto(produtoQuantidade());
    await amb.enviar('POST', `/api/produtos/${p.id}/ajustes`, { tipo: 'baixa', quantidade: 8 });
    const r = await amb.enviar('PUT', `/api/produtos/${p.id}`, produtoQuantidade({ quantidadeTotal: 5 }));
    expect(r.status).toBe(409);
    const ok = await amb.enviar('PUT', `/api/produtos/${p.id}`, produtoQuantidade({ quantidadeTotal: 30 }));
    expect(ok.corpo.estoque.ativas).toBe(22);
  });

  it('ajuste e unidade são exclusivos de cada tipo de controle', async () => {
    const q = await criarProduto(produtoQuantidade());
    const u = await criarProduto(produtoUnidade());
    expect((await amb.enviar('POST', `/api/produtos/${q.id}/unidades`, { unidades: [{}] })).status).toBe(409);
    expect((await amb.enviar('POST', `/api/produtos/${u.id}/ajustes`, { tipo: 'baixa', quantidade: 1 })).status).toBe(409);
  });
});

describe('listagem', () => {
  let maquinaId: number;
  let notebookId: number;
  beforeEach(async () => {
    const cat = (await amb.enviar('POST', '/api/categorias', { nome: 'Informática' })).corpo;
    const notebook = await criarProduto(produtoUnidade({ categoriaId: cat.id }));
    notebookId = notebook.id;
    await amb.enviar('POST', `/api/produtos/${notebookId}/unidades`, { unidades: [{}, {}] });
    maquinaId = (await criarProduto(produtoQuantidade({ nome: 'Máquina de solda', prefixo: 'MAQ' }))).id;
    await criarProduto(produtoQuantidade({ nome: 'Betoneira', prefixo: 'BET', ativo: false }));
  });

  it('mostra só ativos por padrão e filtra por situação', async () => {
    expect((await amb.get('/api/produtos')).corpo.total).toBe(2);
    expect((await amb.get('/api/produtos?situacao=inativos')).corpo.itens[0].nome).toBe('Betoneira');
    expect((await amb.get('/api/produtos?situacao=todos')).corpo.total).toBe(3);
  });

  it('guarda a marca (opcional), que entra na busca sem acento', async () => {
    const com = await criarProduto(produtoUnidade({ nome: 'Furadeira', prefixo: 'FUR', marca: 'Bosch Profissional' }));
    expect(com.marca).toBe('Bosch Profissional');
    const sem = await criarProduto(produtoUnidade({ nome: 'Serra', prefixo: 'SER' }));
    expect(sem.marca).toBeNull();
    const achados = (await amb.get('/api/produtos?busca=profissional')).corpo.itens.map((p: { prefixo: string }) => p.prefixo);
    expect(achados).toEqual(['FUR']);
    const editado = await amb.enviar('PUT', `/api/produtos/${com.id}`, produtoUnidade({ nome: 'Furadeira', prefixo: 'FUR', marca: '' }));
    expect(editado.corpo.marca).toBeNull();
    expect((await amb.get('/api/produtos?busca=profissional')).corpo.itens).toHaveLength(0);
  });

  it('busca por nome sem acento, por prefixo e por código de unidade', async () => {
    expect((await amb.get('/api/produtos?busca=maquina')).corpo.itens[0].prefixo).toBe('MAQ');
    expect((await amb.get('/api/produtos?busca=NOT')).corpo.itens[0].nome).toBe('Notebook');
    expect((await amb.get('/api/produtos?busca=not02')).corpo.itens[0].nome).toBe('Notebook');
    expect((await amb.get('/api/produtos?busca=zzz')).corpo.total).toBe(0);
  });

  it('trata % e _ da busca como texto, não como curinga', async () => {
    expect((await amb.get('/api/produtos?busca=%25')).corpo.total).toBe(0);
    expect((await amb.get('/api/produtos?busca=_')).corpo.total).toBe(0);
  });

  it('filtra por categoria e controle, ordena e pagina', async () => {
    const porCategoria = await amb.get('/api/produtos?categoriaId=1');
    expect(porCategoria.corpo.itens.map((p: { nome: string }) => p.nome)).toEqual(['Notebook']);
    expect((await amb.get('/api/produtos?controle=quantidade')).corpo.total).toBe(1);

    const desc = await amb.get('/api/produtos?situacao=todos&direcao=desc');
    expect(desc.corpo.itens.map((p: { nome: string }) => p.nome)).toEqual(['Notebook', 'Máquina de solda', 'Betoneira']);
    const pagina2 = await amb.get('/api/produtos?situacao=todos&porPagina=2&pagina=2');
    expect(pagina2.corpo.itens).toHaveLength(1);
    expect(pagina2.corpo.total).toBe(3);
  });

  it('limita o tamanho da página', async () => {
    expect((await amb.get('/api/produtos?porPagina=1000')).status).toBe(400);
  });

  it('valida a faixa de disponibilidade', async () => {
    expect((await amb.get('/api/produtos?disponivelDe=2026-11-01')).status).toBe(400);
    expect((await amb.get('/api/produtos?disponivelAte=2026-11-10')).status).toBe(400);
    expect((await amb.get('/api/produtos?disponivelDe=2026-11-10&disponivelAte=2026-11-01')).status).toBe(400);
    expect((await amb.get('/api/produtos?disponivelDe=2026-02-30&disponivelAte=2026-11-10')).status).toBe(400);
  });

  it('mostra disponibilidade sem reservas e desconta reserva aprovada sobreposta', async () => {
    const semReserva = await amb.get('/api/produtos?disponivelDe=2026-11-01&disponivelAte=2026-11-16');
    expect(semReserva.status).toBe(200);
    const maquina = semReserva.corpo.itens.find((p: { id: number }) => p.id === maquinaId);
    const notebook = semReserva.corpo.itens.find((p: { id: number }) => p.id === notebookId);
    expect(maquina.disponivelNaFaixa).toBe(20);
    expect(notebook.disponivelNaFaixa).toBe(2);

    const cliente = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria da Silva' })).corpo.id;
    const orcamento = await amb.enviar('POST', '/api/orcamentos', {
      clienteId: cliente,
      validadeAte: '2026-10-20',
      inicioPrevisto: '2026-11-10',
      fimPrevisto: '2026-11-20',
      itens: [{ produtoId: maquinaId, quantidade: 7, periodos: [{ periodo: 'diaria', quantidade: 10, valorUnitarioCentavos: 1500 }] }],
    });
    await amb.enviar('POST', `/api/orcamentos/${orcamento.corpo.id}/gerar-pdf`);
    expect((await amb.enviar('POST', `/api/orcamentos/${orcamento.corpo.id}/aprovar`)).status).toBe(200);

    const comReserva = await amb.get('/api/produtos?disponivelDe=2026-11-01&disponivelAte=2026-11-16');
    expect(comReserva.corpo.itens.find((p: { id: number }) => p.id === maquinaId).disponivelNaFaixa).toBe(13);
  });

  it('não conta reserva fora da faixa nem uma reserva expirada', async () => {
    const cliente = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria da Silva' })).corpo.id;
    const fora = await amb.enviar('POST', '/api/orcamentos', {
      clienteId: cliente,
      validadeAte: '2026-10-20',
      inicioPrevisto: '2026-12-01',
      fimPrevisto: '2026-12-10',
      itens: [{ produtoId: maquinaId, quantidade: 8, periodos: [{ periodo: 'diaria', quantidade: 9, valorUnitarioCentavos: 1500 }] }],
    });
    await amb.enviar('POST', `/api/orcamentos/${fora.corpo.id}/gerar-pdf`);
    await amb.enviar('POST', `/api/orcamentos/${fora.corpo.id}/aprovar`);
    amb.definirHoje('2026-12-20');

    const faixa = await amb.get('/api/produtos?disponivelDe=2026-12-01&disponivelAte=2026-12-10');
    expect(faixa.corpo.itens.find((p: { id: number }) => p.id === maquinaId).disponivelNaFaixa).toBe(20);
  });

  it('desconta contrato sobreposto e aplica datas retroativas', async () => {
    const cliente = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria da Silva' })).corpo.id;
    const contrato = await amb.enviar('POST', '/api/contratos', {
      clienteId: cliente,
      inicioEm: '2026-09-01',
      vencimentoEm: '2026-09-10',
      itens: [{ produtoId: maquinaId, quantidade: 5, periodos: [{ periodo: 'diaria', quantidade: 9, valorUnitarioCentavos: 1500 }] }],
    });
    const { garantirModeloPadrao } = await import('../modelos-contrato/modelo-padrao');
    garantirModeloPadrao(amb.app.db);
    const modelo = (await amb.get('/api/modelos-contrato')).corpo.itens[0];
    await amb.enviar('PUT', `/api/contratos/${contrato.corpo.id}/condicoes`, { modeloId: modelo.id, condicoes: {} });
    expect((await amb.enviar('POST', `/api/contratos/${contrato.corpo.id}/gerar-pdf`)).status).toBe(200);

    const faixa = await amb.get('/api/produtos?disponivelDe=2026-09-05&disponivelAte=2026-09-07');
    expect(faixa.status).toBe(200);
    expect(faixa.corpo.itens.find((p: { id: number }) => p.id === maquinaId).disponivelNaFaixa).toBe(15);
  });
});

describe('categorias', () => {
  it('não repete nome (sem diferenciar maiúsculas) e não exclui categoria em uso', async () => {
    const cat = (await amb.enviar('POST', '/api/categorias', { nome: 'Obra' })).corpo;
    expect((await amb.enviar('POST', '/api/categorias', { nome: 'obra' })).status).toBe(409);
    await criarProduto(produtoQuantidade({ categoriaId: cat.id }));
    expect((await amb.enviar('DELETE', `/api/categorias/${cat.id}`)).status).toBe(409);
    const lista = await amb.get('/api/categorias');
    expect(lista.corpo[0]).toMatchObject({ nome: 'Obra', produtos: 1 });
  });

  it('exclui categoria vazia e renomeia', async () => {
    const cat = (await amb.enviar('POST', '/api/categorias', { nome: 'Teste' })).corpo;
    const r = await amb.enviar('PUT', `/api/categorias/${cat.id}`, { nome: 'Teste 2' });
    expect(r.corpo.nome).toBe('Teste 2');
    expect((await amb.enviar('DELETE', `/api/categorias/${cat.id}`)).status).toBe(204);
  });

  it('recusa categoria inexistente no produto', async () => {
    const r = await amb.enviar('POST', '/api/produtos', produtoQuantidade({ categoriaId: 999 }));
    expect(r.status).toBe(400);
  });
});

describe('exclusão', () => {
  it('exclui produto sem vínculo, com unidades e preços', async () => {
    const p = await criarProduto(produtoUnidade());
    await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}] });
    expect((await amb.enviar('DELETE', `/api/produtos/${p.id}`)).status).toBe(204);
    expect((await amb.get(`/api/produtos/${p.id}`)).status).toBe(404);
  });

  it('produto e unidade vinculados não são excluídos, mas continuam editáveis', async () => {
    const vinculado = await criarAmbiente({ vinculos: { produtoVinculado: () => true, unidadeVinculada: () => true } });
    const p = (await vinculado.enviar('POST', '/api/produtos', produtoUnidade())).corpo;
    const un = (await vinculado.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}] })).corpo[0];
    expect(p.vinculado).toBe(true);

    expect((await vinculado.enviar('DELETE', `/api/produtos/${p.id}`)).status).toBe(409);
    expect((await vinculado.enviar('DELETE', `/api/unidades/${un.id}`)).status).toBe(409);

    const editado = await vinculado.enviar('PUT', `/api/produtos/${p.id}`, produtoUnidade({ nome: 'Notebook novo' }));
    expect(editado.status).toBe(200);
    const baixa = await vinculado.enviar('PUT', `/api/unidades/${un.id}`, { patrimonio: null, estado: 'baixa', observacoes: null });
    expect(baixa.corpo.estado).toBe('baixa');
  });
});

describe('exclusão em lote de unidades', () => {
  const total = async (a: Ambiente, produtoId: number) => (await a.get(`/api/produtos/${produtoId}/unidades?porPagina=100`)).corpo.total as number;

  it('exclui as unidades escolhidas e ignora ids de outro produto', async () => {
    const p = await criarProduto(produtoUnidade());
    const outro = await criarProduto(produtoUnidade({ nome: 'Outro', prefixo: 'OUT' }));
    const unidades = (await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}, {}, {}, {}] })).corpo as { id: number }[];
    const alheia = (await amb.enviar('POST', `/api/produtos/${outro.id}/unidades`, { unidades: [{}] })).corpo[0];

    const r = await amb.enviar('POST', `/api/produtos/${p.id}/unidades/excluir`, { ids: [unidades[0]!.id, unidades[1]!.id, alheia.id] });
    expect(r.status).toBe(200);
    expect(r.corpo).toEqual({ excluidas: 2, vinculadas: [] });
    expect(await total(amb, p.id)).toBe(2);
    expect(await total(amb, outro.id)).toBe(1);
  });

  it('exclui todas as do filtro e valida o pedido', async () => {
    const p = await criarProduto(produtoUnidade());
    const un = (await amb.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}, {}, {}] })).corpo as { id: number; observacoes: string | null }[];
    await amb.enviar('PUT', `/api/unidades/${un[0]!.id}`, { patrimonio: null, estado: 'baixa', observacoes: null });

    const r = await amb.enviar('POST', `/api/produtos/${p.id}/unidades/excluir`, { filtro: { estado: 'ativo' } });
    expect(r.corpo).toEqual({ excluidas: 2, vinculadas: [] });
    expect(await total(amb, p.id)).toBe(1);

    expect((await amb.enviar('POST', `/api/produtos/${p.id}/unidades/excluir`, {})).status).toBe(400);
    expect((await amb.enviar('POST', `/api/produtos/${p.id}/unidades/excluir`, { ids: [1], filtro: {} })).status).toBe(400);
    expect((await amb.enviar('POST', '/api/produtos/9999/unidades/excluir', { ids: [1] })).status).toBe(404);
  });

  it('as unidades em contrato ficam e voltam no aviso', async () => {
    const emContrato = new Set<number>();
    const vinculado = await criarAmbiente({ vinculos: { produtoVinculado: () => false, unidadeVinculada: (id: number) => emContrato.has(id) } });
    const p = (await vinculado.enviar('POST', '/api/produtos', produtoUnidade())).corpo;
    const un = (await vinculado.enviar('POST', `/api/produtos/${p.id}/unidades`, { unidades: [{}, {}, {}] })).corpo as { id: number; codigo: string }[];
    emContrato.add(un[1]!.id);

    const r = await vinculado.enviar('POST', `/api/produtos/${p.id}/unidades/excluir`, { ids: un.map((u) => u.id) });
    expect(r.corpo).toEqual({ excluidas: 2, vinculadas: [un[1]!.codigo] });
    expect(await total(vinculado, p.id)).toBe(1);
  });
});

describe('foto', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 2)]);

  it('envia, mostra e troca a foto, apagando o arquivo antigo', async () => {
    const p = await criarProduto(produtoQuantidade());
    expect(p.temFoto).toBe(false);
    expect((await amb.get(`/api/produtos/${p.id}/foto`)).status).toBe(404);

    expect((await amb.enviarImagem(`/api/produtos/${p.id}/foto`, 'image/png', png)).status).toBe(204);
    expect((await amb.get(`/api/produtos/${p.id}`)).corpo.temFoto).toBe(true);
    const res = await amb.app.fastify.inject({ method: 'GET', url: `/api/produtos/${p.id}/foto`, cookies: amb.cookies });
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.rawPayload.equals(png)).toBe(true);
    expect(amb.armazenamento.arquivos.size).toBe(1);

    await new Promise((r) => setTimeout(r, 5));
    await amb.enviarImagem(`/api/produtos/${p.id}/foto`, 'image/jpeg', jpg);
    expect(amb.armazenamento.arquivos.size).toBe(1);

    expect((await amb.enviar('DELETE', `/api/produtos/${p.id}/foto`)).status).toBe(204);
    expect(amb.armazenamento.arquivos.size).toBe(0);
    expect((await amb.get(`/api/produtos/${p.id}`)).corpo.temFoto).toBe(false);
  });

  it('confere o conteúdo, não só o tipo declarado', async () => {
    const p = await criarProduto(produtoQuantidade());
    const falso = await amb.enviarImagem(`/api/produtos/${p.id}/foto`, 'image/png', Buffer.from('<script>alert(1)</script>'));
    expect(falso.status).toBe(415);
    expect(amb.armazenamento.arquivos.size).toBe(0);
  });

  it('recusa arquivo grande demais', async () => {
    const p = await criarProduto(produtoQuantidade());
    const grande = Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024, 3)]);
    const r = await amb.enviarImagem(`/api/produtos/${p.id}/foto`, 'image/png', grande);
    expect(r.status).toBe(413);
  });

  it('excluir o produto apaga a foto', async () => {
    const p = await criarProduto(produtoQuantidade());
    await amb.enviarImagem(`/api/produtos/${p.id}/foto`, 'image/png', png);
    await amb.enviar('DELETE', `/api/produtos/${p.id}`);
    expect(amb.armazenamento.arquivos.size).toBe(0);
  });
});
