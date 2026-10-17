import { LAYOUT_INICIO_PADRAO } from '@locagest/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { cookiesDeUsuarioComum, criarAmbiente, criarContratoParaTeste, prepararBaseDeContratos, type Ambiente, type BaseDeContratos } from '../../testes/ajudas';

let amb: Ambiente;
let base: BaseDeContratos;

/** "Hoje" no servidor é 06/10/2026. */
beforeEach(async () => {
  amb = await criarAmbiente();
  base = await prepararBaseDeContratos(amb);
});

const resumo = async () => (await amb.get('/api/inicio/resumo')).corpo;

async function orcamento(extra: Record<string, unknown> = {}) {
  const r = await amb.enviar('POST', '/api/orcamentos', {
    clienteId: base.clienteId,
    validadeAte: '2026-10-20',
    inicioPrevisto: '2026-11-01',
    fimPrevisto: '2026-11-16',
    itens: [{ produtoId: base.produtoId, quantidade: 2, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
    ...extra,
  });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  return r.corpo as { id: number; numero: string };
}

describe('resumo da tela inicial', () => {
  it('sem movimento, tudo zerado e o estoque inteiro disponível', async () => {
    const r = await resumo();
    expect(r.mes).toMatchObject({ referencia: '2026-10', valorContratadoCentavos: 0, orcamentosAprovados: 0, orcamentosEmAberto: 0, reservasAExpirar: 0 });
    expect(r.estoque).toEqual({ disponivel: 10, locado: 0, reservado: 0, manutencao: 0 });
    expect(r.contratosAtivosPorMes).toHaveLength(12);
    expect(r.contratosAtivosPorMes[0].mes).toBe('2025-11');
    expect(r.contratosAtivosPorMes[11]).toEqual({ mes: '2026-10', total: 0 });
    expect(r.orcamentosRecentes).toEqual([]);
    expect(r.manutencao).toEqual([]);
  });

  it('contrato ativo entra no valor do mês, no gráfico e tira do estoque', async () => {
    await criarContratoParaTeste(amb, base, { inicioEm: '2026-10-01', vencimentoEm: '2026-10-20', quantidade: 3 });
    const r = await resumo();
    expect(r.mes.valorContratadoCentavos).toBeGreaterThan(0);
    expect(r.contratosAtivosPorMes[11].total).toBe(1);
    expect(r.estoque).toMatchObject({ locado: 3, disponivel: 7 });
  });

  it('o gráfico conta o contrato só depois de ativado e deixa de contar depois de encerrado', async () => {
    const c = await criarContratoParaTeste(amb, base, { inicioEm: '2026-10-01', vencimentoEm: '2026-10-20' });
    expect((await resumo()).contratosAtivosPorMes[11].total).toBe(1);
    expect((await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`)).status).toBe(200);
    const r = await resumo();
    expect(r.contratosAtivosPorMes[11].total).toBe(0);
    // Encerrar não apaga o histórico do valor contratado no mês.
    expect(r.mes.valorContratadoCentavos).toBeGreaterThan(0);
  });

  it('orçamentos: aprovado aparece com a reserva, gerado conta como em aberto', async () => {
    const a = await orcamento();
    const b = await orcamento();
    await amb.enviar('POST', `/api/orcamentos/${a.id}/gerar-pdf`);
    await amb.enviar('POST', `/api/orcamentos/${b.id}/gerar-pdf`);
    expect((await amb.enviar('POST', `/api/orcamentos/${a.id}/aprovar`)).status).toBe(200);
    const r = await resumo();
    expect(r.mes).toMatchObject({ orcamentosAprovados: 1, orcamentosEmAberto: 1 });
    expect(r.estoque).toMatchObject({ reservado: 2, disponivel: 8 });
    expect(r.orcamentosRecentes).toHaveLength(2);
    const aprovado = r.orcamentosRecentes.find((o: { id: number }) => o.id === a.id);
    expect(aprovado).toMatchObject({ status: 'aprovado', clienteNome: 'Maria da Silva', diasParaReserva: 7 });
    expect(r.orcamentosRecentes.find((o: { id: number }) => o.id === b.id)).toMatchObject({ status: 'gerado', reservaAteEm: null, diasParaReserva: null });
  });

  it('reserva que expira em até 5 dias entra no alerta; depois do prazo, não', async () => {
    const a = await orcamento();
    await amb.enviar('POST', `/api/orcamentos/${a.id}/gerar-pdf`);
    await amb.enviar('POST', `/api/orcamentos/${a.id}/aprovar`); // reserva até 13/10
    expect((await resumo()).mes.reservasAExpirar).toBe(0);
    amb.definirHoje('2026-10-09');
    expect((await resumo()).mes.reservasAExpirar).toBe(1);
    amb.definirHoje('2026-10-14');
    const r = await resumo();
    expect(r.mes.reservasAExpirar).toBe(0);
    expect(r.estoque.reservado).toBe(0);
  });

  it('manutenção: unidade e produto por quantidade aparecem na lista e no total', async () => {
    const nb = (
      await amb.enviar('POST', '/api/produtos', { nome: 'Notebook', prefixo: 'NOT', controle: 'unidade', precos: { diaria: 5000 } })
    ).corpo.id as number;
    await amb.enviar('POST', `/api/produtos/${nb}/unidades`, { unidades: [{}, {}] });
    const unidades = (await amb.get(`/api/produtos/${nb}/unidades`)).corpo;
    const lista = Array.isArray(unidades) ? unidades : unidades.itens;
    const enviado = await amb.enviar('PUT', `/api/unidades/${lista[0].id}`, { estado: 'manutencao', observacoes: 'Tela quebrada' });
    expect(enviado.status, JSON.stringify(enviado.corpo)).toBe(200);
    await amb.enviar('POST', `/api/produtos/${base.produtoId}/ajustes`, { tipo: 'manutencao', quantidade: 2 });
    const r = await resumo();
    expect(r.estoque).toMatchObject({ manutencao: 3, disponivel: 9 });
    expect(r.manutencao).toEqual([
      { codigo: lista[0].codigo, nome: 'Notebook', detalhe: 'Tela quebrada' },
      { codigo: 'AND', nome: 'Andaime tubular', detalhe: '2 em manutenção' },
    ]);
  });
});

describe('arranjo dos blocos', () => {
  const layoutA = [
    { k: 'resumo', x: 0, y: 0, w: 12, h: 3 },
    { k: 'contratos', x: 0, y: 3, w: 12, h: 6 },
  ];

  it('sem nada gravado vale o padrão de instalação', async () => {
    const r = (await amb.get('/api/inicio/layout')).corpo;
    expect(r).toEqual({ layout: [...LAYOUT_INICIO_PADRAO], personalizado: false, padraoDoAdministrador: false });
  });

  it('cada pessoa guarda o seu arranjo e pode voltar ao padrão', async () => {
    const comum = await cookiesDeUsuarioComum(amb);
    const salvo = await amb.enviar('PUT', '/api/inicio/layout', layoutA);
    expect(salvo.status).toBe(200);
    expect(salvo.corpo).toMatchObject({ layout: layoutA, personalizado: true });
    // O usuário comum não vê o arranjo do administrador.
    const outro = await amb.app.fastify.inject({ method: 'GET', url: '/api/inicio/layout', cookies: comum });
    expect(outro.json()).toMatchObject({ personalizado: false });

    const volta = await amb.enviar('DELETE', '/api/inicio/layout');
    expect(volta.corpo).toMatchObject({ personalizado: false });
    expect(volta.corpo.layout).toEqual([...LAYOUT_INICIO_PADRAO]);
  });

  it('o padrão do administrador vale para quem ainda não personalizou', async () => {
    const comum = await cookiesDeUsuarioComum(amb);
    expect((await amb.enviar('PUT', '/api/inicio/layout-padrao', layoutA)).status).toBe(200);
    const doComum = await amb.app.fastify.inject({ method: 'GET', url: '/api/inicio/layout', cookies: comum });
    expect(doComum.json()).toEqual({ layout: layoutA, personalizado: false, padraoDoAdministrador: true });
    // Quem personalizou continua com o seu.
    const outro = [{ k: 'estoque', x: 0, y: 0, w: 4, h: 4 }];
    await amb.app.fastify.inject({ method: 'PUT', url: '/api/inicio/layout', cookies: comum, payload: outro });
    const depois = await amb.app.fastify.inject({ method: 'GET', url: '/api/inicio/layout', cookies: comum });
    expect(depois.json()).toMatchObject({ layout: outro, personalizado: true });
    // Restaurar o padrão do administrador volta ao de instalação.
    const r = await amb.enviar('DELETE', '/api/inicio/layout-padrao');
    expect(r.corpo).toMatchObject({ padraoDoAdministrador: false });
  });

  it('só o administrador define o padrão', async () => {
    const comum = await cookiesDeUsuarioComum(amb);
    const r = await amb.app.fastify.inject({ method: 'PUT', url: '/api/inicio/layout-padrao', cookies: comum, payload: layoutA });
    expect(r.statusCode).toBe(403);
    const d = await amb.app.fastify.inject({ method: 'DELETE', url: '/api/inicio/layout-padrao', cookies: comum });
    expect(d.statusCode).toBe(403);
  });

  it.each([
    ['bloco desconhecido', [{ k: 'foguete', x: 0, y: 0, w: 4, h: 4 }]],
    ['bloco repetido', [{ k: 'estoque', x: 0, y: 0, w: 4, h: 4 }, { k: 'estoque', x: 4, y: 0, w: 4, h: 4 }]],
    ['menor que o mínimo', [{ k: 'contratos', x: 0, y: 0, w: 2, h: 2 }]],
    ['fora da grade', [{ k: 'estoque', x: 10, y: 0, w: 4, h: 4 }]],
    ['sobreposto', [{ k: 'estoque', x: 0, y: 0, w: 4, h: 4 }, { k: 'grafico', x: 2, y: 2, w: 4, h: 4 }]],
    ['posição quebrada', [{ k: 'estoque', x: 0.5, y: 0, w: 4, h: 4 }]],
  ])('recusa arranjo inválido: %s', async (_nome, corpo) => {
    expect((await amb.enviar('PUT', '/api/inicio/layout', corpo)).status).toBe(400);
  });

  it('arranjo gravado estragado volta ao padrão em vez de quebrar a tela', async () => {
    amb.configurar(`inicio.layout.usuario.1`, 'isto não é json');
    amb.configurar('inicio.layout.padrao', JSON.stringify([{ k: 'estoque', x: 9, y: 0, w: 9, h: 9 }]));
    const r = (await amb.get('/api/inicio/layout')).corpo;
    expect(r).toEqual({ layout: [...LAYOUT_INICIO_PADRAO], personalizado: false, padraoDoAdministrador: false });
  });

  it('exige login', async () => {
    const r = await amb.app.fastify.inject({ method: 'GET', url: '/api/inicio/resumo' });
    expect(r.statusCode).toBe(401);
  });
});
