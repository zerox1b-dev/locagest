import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarAmbiente, cookiesDeUsuarioComum, criarContratoParaTeste, prepararBaseDeContratos, type Ambiente, type BaseDeContratos } from '../../testes/ajudas';
import { REGRAS } from './regras';
import { AuditoriaServico } from './servico';

let amb: Ambiente;
let base: BaseDeContratos;

const eventos = async (query = '') => (await amb.get(`/api/auditoria${query}`)).corpo;
/** "entidade: acao: resumo" de cada evento, do mais antigo ao mais recente. */
const linhas = async (query = '') =>
  ((await eventos(query)).itens as { entidade: string; acao: string; resumo: string }[]).map((e) => `${e.entidade}: ${e.acao}: ${e.resumo}`).reverse();

const orcamento = (extra: Record<string, unknown> = {}) =>
  amb.enviar('POST', '/api/orcamentos', {
    clienteId: base.clienteId,
    validadeAte: '2026-10-20',
    inicioPrevisto: '2026-11-01',
    fimPrevisto: '2026-11-16',
    itens: [{ produtoId: base.produtoId, quantidade: 1, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
    ...extra,
  });

beforeEach(async () => {
  amb = await criarAmbiente();
  base = await prepararBaseDeContratos(amb);
});

describe('o que é registrado', () => {
  it('o ciclo do orçamento, com quem fez e quando', async () => {
    const o = (await orcamento()).corpo;
    await amb.enviar('PUT', `/api/orcamentos/${o.id}`, {
      clienteId: base.clienteId,
      validadeAte: '2026-10-20',
      inicioPrevisto: '2026-11-01',
      fimPrevisto: '2026-11-16',
      itens: [{ produtoId: base.produtoId, quantidade: 2, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
    });
    await amb.enviar('POST', `/api/orcamentos/${o.id}/gerar-pdf`);
    await amb.enviar('POST', `/api/orcamentos/${o.id}/aprovar`);
    await amb.enviar('POST', `/api/orcamentos/${o.id}/liberar-reserva`);
    await amb.enviar('POST', `/api/orcamentos/${o.id}/recusar`);

    expect(await linhas()).toEqual([
      'orcamento: criou: Orçamento ORC-2026-0001 criado',
      'orcamento: editou: Orçamento ORC-2026-0001 editado',
      'orcamento: gerou o PDF: Orçamento ORC-2026-0001: PDF gerado (versão 1)',
      'orcamento: aprovou: Orçamento ORC-2026-0001 aprovado (estoque reservado)',
      'orcamento: liberou a reserva: Reserva do orçamento ORC-2026-0001 liberada',
      'orcamento: recusou: Orçamento ORC-2026-0001 recusado',
    ]);
    const primeiro = (await eventos()).itens.at(-1);
    expect(primeiro).toMatchObject({ usuario: 'Admin de Teste', entidade: 'orcamento', entidadeId: o.id, em: amb.relogio().toISOString() });
  });

  it('o ciclo do contrato', async () => {
    const c = await criarContratoParaTeste(amb, base, { inicioEm: '2026-11-01', vencimentoEm: '2026-11-16' });
    await amb.enviar('POST', `/api/contratos/${c.id}/renovar`, { vencimentoEm: '2026-11-30' });
    await amb.enviar('POST', `/api/contratos/${c.id}/encerrar`, {});
    expect(await linhas('?entidade=contrato')).toEqual([
      'contrato: criou: Contrato CTR-2026-0001 criado',
      'contrato: definiu modelo e condições: Contrato CTR-2026-0001: modelo e condições salvos',
      'contrato: gerou o PDF: Contrato CTR-2026-0001: PDF gerado (versão 1)',
      'contrato: ativou: Contrato CTR-2026-0001 ativado',
      'contrato: renovou: Contrato CTR-2026-0001 renovado',
      'contrato: encerrou: Contrato CTR-2026-0001 encerrado (equipamentos devolvidos)',
    ]);
  });

  it('contrato cancelado, excluído e PDF assinado anexado', async () => {
    const gerado = await criarContratoParaTeste(amb, base, { inicioEm: '2026-11-01', vencimentoEm: '2026-11-16', ativar: false });
    const anexo = await amb.app.fastify.inject({
      method: 'PUT',
      url: `/api/contratos/${gerado.id}/assinado`,
      cookies: amb.cookies,
      headers: { 'content-type': 'application/pdf', 'x-nome-arquivo': 'x.pdf' },
      payload: Buffer.from('%PDF-1.4 teste'),
    });
    expect(anexo.statusCode).toBe(200);
    await amb.enviar('POST', `/api/contratos/${gerado.id}/cancelar`);
    const rascunho = (await amb.enviar('POST', '/api/contratos', { clienteId: base.clienteId, inicioEm: '2026-12-01', vencimentoEm: '2026-12-10', itens: [] })).corpo;
    await amb.enviar('POST', `/api/contratos/${rascunho.id}/arquivar`);
    await amb.enviar('DELETE', `/api/contratos/${rascunho.id}`);
    const acoes = (await linhas('?entidade=contrato')).map((l) => l.split(': ')[1]);
    expect(acoes).toEqual(expect.arrayContaining(['anexou o PDF assinado', 'cancelou', 'excluiu']));
  });

  it('usuários: criar, editar, desativar e redefinir senha, sem nunca guardar a senha', async () => {
    const criado = await amb.enviar('POST', '/api/usuarios', { nome: 'João Operador', login: 'joao', perfil: 'usuario', senhaProvisoria: 'segredo-provisorio-1' });
    await amb.enviar('PUT', `/api/usuarios/${criado.corpo.id}`, { nome: 'João Operador', perfil: 'usuario', ativo: false });
    await amb.enviar('POST', `/api/usuarios/${criado.corpo.id}/redefinir-senha`, { senhaProvisoria: 'segredo-provisorio-2' });
    expect(await linhas('?entidade=usuario')).toEqual([
      'usuario: criou: Usuário joao criado (usuário)',
      'usuario: editou: Usuário joao editado (desativado)',
      `usuario: redefiniu a senha: Senha do usuário #${criado.corpo.id} redefinida`,
    ]);
    const bruto = JSON.stringify(await eventos());
    expect(bruto).not.toContain('segredo-provisorio');
  });

  it('modelos de contrato, empresa e configurações', async () => {
    const m = (await amb.enviar('POST', '/api/modelos-contrato', { nome: 'Modelo de teste', corpo: '# Olá' })).corpo;
    await amb.enviar('PUT', `/api/modelos-contrato/${m.id}`, { nome: 'Modelo de teste', corpo: '# Olá de novo', ativo: true });
    await amb.enviar('POST', `/api/modelos-contrato/${m.id}/duplicar`);
    await amb.enviar('DELETE', `/api/modelos-contrato/${m.id}`);
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Aluga Tudo ME' });
    await amb.enviar('PUT', '/api/configuracoes/aparencia', { corDestaque: '#15803D', fonte: 'inter', arredondamento: 'medio' });
    expect((await linhas('?entidade=modelo')).map((l) => l.split(': ').slice(1).join(': '))).toEqual([
      'criou: Modelo "Modelo de teste" criado',
      'editou: Modelo "Modelo de teste" editado (versão 2)',
      'duplicou: Modelo "Modelo de teste (cópia)" criado como cópia',
      `excluiu: Modelo #${m.id} excluído`,
    ]);
    expect(await linhas('?entidade=empresa')).toEqual(['empresa: editou: Dados da empresa alterados']);
    expect(await linhas('?entidade=configuracao')).toEqual(['configuracao: alterou: Aparência alterada (cor, fonte e arredondamento)']);
  });

  it('não grava dados pessoais do cliente', async () => {
    await orcamento();
    const bruto = JSON.stringify(await eventos());
    expect(bruto).not.toContain('529.982.247-25');
    expect(bruto).not.toContain('52998224725');
    expect(bruto).not.toContain('Maria da Silva');
  });
});

describe('o que não é registrado', () => {
  it('consultas, prévias, tentativas que deram erro e a própria consulta à auditoria', async () => {
    await amb.get('/api/orcamentos');
    await amb.get('/api/contratos');
    await amb.enviar('POST', '/api/modelos-contrato/previa', { corpo: '# x' });
    await amb.enviar('POST', '/api/orcamentos', { clienteId: 9999 }); // 400
    await amb.enviar('POST', '/api/orcamentos/9999/aprovar'); // 404
    await amb.enviar('POST', '/api/contratos/9999/ativar'); // 404
    await amb.enviar('PUT', '/api/configuracoes/aparencia', { corDestaque: '#FFFF00', fonte: 'inter', arredondamento: 'medio' }); // 400
    expect((await eventos()).total).toBe(0);
    await eventos();
    expect((await eventos()).total).toBe(0);
  });
});

describe('consultar a auditoria', () => {
  it('do mais recente ao mais antigo, com filtro por tipo e paginação', async () => {
    await orcamento();
    amb.definirHoje('2026-10-07');
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Aluga Tudo ME' });
    amb.definirHoje('2026-10-08');
    await orcamento();

    const todos = await eventos();
    expect(todos.total).toBe(3);
    expect(todos.itens.map((e: { entidade: string }) => e.entidade)).toEqual(['orcamento', 'empresa', 'orcamento']);
    expect((await eventos('?entidade=orcamento')).total).toBe(2);
    const pagina2 = await eventos('?porPagina=2&pagina=2');
    expect(pagina2.itens).toHaveLength(1);
    expect(pagina2.itens[0].resumo).toBe('Orçamento ORC-2026-0001 criado');
    expect((await amb.get('/api/auditoria?entidade=banana')).status).toBe(400);
  });

  it('busca por trecho do resumo ou do nome, sem diferenciar acento nem maiúscula', async () => {
    await orcamento();
    await orcamento();
    const itens = async (busca: string) => ((await eventos(`?busca=${encodeURIComponent(busca)}`)).itens as { resumo: string }[]).map((e) => e.resumo);
    expect(await itens('ORCAMENTO')).toHaveLength(2);
    expect(await itens('0002')).toEqual(['Orçamento ORC-2026-0002 criado']);
    expect(await itens('admin de teste')).toHaveLength(2);
    expect(await itens('zzz')).toEqual([]);
    expect((await eventos('?busca=zzz')).total).toBe(0);
    expect(await itens('100%')).toEqual([]);
  });

  it('só o administrador consulta', async () => {
    const comum = await cookiesDeUsuarioComum(amb);
    expect((await amb.app.fastify.inject({ method: 'GET', url: '/api/auditoria', cookies: comum })).statusCode).toBe(403);
    expect((await amb.app.fastify.inject({ method: 'GET', url: '/api/auditoria' })).statusCode).toBe(401);
  });

  it('o que um usuário comum faz também fica registrado, com o nome dele', async () => {
    const comum = await cookiesDeUsuarioComum(amb);
    const r = await amb.app.fastify.inject({
      method: 'POST',
      url: '/api/orcamentos',
      cookies: comum,
      payload: {
        clienteId: base.clienteId,
        validadeAte: '2026-10-20',
        inicioPrevisto: '2026-11-01',
        fimPrevisto: '2026-11-16',
        itens: [{ produtoId: base.produtoId, quantidade: 1, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
      },
    });
    expect(r.statusCode).toBe(201);
    expect((await eventos()).itens[0]).toMatchObject({ usuario: 'Usuário Comum', acao: 'criou' });
  });
});

describe('robustez', () => {
  it('falha ao gravar a auditoria não derruba a ação do usuário', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const gravar = vi.spyOn(AuditoriaServico.prototype, 'registrar').mockImplementation(() => {
      throw new Error('disco cheio');
    });
    const r = await orcamento();
    expect(r.status).toBe(201);
    expect(erro).toHaveBeenCalledWith('Não foi possível gravar a auditoria:', expect.any(Error));
    gravar.mockRestore();
    erro.mockRestore();
  });

  it('toda regra aponta para uma rota que existe e nenhuma se repete', () => {
    const chaves = REGRAS.map((r) => `${r.metodo} ${r.rota}`);
    expect(new Set(chaves).size).toBe(chaves.length);
    const rotas = new Set(amb.app.fastify.printRoutes({ commonPrefix: false, includeMeta: false }).split('\n'));
    expect(rotas.size).toBeGreaterThan(0);
    for (const r of REGRAS) {
      // O Fastify imprime as rotas em árvore; confirmamos por requisição simulada que a regra não é de rota fantasma.
      const url = r.rota.replace(':id', '1');
      const encontrada = amb.app.fastify.hasRoute({ method: r.metodo, url: r.rota });
      expect(encontrada, `${r.metodo} ${url}`).toBe(true);
    }
  });
});
