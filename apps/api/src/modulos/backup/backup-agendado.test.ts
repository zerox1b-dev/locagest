import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarApp, type App } from '../../app';
import { ArmazenamentoEmDisco } from '../../armazenamento/armazenamento';
import { abrirBanco, type Conexao } from '../../db/conexao';
import { aplicarMigrations } from '../../db/migrar';
import { GeradorPdfFalso } from '../../pdf/gerador';
import { gerarHash } from '../auth/senha';
import { iniciarAgendadorDeBackup } from './agendador';

let raiz: string;
let conexao: Conexao;
let app: App;
let admin: Record<string, string>;
let comum: Record<string, string>;
/** Relógio do teste: cada caso move o tempo como precisa. */
let agora: Date;

const COOKIE = 'locagest_sessao';
const dadosDir = () => join(raiz, 'dados');
const pastaBackup = () => join(raiz, 'copias');

const corpo = (extra: Record<string, unknown> = {}) => ({
  pasta: pastaBackup(),
  frequencia: 'diaria',
  hora: '22:00',
  diasSemana: [1, 2, 3, 4, 5],
  diaMes: 1,
  manter: 10,
  ...extra,
});

async function login(login: string, senha: string) {
  const r = await app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login, senha } });
  return { [COOKIE]: r.cookies[0]!.value };
}

const chamar = (metodo: 'GET' | 'PUT' | 'POST', url: string, payload?: unknown, cookies = admin) =>
  app.fastify.inject({ method: metodo, url, cookies, payload: payload as object | undefined });
const salvar = (extra: Record<string, unknown> = {}) => chamar('PUT', '/api/backup/agendamento', corpo(extra));
const arquivos = () => (existsSync(pastaBackup()) ? readdirSync(pastaBackup()).sort() : []);

beforeEach(async () => {
  raiz = mkdtempSync(join(tmpdir(), 'locagest-agendado-'));
  agora = new Date(2026, 9, 17, 10, 30);
  mkdirSync(dadosDir(), { recursive: true });
  conexao = abrirBanco(join(dadosDir(), 'locagest.db'));
  aplicarMigrations(conexao.db);
  app = criarApp(
    conexao.db,
    { sessaoHoras: 1, dataDir: dadosDir() },
    { armazenamento: new ArmazenamentoEmDisco(join(dadosDir(), 'storage')), gerador: new GeradorPdfFalso(), versao: '9.9.9', relogio: () => agora },
  );
  const t = new Date().toISOString();
  const base = { senhaHash: await gerarHash('senha-de-teste-1'), trocarSenha: false, criadoEm: t, atualizadoEm: t };
  app.usuariosRepo.criar({ nome: 'Admin', login: 'admin', perfil: 'admin', ...base });
  app.usuariosRepo.criar({ nome: 'Comum', login: 'comum', perfil: 'usuario', ...base });
  admin = await login('admin', 'senha-de-teste-1');
  comum = await login('comum', 'senha-de-teste-1');
});

afterEach(async () => {
  await app.fastify.close();
  conexao.fechar();
  rmSync(raiz, { recursive: true, force: true });
});

describe('agenda do backup automático', () => {
  it('começa desligada', async () => {
    const r = await chamar('GET', '/api/backup/agendamento');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ ativo: false, pasta: null, frequencia: 'diaria', hora: '22:00', ultimoEm: null, ultimoResultado: null, proximoEm: null });
  });

  it('salva a agenda, cria a pasta e mostra o próximo horário', async () => {
    const r = await salvar({ frequencia: 'semanal', diasSemana: [3, 1], hora: '08:30', manter: 5 });
    expect(r.statusCode).toBe(200);
    expect(existsSync(pastaBackup())).toBe(true);
    const e = r.json();
    expect(e).toMatchObject({ ativo: true, pasta: pastaBackup(), frequencia: 'semanal', diasSemana: [1, 3], hora: '08:30', manter: 5 });
    // 17/10/2026 é sábado: o próximo é segunda, dia 19, às 08:30.
    expect(new Date(e.proximoEm)).toEqual(new Date(2026, 9, 19, 8, 30));
  });

  it('desliga com a pasta vazia', async () => {
    await salvar();
    const r = await salvar({ pasta: null });
    expect(r.json()).toMatchObject({ ativo: false, pasta: null, proximoEm: null });
  });

  it('recusa caminho relativo, pasta dentro dos dados do sistema e pasta que não dá para gravar', async () => {
    const relativo = await salvar({ pasta: 'copias' });
    expect(relativo.statusCode).toBe(400);
    expect(relativo.json().campos.pasta).toMatch(/caminho completo/);

    const dentro = await salvar({ pasta: join(dadosDir(), 'storage', 'copias') });
    expect(dentro.statusCode).toBe(400);
    expect(dentro.json().campos.pasta).toMatch(/fora da pasta dos dados/);

    const arquivoNoLugar = join(raiz, 'arquivo.txt');
    writeFileSync(arquivoNoLugar, 'x');
    const naoGrava = await salvar({ pasta: join(arquivoNoLugar, 'sub') });
    expect(naoGrava.statusCode).toBe(400);
    expect(naoGrava.json().campos.pasta).toMatch(/Não foi possível gravar/);
  });

  it('valida hora, dia, quantidade e semanal sem dia', async () => {
    for (const ruim of [{ hora: '25:00' }, { diaMes: 40 }, { manter: 0 }, { frequencia: 'semanal', diasSemana: [] }]) {
      expect((await salvar(ruim)).statusCode).toBe(400);
    }
  });

  it('só o administrador vê e muda', async () => {
    expect((await chamar('GET', '/api/backup/agendamento', undefined, comum)).statusCode).toBe(403);
    expect((await chamar('PUT', '/api/backup/agendamento', corpo(), comum)).statusCode).toBe(403);
    expect((await chamar('POST', '/api/backup/agendamento/executar', undefined, comum)).statusCode).toBe(403);
  });
});

describe('fazer o backup na pasta', () => {
  it('"fazer agora" grava o zip com o banco, sem deixar arquivo parcial, e registra o resultado', async () => {
    await salvar();
    const r = await chamar('POST', '/api/backup/agendamento/executar');
    expect(r.statusCode).toBe(200);
    expect(arquivos()).toEqual(['locagest-backup-auto-2026-10-17-1030.zip']);
    expect(r.json()).toMatchObject({ ultimoResultado: 'ok', ultimoErro: null, ultimoArquivo: 'locagest-backup-auto-2026-10-17-1030.zip' });
    const conteudo = unzipSync(new Uint8Array(readFileSync(join(pastaBackup(), arquivos()[0]!))));
    expect(Object.keys(conteudo)).toContain('locagest.db');
    expect(Object.keys(conteudo).some((n) => n.endsWith('.parcial'))).toBe(false);
  });

  it('sem pasta definida não faz backup agora', async () => {
    expect((await chamar('POST', '/api/backup/agendamento/executar')).statusCode).toBe(409);
  });

  it('guarda só as últimas cópias automáticas e não mexe em outros arquivos da pasta', async () => {
    await salvar({ manter: 2 });
    writeFileSync(join(pastaBackup(), 'meu-arquivo.txt'), 'meu');
    writeFileSync(join(pastaBackup(), 'locagest-backup-2020-01-01-0000.zip'), 'manual antigo');
    for (const minuto of [31, 32, 33]) {
      agora = new Date(2026, 9, 17, 10, minuto);
      await chamar('POST', '/api/backup/agendamento/executar');
    }
    expect(arquivos()).toEqual([
      'locagest-backup-2020-01-01-0000.zip',
      'locagest-backup-auto-2026-10-17-1032.zip',
      'locagest-backup-auto-2026-10-17-1033.zip',
      'meu-arquivo.txt',
    ]);
  });
});

describe('quando o agendador roda o backup', () => {
  const verificar = () => app.backup!.verificarAgendamento(agora);

  it('só no horário: antes das 22h não faz, depois faz uma vez e espera o dia seguinte', async () => {
    await salvar(); // salvo às 10:30 de 17/10
    agora = new Date(2026, 9, 17, 10, 31);
    expect(await verificar()).toBe(false);
    agora = new Date(2026, 9, 17, 22, 1);
    expect(await verificar()).toBe(true);
    expect(arquivos()).toHaveLength(1);
    agora = new Date(2026, 9, 17, 22, 2);
    expect(await verificar()).toBe(false);
    agora = new Date(2026, 9, 18, 22, 0);
    expect(await verificar()).toBe(true);
    expect(arquivos()).toHaveLength(2);
  });

  it('computador desligado na hora agendada: faz o backup quando o sistema abre', async () => {
    await salvar();
    agora = new Date(2026, 9, 19, 9, 0); // passou o horário de 17 e de 18, o sistema só abriu agora
    expect(await verificar()).toBe(true);
    expect(arquivos()).toHaveLength(1);
    expect(await verificar()).toBe(false);
  });

  it('desligado não faz backup', async () => {
    await salvar({ pasta: null });
    agora = new Date(2026, 9, 20, 23, 0);
    expect(await verificar()).toBe(false);
  });

  it('depois de uma falha, espera 30 minutos para tentar de novo e mostra o erro', async () => {
    await salvar();
    rmSync(pastaBackup(), { recursive: true, force: true });
    writeFileSync(pastaBackup(), 'agora é um arquivo, não dá para gravar dentro');
    agora = new Date(2026, 9, 17, 22, 1);
    expect(await verificar()).toBe(false);
    const falhou = (await chamar('GET', '/api/backup/agendamento')).json();
    expect(falhou).toMatchObject({ ultimoResultado: 'erro', ultimoEm: null });
    expect(falhou.ultimoErro).toBeTruthy();

    // A pasta volta ao normal, mas ainda está na espera de 30 minutos.
    rmSync(pastaBackup(), { force: true });
    mkdirSync(pastaBackup());
    agora = new Date(2026, 9, 17, 22, 20);
    expect(await verificar()).toBe(false);
    expect(arquivos()).toHaveLength(0);
    agora = new Date(2026, 9, 17, 22, 32);
    expect(await verificar()).toBe(true);
    expect((await chamar('GET', '/api/backup/agendamento')).json()).toMatchObject({ ultimoResultado: 'ok', ultimoErro: null });
  });

  it('o agendador chama a conferência e pode ser parado', async () => {
    await salvar();
    agora = new Date(2026, 9, 17, 22, 1);
    let gravou = 0;
    const agendador = iniciarAgendadorDeBackup(app.backup!, { esperaInicialMs: 3_600_000, intervaloMs: 3_600_000, aoGravar: () => gravou++ });
    expect(await agendador.verificar()).toBe(true);
    expect(gravou).toBe(1);
    agendador.parar();
  });
});
