import { beforeEach, describe, expect, it, vi } from 'vitest';
import { avisosVencimento } from '../../db/schema';
import { criarAmbiente, criarContratoParaTeste, prepararBaseDeContratos, type Ambiente, type BaseDeContratos } from '../../testes/ajudas';
import { iniciarAgendadorDeAvisos } from './agendador';

let amb: Ambiente;
let base: BaseDeContratos;

/** "Hoje" no servidor é 06/10/2026. */
const em = (vencimentoEm: string, extra: { inicioEm?: string; ativar?: boolean } = {}) =>
  criarContratoParaTeste(amb, base, { inicioEm: extra.inicioEm ?? '2026-09-01', vencimentoEm, ativar: extra.ativar });

const verificar = () => amb.app.avisos.verificarVencimentos();
const avisos = async (limite = 20) => (await amb.get(`/api/avisos?limite=${limite}`)).corpo;

beforeEach(async () => {
  amb = await criarAmbiente();
  base = await prepararBaseDeContratos(amb);
});

describe('um aviso por marco', () => {
  it('avisa quando falta o número de dias de um marco, uma única vez', async () => {
    await em('2026-11-05'); // faltam 30 dias
    expect(verificar().novos).toBe(1);
    const r = await avisos();
    expect(r.naoLidos).toBe(1);
    expect(r.itens[0]).toMatchObject({ contratoNumero: 'CTR-2026-0001', clienteNome: 'Maria da Silva', marcoDias: 30, diasRestantes: 30, faixa: 'normal', lido: false });
    // Rodar de novo no mesmo dia não duplica nada.
    expect(verificar().novos).toBe(0);
    expect((await avisos()).itens).toHaveLength(1);
  });

  it('cada marco que chega gera um aviso novo e os dias entre marcos não geram nada', async () => {
    await em('2026-11-05');
    verificar(); // 30 dias
    amb.definirHoje('2026-10-15'); // 21 dias
    expect(verificar().novos).toBe(0);
    amb.definirHoje('2026-10-21'); // 15 dias
    expect(verificar().novos).toBe(1);
    amb.definirHoje('2026-10-22'); // 14 dias
    expect(verificar().novos).toBe(0);
    amb.definirHoje('2026-10-29'); // 7 dias
    expect(verificar().novos).toBe(1);
    const r = await avisos();
    expect(r.itens.map((i: { marcoDias: number }) => i.marcoDias)).toEqual([7, 15, 30]);
    expect(r.itens[0]).toMatchObject({ faixa: 'urgente', diasRestantes: 7 });
    expect(r.naoLidos).toBe(3);
  });

  it('percorre todos os marcos padrão até o dia do vencimento', async () => {
    await em('2026-10-20');
    const marcos: number[] = [];
    for (let dia = 6; dia <= 20; dia++) {
      amb.definirHoje(`2026-10-${String(dia).padStart(2, '0')}`);
      if (verificar().novos > 0) marcos.push(20 - dia);
    }
    expect(marcos).toEqual([14 /* primeiro dia: já passou o 15 */, 7, 5, 3, 2, 1, 0]);
  });

  it('só contratos ativos geram aviso', async () => {
    await em('2026-10-10', { ativar: false });
    expect(verificar().novos).toBe(0);
    expect((await avisos()).itens).toEqual([]);
  });

  it('longe do vencimento não avisa', async () => {
    await em('2026-12-01'); // 56 dias
    expect(verificar().novos).toBe(0);
  });

  it('o mesmo marco em contratos diferentes avisa cada um', async () => {
    await em('2026-11-05');
    await em('2026-11-05');
    expect(verificar().novos).toBe(2);
    expect((await avisos()).naoLidos).toBe(2);
  });
});

describe('sistema desligado ou contrato ativado em cima da hora', () => {
  it('mostra só o marco mais urgente que já passou, sem inundar de avisos', async () => {
    await em('2026-10-08'); // faltam 2 dias e ninguém verificou antes
    expect(verificar().novos).toBe(1);
    const r = await avisos();
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]).toMatchObject({ marcoDias: 2, diasRestantes: 2 });
    // Os marcos anteriores (30, 15, 7, 5, 3) ficaram só registrados: não voltam depois.
    expect(verificar().novos).toBe(0);
    const registros = amb.app.db.select().from(avisosVencimento).all();
    expect(registros).toHaveLength(6);
    expect(registros.filter((a) => a.ignorado)).toHaveLength(5);
    // O dia seguinte continua funcionando normalmente.
    amb.definirHoje('2026-10-07');
    expect(verificar().novos).toBe(1);
    expect((await avisos()).itens.map((i: { marcoDias: number }) => i.marcoDias)).toEqual([1, 2]);
  });

  it('contrato ativado já perto do vencimento mostra o marco da faixa em que está', async () => {
    await em('2026-10-16'); // 10 dias: passou o 30 e o 15
    verificar();
    const r = await avisos();
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]).toMatchObject({ marcoDias: 15, diasRestantes: 10 });
  });

  it('o texto reflete a situação de agora, não a do dia em que o aviso nasceu', async () => {
    await em('2026-10-13'); // 7 dias
    verificar();
    amb.definirHoje('2026-10-11'); // lido só depois: faltam 2
    expect((await avisos()).itens[0]).toMatchObject({ marcoDias: 7, diasRestantes: 2 });
  });
});

describe('contrato vencido e não encerrado', () => {
  it('é avisado como vencido na primeira vez que o sistema o vê', async () => {
    await em('2026-10-03'); // venceu há 3 dias
    expect(verificar().novos).toBe(1);
    expect((await avisos()).itens[0]).toMatchObject({ marcoDias: 0, diasRestantes: -3, faixa: 'vencido' });
  });

  it('o aviso do dia do vencimento vira "vencido" nos dias seguintes, sem aviso novo', async () => {
    await em('2026-10-10');
    amb.definirHoje('2026-10-10');
    verificar();
    amb.definirHoje('2026-10-14');
    expect(verificar().novos).toBe(0);
    expect((await avisos()).itens[0]).toMatchObject({ marcoDias: 0, diasRestantes: -4, faixa: 'vencido' });
  });
});

describe('renovar, encerrar e cancelar', () => {
  it('renovar vale o novo vencimento: os avisos antigos saem e os marcos contam de novo', async () => {
    const c = await em('2026-10-20'); // 14 dias
    verificar();
    expect((await avisos()).naoLidos).toBe(1);

    const r = await amb.enviar('POST', `/api/contratos/${c.id}/renovar`, { vencimentoEm: '2026-12-31' });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(await avisos()).toMatchObject({ naoLidos: 0, itens: [] });
    expect(verificar().novos).toBe(0); // 86 dias

    amb.definirHoje('2026-12-01'); // 30 dias do novo vencimento
    expect(verificar().novos).toBe(1);
    expect((await avisos()).itens[0]).toMatchObject({ marcoDias: 30, vencimentoEm: '2026-12-31' });
  });

  it.each([
    ['encerrar', 'encerrar', {}],
    ['cancelar', 'cancelar', undefined],
  ] as const)('ao %s o contrato, os avisos dele somem', async (_nome, acao, corpo) => {
    const c = await em('2026-10-08');
    verificar();
    expect((await avisos()).naoLidos).toBe(1);
    await amb.enviar('POST', `/api/contratos/${c.id}/${acao}`, corpo);
    expect(await avisos()).toMatchObject({ naoLidos: 0, itens: [] });
    expect((await amb.get('/api/avisos/contagem')).corpo).toEqual({ naoLidos: 0 });
  });
});

describe('marcos configuráveis', () => {
  it('usa os marcos configurados', async () => {
    amb.configurar('avisos.marcos_dias', '10, 0');
    await em('2026-10-16'); // 10 dias
    expect(verificar().novos).toBe(1);
    expect((await avisos()).itens[0].marcoDias).toBe(10);
    amb.definirHoje('2026-10-13'); // 3 dias: nenhum marco novo
    expect(verificar().novos).toBe(0);
  });

  it('configuração ilegível volta aos marcos padrão', async () => {
    amb.configurar('avisos.marcos_dias', 'abc');
    await em('2026-11-05');
    expect(verificar().novos).toBe(1);
    expect((await avisos()).itens[0].marcoDias).toBe(30);
  });
});

describe('ler os avisos', () => {
  async function doisAvisos() {
    await em('2026-11-05');
    verificar();
    amb.definirHoje('2026-10-21');
    verificar();
    return (await avisos()).itens as { id: number; marcoDias: number; lido: boolean }[];
  }

  it('marcar um como lido tira da contagem e o deixa no fim da lista', async () => {
    const [recente, antigo] = await doisAvisos();
    expect(recente!.marcoDias).toBe(15);
    const r = await amb.enviar('POST', `/api/avisos/${recente!.id}/lido`);
    expect(r.status).toBe(204);
    const depois = await avisos();
    expect(depois.naoLidos).toBe(1);
    expect(depois.itens.map((i: { id: number; lido: boolean }) => [i.id, i.lido])).toEqual([
      [antigo!.id, false],
      [recente!.id, true],
    ]);
    // Quem leu fica registrado.
    expect(amb.app.db.select().from(avisosVencimento).all().find((a) => a.id === recente!.id)?.lidoPor).toBeTypeOf('number');
  });

  it('avisos criados no mesmo instante saem do vencimento mais próximo para o mais distante', async () => {
    const longe = await em('2026-11-05'); // 30 dias
    const perto = await em('2026-10-20'); // 14 dias
    verificar();
    expect((await avisos()).itens.map((i: { contratoId: number }) => i.contratoId)).toEqual([perto.id, longe.id]);
  });

  it('marcar todos como lidos', async () => {
    await doisAvisos();
    expect((await amb.enviar('POST', '/api/avisos/lidos')).corpo).toEqual({ marcados: 2 });
    expect((await avisos()).naoLidos).toBe(0);
    expect((await amb.enviar('POST', '/api/avisos/lidos')).corpo).toEqual({ marcados: 0 });
  });

  it('não marca aviso que não existe ou que já não vale', async () => {
    expect((await amb.enviar('POST', '/api/avisos/9999/lido')).status).toBe(404);
    const c = await em('2026-10-08');
    verificar();
    const [aviso] = (await avisos()).itens;
    await amb.enviar('POST', `/api/contratos/${c.id}/cancelar`);
    expect((await amb.enviar('POST', `/api/avisos/${aviso.id}/lido`)).status).toBe(404);
  });

  it('respeita o limite da lista, mas conta todos os não lidos', async () => {
    await doisAvisos();
    const r = await avisos(1);
    expect(r.itens).toHaveLength(1);
    expect(r.naoLidos).toBe(2);
    expect((await amb.get('/api/avisos?limite=0')).status).toBe(400);
  });

  it('exige login', async () => {
    for (const [metodo, url] of [
      ['GET', '/api/avisos'],
      ['GET', '/api/avisos/contagem'],
      ['POST', '/api/avisos/lidos'],
      ['POST', '/api/avisos/1/lido'],
    ] as const) {
      expect((await amb.app.fastify.inject({ method: metodo, url })).statusCode, `${metodo} ${url}`).toBe(401);
    }
  });
});

describe('painel "contratos a vencer"', () => {
  it('lista só ativos que vencem na janela (inclusive os vencidos), do mais urgente ao menos', async () => {
    const longe = await em('2026-12-20');
    const vencido = await em('2026-10-02');
    const proximo = await em('2026-10-20');
    await em('2026-10-10', { ativar: false }); // só gerado: não entra
    const r = (await amb.get('/api/contratos?venceEmDias=30&ordem=vencimento&direcao=asc')).corpo;
    expect(r.itens.map((c: { id: number }) => c.id)).toEqual([vencido.id, proximo.id]);
    expect(r.itens[0]).toMatchObject({ vencido: true, diasParaVencer: -4 });
    expect(r.itens.map((c: { id: number }) => c.id)).not.toContain(longe.id);
    // Janela maior inclui o que vence depois.
    expect((await amb.get('/api/contratos?venceEmDias=90')).corpo.total).toBe(3);
    expect((await amb.get('/api/contratos?venceEmDias=400')).status).toBe(400);
  });

  it('"a vencer" (8 a 15 dias) não repete o que já está em "perto de vencer" (7 dias ou menos)', async () => {
    // Hoje é 2026-10-06: 7 dias = 10-13, 30 dias = 11-05.
    const vencido = await em('2026-10-02');
    const seteDias = await em('2026-10-13');
    const oitoDias = await em('2026-10-14');
    const trintaDias = await em('2026-11-05');
    const trintaEUm = await em('2026-11-06');
    await em('2026-10-20', { ativar: false }); // só gerado: não entra em nenhuma faixa
    const ids = async (consulta: string) =>
      (await amb.get(`/api/contratos?${consulta}&ordem=vencimento&direcao=asc`)).corpo.itens.map((c: { id: number }) => c.id);

    const perto = await ids('venceEmDias=7');
    const aVencer = await ids('venceEmDias=30&venceDepoisDeDias=7');

    expect(perto).toEqual([vencido.id, seteDias.id]);
    expect(aVencer).toEqual([oitoDias.id, trintaDias.id]);
    expect(aVencer).not.toContain(trintaEUm.id);
    expect(perto.filter((id: number) => aVencer.includes(id))).toEqual([]);
    expect((await amb.get('/api/contratos?venceDepoisDeDias=400')).status).toBe(400);
  });
});

describe('agendador diário', () => {
  it('roda ao iniciar, não repete no mesmo dia, roda de novo no dia seguinte e tenta de novo se falhar', () => {
    const servico = { verificarVencimentos: vi.fn(() => ({ novos: 2 })) };
    const aoRodar = vi.fn();
    const aoFalhar = vi.fn();
    const agendador = iniciarAgendadorDeAvisos(servico as never, { relogio: amb.relogio, aoRodar, aoFalhar, intervaloMs: 3_600_000 });

    expect(servico.verificarVencimentos).toHaveBeenCalledTimes(1);
    expect(aoRodar).toHaveBeenCalledWith(2);
    expect(agendador.verificar()).toBe(false);
    expect(servico.verificarVencimentos).toHaveBeenCalledTimes(1);

    amb.definirHoje('2026-10-07');
    servico.verificarVencimentos.mockImplementationOnce(() => {
      throw new Error('banco ocupado');
    });
    expect(agendador.verificar()).toBe(false);
    expect(aoFalhar).toHaveBeenCalledTimes(1);
    // A falha não "gasta" o dia: a próxima conferência tenta de novo.
    expect(agendador.verificar()).toBe(true);
    expect(servico.verificarVencimentos).toHaveBeenCalledTimes(3);
    expect(agendador.verificar()).toBe(false);
    agendador.parar();
  });

  it('com o serviço de verdade, a verificação de ao iniciar já cria os avisos do dia', async () => {
    await em('2026-11-05');
    const agendador = iniciarAgendadorDeAvisos(amb.app.avisos, { relogio: amb.relogio });
    expect((await avisos()).naoLidos).toBe(1);
    agendador.parar();
  });
});
