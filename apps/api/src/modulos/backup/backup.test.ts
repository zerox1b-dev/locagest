import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import Database from 'better-sqlite3';
import { zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarApp, type App } from '../../app';
import { ArmazenamentoEmDisco } from '../../armazenamento/armazenamento';
import { abrirBanco, type Conexao } from '../../db/conexao';
import { aplicarMigrations } from '../../db/migrar';
import { GeradorPdfFalso } from '../../pdf/gerador';
import { cookiesDeUsuarioComum, type Ambiente } from '../../testes/ajudas';
import { gerarHash } from '../auth/senha';
import { aplicarRestauracaoPendente, restauracaoPendente } from './restauracao';

let pasta: string;
let conexao: Conexao;
let app: App;
let cookies: Record<string, string>;
let armazenamento: ArmazenamentoEmDisco;

const COOKIE = 'locagest_sessao';

async function subir(dataDir: string) {
  mkdirSync(dataDir, { recursive: true });
  conexao = abrirBanco(join(dataDir, 'locagest.db'));
  aplicarMigrations(conexao.db);
  armazenamento = new ArmazenamentoEmDisco(join(dataDir, 'storage'));
  app = criarApp(conexao.db, { sessaoHoras: 1, dataDir }, { armazenamento, gerador: new GeradorPdfFalso(), versao: '9.9.9', relogio: () => new Date(2026, 9, 17, 10, 30) });
  const agora = new Date().toISOString();
  if (app.usuariosRepo.total() === 0) {
    app.usuariosRepo.criar({ nome: 'Admin', login: 'admin', senhaHash: await gerarHash('senha-de-teste-1'), perfil: 'admin', trocarSenha: false, criadoEm: agora, atualizadoEm: agora });
  }
  const r = await app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login: 'admin', senha: 'senha-de-teste-1' } });
  cookies = { [COOKIE]: r.cookies[0]!.value };
}

const baixar = async () => app.fastify.inject({ method: 'GET', url: '/api/backup', cookies });
const enviar = (zip: Uint8Array | Buffer) =>
  app.fastify.inject({ method: 'POST', url: '/api/backup/restaurar', cookies, headers: { 'content-type': 'application/zip' }, payload: Buffer.from(zip) });

beforeEach(async () => {
  pasta = mkdtempSync(join(tmpdir(), 'locagest-backup-'));
  await subir(join(pasta, 'dados'));
});

afterEach(async () => {
  await app.fastify.close();
  conexao.fechar();
  rmSync(pasta, { recursive: true, force: true });
});

const dadosDir = () => join(pasta, 'dados');

describe('backup', () => {
  it('gera um zip com o cabeçalho, o banco consistente e os arquivos', async () => {
    await armazenamento.salvar('produtos/1/foto-1.png', Buffer.from('imagem-de-mentira'));
    await app.fastify.inject({ method: 'PUT', url: '/api/empresa', cookies, payload: { razaoSocial: 'Locadora Teste Ltda' } });

    const r = await baixar();
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('application/zip');
    expect(r.headers['content-disposition']).toBe('attachment; filename="locagest-backup-2026-10-17-1030.zip"');

    const zip = join(pasta, 'baixado.zip');
    writeFileSync(zip, r.rawPayload);
    const { unzipSync } = await import('fflate');
    const conteudo = unzipSync(new Uint8Array(readFileSync(zip)));
    expect(Object.keys(conteudo).sort()).toEqual(['backup.json', 'locagest.db', 'storage/produtos/1/foto-1.png']);
    const info = JSON.parse(Buffer.from(conteudo['backup.json']!).toString());
    expect(info).toMatchObject({ aplicacao: 'LocaGest', formato: 1, versao: '9.9.9' });
    expect(Buffer.from(conteudo['storage/produtos/1/foto-1.png']!).toString()).toBe('imagem-de-mentira');

    // O banco do backup abre e tem os dados.
    const copia = join(pasta, 'copia.db');
    writeFileSync(copia, conteudo['locagest.db']!);
    const banco = new Database(copia, { readonly: true });
    expect((banco.prepare('select razao_social from empresa').get() as { razao_social: string }).razao_social).toBe('Locadora Teste Ltda');
    banco.close();
    // Não deixa lixo na pasta de dados.
    expect(readdirSync(dadosDir()).filter((n) => n.startsWith('backup-em-andamento'))).toEqual([]);
  });

  it('só o administrador faz backup e restaura', async () => {
    const comum = await cookiesDeUsuarioComumNoApp();
    for (const [metodo, url] of [['GET', '/api/backup'], ['GET', '/api/backup/estado'], ['POST', '/api/backup/restaurar'], ['DELETE', '/api/backup/restauracao']] as const) {
      const r = await app.fastify.inject({ method: metodo, url, cookies: comum });
      expect(r.statusCode, `${metodo} ${url}`).toBe(403);
    }
  });
});

async function cookiesDeUsuarioComumNoApp() {
  const amb = { app } as unknown as Ambiente;
  return cookiesDeUsuarioComum(amb);
}

describe('restauração', () => {
  async function fazerBackup() {
    const r = await baixar();
    expect(r.statusCode).toBe(200);
    return r.rawPayload;
  }

  it('prepara a restauração, não mexe no banco em uso e aplica no próximo início, guardando o que existia', async () => {
    await armazenamento.salvar('produtos/1/foto-1.png', Buffer.from('foto-original'));
    await app.fastify.inject({ method: 'PUT', url: '/api/empresa', cookies, payload: { razaoSocial: 'Empresa Antes' } });
    const backup = await fazerBackup();

    // Depois do backup, tudo muda.
    await app.fastify.inject({ method: 'PUT', url: '/api/empresa', cookies, payload: { razaoSocial: 'Empresa Depois' } });
    await armazenamento.remover('produtos/1/foto-1.png');
    await armazenamento.salvar('produtos/1/foto-2.png', Buffer.from('foto-nova'));

    const r = await enviar(backup);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ restauracaoPendente: true, backupDaVersao: '9.9.9' });
    expect((await app.fastify.inject({ method: 'GET', url: '/api/backup/estado', cookies })).json().restauracaoPendente).toBe(true);
    // O sistema continua com os dados de agora até reiniciar.
    expect((await app.fastify.inject({ method: 'GET', url: '/api/empresa', cookies })).json().razaoSocial).toBe('Empresa Depois');
    expect(restauracaoPendente(dadosDir())).toBe(true);

    // "Reinício": fecha tudo e aplica antes de abrir o banco.
    await app.fastify.close();
    conexao.fechar();
    const anterior = aplicarRestauracaoPendente(dadosDir(), new Date(2026, 9, 17, 11, 0, 0));
    expect(anterior).toContain('antes-da-restauracao-');
    expect(existsSync(join(anterior!, 'locagest.db'))).toBe(true);
    expect(readFileSync(join(anterior!, 'storage/produtos/1/foto-2.png'), 'utf8')).toBe('foto-nova');
    expect(restauracaoPendente(dadosDir())).toBe(false);
    expect(existsSync(join(dadosDir(), 'restauracao-pendente'))).toBe(false);

    await subir(dadosDir());
    expect((await app.fastify.inject({ method: 'GET', url: '/api/empresa', cookies })).json().razaoSocial).toBe('Empresa Antes');
    expect(readFileSync(join(dadosDir(), 'storage/produtos/1/foto-1.png'), 'utf8')).toBe('foto-original');
    expect(existsSync(join(dadosDir(), 'storage/produtos/1/foto-2.png'))).toBe(false);
  });

  it('cancelar a restauração apaga o que foi preparado', async () => {
    const backup = await fazerBackup();
    expect((await enviar(backup)).statusCode).toBe(200);
    const r = await app.fastify.inject({ method: 'DELETE', url: '/api/backup/restauracao', cookies });
    expect(r.json().restauracaoPendente).toBe(false);
    expect(existsSync(join(dadosDir(), 'restauracao-pendente'))).toBe(false);
  });

  it('sem restauração pendente, iniciar não muda nada', () => {
    expect(aplicarRestauracaoPendente(dadosDir())).toBeNull();
    expect(existsSync(join(dadosDir(), 'anteriores'))).toBe(false);
  });

  it.each([
    ['texto qualquer', () => Buffer.from('isto não é um zip')],
    ['zip sem os arquivos do LocaGest', () => Buffer.from(zipSync({ 'outra-coisa.txt': new Uint8Array([1, 2, 3]) }))],
    [
      'zip com banco que não é do LocaGest',
      () => {
        const banco = join(pasta, 'estranho.db');
        const b = new Database(banco);
        b.exec('create table qualquer (id integer)');
        b.close();
        return Buffer.from(
          zipSync({
            'backup.json': new TextEncoder().encode(JSON.stringify({ aplicacao: 'LocaGest', formato: 1, versao: '1', criadoEm: 'x', migracoes: 0 })),
            'locagest.db': new Uint8Array(readFileSync(banco)),
          }),
        );
      },
    ],
    [
      'zip com banco corrompido',
      () =>
        Buffer.from(
          zipSync({
            'backup.json': new TextEncoder().encode(JSON.stringify({ aplicacao: 'LocaGest', formato: 1, versao: '1', criadoEm: 'x', migracoes: 0 })),
            'locagest.db': new Uint8Array(Buffer.from('SQLite format 3\0 lixo lixo lixo')),
          }),
        ),
    ],
  ])('recusa arquivo inválido (%s) e não deixa nada pendente', async (_nome, criar) => {
    const r = await enviar(criar());
    expect(r.statusCode).toBe(400);
    expect(r.json().erro).toMatch(/backup|banco/i);
    expect(existsSync(join(dadosDir(), 'restauracao-pendente'))).toBe(false);
  });

  it('recusa backup de uma versão mais nova do sistema', async () => {
    const backup = await fazerBackup();
    const { unzipSync } = await import('fflate');
    const conteudo = unzipSync(new Uint8Array(backup));
    const copia = join(pasta, 'novo.db');
    writeFileSync(copia, conteudo['locagest.db']!);
    const b = new Database(copia);
    b.prepare('insert into __drizzle_migrations (hash, created_at) values (?, ?)').run('migration-do-futuro', Date.now() + 1);
    b.pragma('wal_checkpoint(TRUNCATE)');
    b.close();
    const adulterado = zipSync({ 'backup.json': conteudo['backup.json']!, 'locagest.db': new Uint8Array(readFileSync(copia)) });
    const r = await enviar(Buffer.from(adulterado));
    expect(r.statusCode).toBe(400);
    expect(r.json().erro).toMatch(/versão mais nova/);
  });

  it('ignora entradas com caminho fora da pasta (zip malicioso)', async () => {
    const backup = await fazerBackup();
    const { unzipSync } = await import('fflate');
    const conteudo = unzipSync(new Uint8Array(backup));
    const malicioso = zipSync({ ...conteudo, '../fora.txt': new Uint8Array([1]), 'storage/../../fora2.txt': new Uint8Array([1]) });
    const r = await enviar(Buffer.from(malicioso));
    expect(r.statusCode, r.body).toBe(200);
    expect(existsSync(join(pasta, 'fora.txt'))).toBe(false);
    expect(existsSync(join(pasta, 'fora2.txt'))).toBe(false);
    expect(existsSync(join(dadosDir(), 'fora.txt'))).toBe(false);
  });

  it('exige o arquivo no corpo', async () => {
    const r = await app.fastify.inject({ method: 'POST', url: '/api/backup/restaurar', cookies, payload: {} });
    expect(r.statusCode).toBe(400);
    void Readable;
  });
});
