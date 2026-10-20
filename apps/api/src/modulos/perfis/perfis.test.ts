import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHAVES_PERMISSAO, PERMISSOES_DE_ACESSO_TOTAL, PERMISSOES_DO_PERFIL_PADRAO, type Permissao } from '@locagest/shared';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { beforeEach, describe, expect, it } from 'vitest';
import { abrirBanco } from '../../db/conexao';
import { aplicarMigrations, PASTA_MIGRATIONS } from '../../db/migrar';
import { criarAmbiente, type Ambiente, type Cookies } from '../../testes/ajudas';
import { gerarHash } from '../auth/senha';

let amb: Ambiente;

beforeEach(async () => {
  amb = await criarAmbiente();
});

const criarPerfil = async (nome: string, permissoes: Permissao[] = []) => (await amb.enviar('POST', '/api/perfis', { nome, descricao: null, permissoes })).corpo;

/** Usuário comum com um perfil de acesso novo (com as permissões dadas), já logado. */
async function usuarioComPerfil(permissoes: Permissao[], login = `u${Math.random().toString(36).slice(2, 8)}`) {
  const perfil = await criarPerfil(`Perfil ${login}`, permissoes);
  const agora = new Date().toISOString();
  const usuario = amb.app.usuariosRepo.criar({
    nome: 'Pessoa',
    login,
    senhaHash: await gerarHash('senha-de-teste-2'),
    perfil: 'usuario',
    perfilAcessoId: perfil.id,
    trocarSenha: false,
    criadoEm: agora,
    atualizadoEm: agora,
  });
  const r = await amb.app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login, senha: 'senha-de-teste-2' } });
  const cookies: Cookies = { locagest_sessao: r.cookies[0]!.value };
  const como = async (metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) => {
    const res = await amb.app.fastify.inject({ method: metodo, url, cookies, payload: payload as object | undefined });
    return { status: res.statusCode, corpo: res.body && res.headers['content-type']?.toString().includes('json') ? JSON.parse(res.body) : undefined };
  };
  return { perfil, usuario, cookies, como };
}

describe('perfis iniciais', () => {
  it('o banco novo traz o perfil "Usuário" como padrão, só com cadastrar produtos e excluir orçamentos arquivados', async () => {
    const perfis = (await amb.get('/api/perfis')).corpo;
    expect(perfis).toHaveLength(1);
    expect(perfis[0]).toMatchObject({ nome: 'Usuário', padrao: true, usuarios: 0 });
    expect(perfis[0].permissoes).toEqual([...PERMISSOES_DO_PERFIL_PADRAO]);
  });

  it('as permissões dos perfis iniciais existem no catálogo', () => {
    for (const p of [...PERMISSOES_DO_PERFIL_PADRAO, ...PERMISSOES_DE_ACESSO_TOTAL]) expect(CHAVES_PERMISSAO).toContain(p);
  });
});

describe('atualizar um banco que já tinha usuários', () => {
  /** Aplica as migrations até a 0017, cria usuários como na versão anterior e só então aplica a dos perfis. */
  function bancoAnteriorAosPerfis(usuariosComuns: number) {
    const pasta = mkdtempSync(join(tmpdir(), 'locagest-migrations-'));
    cpSync(PASTA_MIGRATIONS, pasta, { recursive: true });
    const caminhoDiario = join(pasta, 'meta', '_journal.json');
    const diario = JSON.parse(readFileSync(caminhoDiario, 'utf8')) as { entries: { tag: string }[] };
    diario.entries = diario.entries.filter((e) => Number(e.tag.slice(0, 4)) <= 17);
    writeFileSync(caminhoDiario, JSON.stringify(diario));
    const { db } = abrirBanco(':memory:');
    migrate(db, { migrationsFolder: pasta });
    rmSync(pasta, { recursive: true, force: true });
    const inserir = db.$client.prepare('INSERT INTO usuarios (nome, login, senha_hash, perfil, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?)');
    inserir.run('Admin', 'admin', 'x', 'admin', 'agora', 'agora');
    for (let i = 1; i <= usuariosComuns; i++) inserir.run(`Pessoa ${i}`, `pessoa${i}`, 'x', 'usuario', 'agora', 'agora');
    aplicarMigrations(db);
    return db;
  }

  it('usuários comuns que já existiam ficam com acesso total; o administrador não tem perfil', () => {
    const db = bancoAnteriorAosPerfis(2);
    const bruto = db.$client;
    const total = bruto.prepare("SELECT id FROM perfis_acesso WHERE nome = 'Acesso total'").get() as { id: number };
    expect(total).toBeTruthy();
    const permissoes = (bruto.prepare('SELECT permissao FROM perfil_permissoes WHERE perfil_id = ?').all(total.id) as { permissao: string }[]).map((l) => l.permissao).sort();
    expect(permissoes).toEqual([...PERMISSOES_DE_ACESSO_TOTAL].sort());
    const usuarios = bruto.prepare('SELECT login, perfil, perfil_acesso_id AS p FROM usuarios ORDER BY id').all() as { login: string; perfil: string; p: number | null }[];
    expect(usuarios.find((u) => u.login === 'admin')!.p).toBeNull();
    expect(usuarios.filter((u) => u.perfil === 'usuario').every((u) => u.p === total.id)).toBe(true);
    const padrao = bruto.prepare("SELECT nome FROM perfis_acesso WHERE padrao = 1").all() as { nome: string }[];
    expect(padrao).toEqual([{ nome: 'Usuário' }]);
  });

  it('sem usuários comuns, não cria o perfil "Acesso total" à toa', () => {
    const db = bancoAnteriorAosPerfis(0);
    expect(db.$client.prepare("SELECT 1 FROM perfis_acesso WHERE nome = 'Acesso total'").get()).toBeUndefined();
  });
});

describe('perfis de acesso: criar, editar, excluir', () => {
  it('cria com as permissões marcadas (na ordem do catálogo) e devolve o perfil', async () => {
    const r = await amb.enviar('POST', '/api/perfis', { nome: 'Balcão', descricao: 'Atende o cliente', permissoes: ['produtos.editar', 'produtos.criar'] });
    expect(r.status).toBe(201);
    expect(r.corpo).toMatchObject({ nome: 'Balcão', descricao: 'Atende o cliente', padrao: false, usuarios: 0 });
    expect(r.corpo.permissoes).toEqual(['produtos.criar', 'produtos.editar']);
  });

  it('edita nome e permissões', async () => {
    const p = await criarPerfil('Temporário', ['produtos.criar']);
    const r = await amb.enviar('PUT', `/api/perfis/${p.id}`, { nome: 'Estoque', descricao: null, permissoes: ['produtos.editar', 'produtos.excluir'] });
    expect(r.status).toBe(200);
    expect(r.corpo).toMatchObject({ nome: 'Estoque', permissoes: ['produtos.editar', 'produtos.excluir'] });
  });

  it('o nome é único, sem diferenciar maiúsculas, e as permissões precisam existir', async () => {
    await criarPerfil('Balcão');
    const igual = await amb.enviar('POST', '/api/perfis', { nome: 'balcão', descricao: null, permissoes: [] });
    expect(igual.status).toBe(409);
    expect(igual.corpo.campos.nome).toBeTruthy();
    expect((await amb.enviar('POST', '/api/perfis', { nome: 'Outro', descricao: null, permissoes: ['voar.alto'] })).status).toBe(400);
    expect((await amb.enviar('POST', '/api/perfis', { nome: 'x', descricao: null, permissoes: [] })).status).toBe(400);
  });

  it('não exclui o padrão nem um perfil em uso; exclui um perfil livre', async () => {
    const padrao = (await amb.get('/api/perfis')).corpo[0];
    expect((await amb.enviar('DELETE', `/api/perfis/${padrao.id}`)).status).toBe(409);
    const { perfil } = await usuarioComPerfil(['produtos.criar']);
    const emUso = await amb.enviar('DELETE', `/api/perfis/${perfil.id}`);
    expect(emUso.status).toBe(409);
    expect(emUso.corpo.erro).toContain('1 usuário');
    const livre = await criarPerfil('Livre');
    expect((await amb.enviar('DELETE', `/api/perfis/${livre.id}`)).status).toBe(204);
  });

  it('trocar o padrão deixa um só padrão', async () => {
    const outro = await criarPerfil('Novo padrão');
    const r = await amb.enviar('POST', `/api/perfis/${outro.id}/padrao`);
    expect(r.status).toBe(200);
    expect(r.corpo.filter((p: { padrao: boolean }) => p.padrao).map((p: { nome: string }) => p.nome)).toEqual(['Novo padrão']);
  });

  it('só o administrador de verdade mexe em perfis; quem gerencia usuários só lista', async () => {
    const gestor = await usuarioComPerfil(['admin.usuarios']);
    expect((await gestor.como('GET', '/api/perfis')).status).toBe(200);
    expect((await gestor.como('POST', '/api/perfis', { nome: 'Poderoso', descricao: null, permissoes: [...CHAVES_PERMISSAO] })).status).toBe(403);
    expect((await gestor.como('PUT', `/api/perfis/${gestor.perfil.id}`, { nome: 'Poderoso', descricao: null, permissoes: [...CHAVES_PERMISSAO] })).status).toBe(403);
    expect((await gestor.como('DELETE', `/api/perfis/${gestor.perfil.id}`)).status).toBe(403);
    const semPermissao = await usuarioComPerfil(['produtos.criar']);
    expect((await semPermissao.como('GET', '/api/perfis')).status).toBe(403);
  });
});

describe('usuários e perfis', () => {
  it('cria usuário comum com o perfil escolhido; sem escolher, vale o padrão; administrador não tem perfil', async () => {
    const balcao = await criarPerfil('Balcão', ['produtos.criar']);
    const escolhido = await amb.enviar('POST', '/api/usuarios', { nome: 'Ana', login: 'ana', perfil: 'usuario', perfilAcessoId: balcao.id, senhaProvisoria: 'senha-provisoria-1' });
    expect(escolhido.status).toBe(201);
    expect(escolhido.corpo).toMatchObject({ perfilAcessoId: balcao.id, perfilAcesso: 'Balcão', permissoes: ['produtos.criar'] });

    const padrao = await amb.enviar('POST', '/api/usuarios', { nome: 'Bia', login: 'bia', perfil: 'usuario', senhaProvisoria: 'senha-provisoria-1' });
    expect(padrao.corpo).toMatchObject({ perfilAcesso: 'Usuário' });

    const admin = await amb.enviar('POST', '/api/usuarios', { nome: 'Chefe', login: 'chefe', perfil: 'admin', perfilAcessoId: balcao.id, senhaProvisoria: 'senha-provisoria-1' });
    expect(admin.corpo).toMatchObject({ perfilAcessoId: null, perfilAcesso: null });
    expect(admin.corpo.permissoes).toEqual([...CHAVES_PERMISSAO]);

    expect((await amb.enviar('POST', '/api/usuarios', { nome: 'Dani', login: 'dani', perfil: 'usuario', perfilAcessoId: 9999, senhaProvisoria: 'senha-provisoria-1' })).status).toBe(400);
  });

  it('trocar o perfil de um usuário vale na hora, sem novo login; mudar as permissões do perfil também', async () => {
    const u = await usuarioComPerfil(['produtos.criar']);
    expect((await u.como('GET', '/api/auth/me')).corpo.usuario.permissoes).toEqual(['produtos.criar']);
    const outro = await criarPerfil('Estoque', ['produtos.editar']);
    await amb.enviar('PUT', `/api/usuarios/${u.usuario.id}`, { nome: 'Pessoa', perfil: 'usuario', perfilAcessoId: outro.id, ativo: true });
    // A sessão continua: as permissões são lidas do banco a cada requisição.
    expect((await u.como('GET', '/api/auth/me')).corpo.usuario.permissoes).toEqual(['produtos.editar']);
    await amb.enviar('PUT', `/api/perfis/${outro.id}`, { nome: 'Estoque', descricao: null, permissoes: ['produtos.editar', 'produtos.excluir'] });
    expect((await u.como('GET', '/api/auth/me')).corpo.usuario.permissoes).toEqual(['produtos.editar', 'produtos.excluir']);
  });

  it('quem só gerencia usuários não cria nem edita administradores', async () => {
    const gestor = await usuarioComPerfil(['admin.usuarios']);
    const comum = await gestor.como('POST', '/api/usuarios', { nome: 'Ana', login: 'ana', perfil: 'usuario', senhaProvisoria: 'senha-provisoria-1' });
    expect(comum.status).toBe(201);
    expect((await gestor.como('POST', '/api/usuarios', { nome: 'Chefe', login: 'chefe', perfil: 'admin', senhaProvisoria: 'senha-provisoria-1' })).status).toBe(403);
    const admins = (await amb.get('/api/usuarios')).corpo.filter((x: { perfil: string }) => x.perfil === 'admin');
    expect((await gestor.como('PUT', `/api/usuarios/${admins[0].id}`, { nome: 'Admin', perfil: 'usuario', ativo: false })).status).toBe(403);
    expect((await gestor.como('POST', `/api/usuarios/${admins[0].id}/redefinir-senha`, { senhaProvisoria: 'outra-senha-1' })).status).toBe(403);
    expect((await gestor.como('PUT', `/api/usuarios/${comum.corpo.id}`, { nome: 'Ana', perfil: 'admin', ativo: true })).status).toBe(403);
  });
});

describe('o que cada permissão libera no servidor', () => {
  const produto = (extra: Record<string, unknown> = {}) => ({ nome: 'Furadeira', prefixo: 'FUR', controle: 'quantidade', quantidadeTotal: 3, precos: {}, ...extra });

  it('produtos: cadastrar, alterar e excluir são permissões separadas', async () => {
    const criador = await usuarioComPerfil(['produtos.criar']);
    const criado = await criador.como('POST', '/api/produtos', produto());
    expect(criado.status).toBe(201);
    const id = criado.corpo.id;
    expect((await criador.como('PUT', `/api/produtos/${id}`, produto({ nome: 'Furadeira 2' }))).status).toBe(403);
    expect((await criador.como('DELETE', `/api/produtos/${id}`)).status).toBe(403);
    expect((await criador.como('POST', `/api/produtos/${id}/ajustes`, { tipo: 'entrada', quantidade: 1 })).status).toBe(403);

    const editor = await usuarioComPerfil(['produtos.editar']);
    expect((await editor.como('PUT', `/api/produtos/${id}`, produto({ nome: 'Furadeira 2' }))).status).toBe(200);
    expect((await editor.como('DELETE', `/api/produtos/${id}`)).status).toBe(403);
    expect((await editor.como('POST', '/api/produtos', produto({ nome: 'Outra', prefixo: 'OUT' }))).status).toBe(403);

    const apagador = await usuarioComPerfil(['produtos.excluir']);
    expect((await apagador.como('DELETE', `/api/produtos/${id}`)).status).toBe(204);
  });

  it('modelos de contrato: alterar (criar e duplicar) e excluir são separadas', async () => {
    const editor = await usuarioComPerfil(['modelos_contrato.editar']);
    const criado = await editor.como('POST', '/api/modelos-contrato', { nome: 'Meu modelo', corpo: '<p>{{cliente.nome}}</p>' });
    expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
    expect((await editor.como('POST', `/api/modelos-contrato/${criado.corpo.id}/duplicar`)).status).toBe(201);
    expect((await editor.como('DELETE', `/api/modelos-contrato/${criado.corpo.id}`)).status).toBe(403);

    const semNada = await usuarioComPerfil([]);
    expect((await semNada.como('POST', '/api/modelos-contrato', { nome: 'Outro', corpo: '<p>x</p>' })).status).toBe(403);
    expect((await semNada.como('PUT', `/api/modelos-contrato/${criado.corpo.id}`, { nome: 'Mudou', corpo: '<p>x</p>' })).status).toBe(403);
    // Ver e usar a prévia continuam livres.
    expect((await semNada.como('GET', '/api/modelos-contrato')).status).toBe(200);

    const apagador = await usuarioComPerfil(['modelos_contrato.excluir']);
    expect((await apagador.como('DELETE', `/api/modelos-contrato/${criado.corpo.id}`)).status).toBe(204);
  });

  it('excluir orçamento e contrato arquivados exige a permissão própria (e o arquivamento, que é livre)', async () => {
    const clienteId = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria' })).corpo.id;
    const orc = (await amb.enviar('POST', '/api/orcamentos', { clienteId, validadeAte: '2026-10-20', inicioPrevisto: '2026-11-01', fimPrevisto: '2026-11-03', itens: [] })).corpo;
    const con = (await amb.enviar('POST', '/api/contratos', { clienteId, inicioEm: '2026-11-01', vencimentoEm: '2026-11-03', itens: [] })).corpo;

    const sem = await usuarioComPerfil(['produtos.criar']);
    expect((await sem.como('POST', `/api/orcamentos/${orc.id}/arquivar`)).status).toBe(200);
    expect((await sem.como('POST', `/api/contratos/${con.id}/arquivar`)).status).toBe(200);
    expect((await sem.como('DELETE', `/api/orcamentos/${orc.id}`)).status).toBe(403);
    expect((await sem.como('DELETE', `/api/contratos/${con.id}`)).status).toBe(403);

    const com = await usuarioComPerfil(['orcamentos.excluir', 'contratos.excluir']);
    expect((await com.como('DELETE', `/api/orcamentos/${orc.id}`)).status).toBe(204);
    expect((await com.como('DELETE', `/api/contratos/${con.id}`)).status).toBe(204);
  });

  it('áreas de administração só abrem com a permissão do perfil', async () => {
    const comum = await usuarioComPerfil(['produtos.criar']);
    for (const url of ['/api/usuarios', '/api/auditoria', '/api/configuracoes', '/api/backup/estado']) expect((await comum.como('GET', url)).status, url).toBe(403);
    expect((await comum.como('PUT', '/api/empresa', { razaoSocial: 'X' })).status).toBe(403);

    expect((await (await usuarioComPerfil(['admin.usuarios'])).como('GET', '/api/usuarios')).status).toBe(200);
    expect((await (await usuarioComPerfil(['admin.auditoria'])).como('GET', '/api/auditoria')).status).toBe(200);
    expect((await (await usuarioComPerfil(['admin.configuracoes'])).como('GET', '/api/configuracoes')).status).toBe(200);
    expect((await (await usuarioComPerfil(['admin.configuracoes'])).como('PUT', '/api/empresa', { razaoSocial: 'Minha Empresa' })).status).toBe(200);
    expect((await (await usuarioComPerfil(['admin.dados'])).como('GET', '/api/backup/estado')).status).toBe(200);
    // Uma permissão não abre as outras áreas.
    expect((await (await usuarioComPerfil(['admin.auditoria'])).como('GET', '/api/usuarios')).status).toBe(403);
  });

  it('o administrador pode tudo, sempre', async () => {
    expect((await amb.enviar('POST', '/api/produtos', produto())).status).toBe(201);
    expect((await amb.get('/api/auth/me')).corpo.usuario.permissoes).toEqual([...CHAVES_PERMISSAO]);
  });

  it('usuário sem perfil de acesso não tem permissão nenhuma', async () => {
    const agora = new Date().toISOString();
    amb.app.usuariosRepo.criar({ nome: 'Sem perfil', login: 'semperfil', senhaHash: await gerarHash('senha-de-teste-2'), perfil: 'usuario', trocarSenha: false, criadoEm: agora, atualizadoEm: agora });
    const r = await amb.app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login: 'semperfil', senha: 'senha-de-teste-2' } });
    const cookies = { locagest_sessao: r.cookies[0]!.value };
    const criar = await amb.app.fastify.inject({ method: 'POST', url: '/api/produtos', cookies, payload: produto() });
    expect(criar.statusCode).toBe(403);
  });
});
