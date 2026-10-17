import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarApp, type App } from '../app';
import { ArmazenamentoEmMemoria } from '../armazenamento/armazenamento';
import { abrirBanco } from '../db/conexao';
import { configuracoes } from '../db/schema';
import { aplicarMigrations } from '../db/migrar';
import { gerarHash } from '../modulos/auth/senha';
import { GeradorPdfFalso } from '../pdf/gerador';
import type { EstoqueEmContratos } from '../modulos/estoque/disponibilidade';
import type { Relogio } from '../modulos/sistema/relogio';
import type { ConsultaCep } from '../modulos/cep/consulta-cep';
import type { ConsultaCnpj } from '../modulos/clientes/consulta-cnpj';
import type { VinculosCliente } from '../modulos/clientes/servico';
import type { VinculosModelo } from '../modulos/modelos-contrato/servico';
import type { Vinculos } from '../modulos/produtos/servico';

export type Cookies = Record<string, string>;

export interface Ambiente {
  app: App;
  armazenamento: ArmazenamentoEmMemoria;
  gerador: GeradorPdfFalso;
  /** O relógio do servidor nos testes (o mesmo que `definirHoje` controla). */
  relogio: Relogio;
  /** Define o "hoje" do servidor nos testes. */
  definirHoje(iso: string): void;
  /** Grava um valor em Configurações (como o administrador faria). */
  configurar(chave: string, valor: string): void;
  /** Sessão de um administrador já pronto para uso (sem troca de senha pendente). */
  cookies: Cookies;
  get<T = any>(url: string): Promise<{ status: number; corpo: T }>;
  enviarImagem(url: string, tipo: string, conteudo: Buffer): Promise<{ status: number; corpo: any }>;
  enviar<T = any>(metodo: 'POST' | 'PUT' | 'DELETE', url: string, corpo?: unknown): Promise<{ status: number; corpo: T }>;
}

/** App com banco em memória e um administrador logado. */
export interface OpcoesAmbiente {
  vinculos?: Vinculos;
  vinculosCliente?: VinculosCliente;
  consultaCnpj?: ConsultaCnpj;
  consultaCep?: ConsultaCep;
  contratos?: EstoqueEmContratos;
  vinculosModelo?: VinculosModelo;
  /** Limite do contrato assinado anexado, em bytes (padrão do sistema: 15 MB). */
  anexoMaxBytes?: number;
}

export async function criarAmbiente(opcoes: OpcoesAmbiente = {}): Promise<Ambiente> {
  const { db } = abrirBanco(':memory:');
  aplicarMigrations(db);
  const armazenamento = new ArmazenamentoEmMemoria();
  const gerador = new GeradorPdfFalso();
  let hoje = new Date(2026, 9, 6, 10, 0, 0); // 06/10/2026, para os testes não dependerem do dia em que rodam
  const relogio: Relogio = () => new Date(hoje);
  const { anexoMaxBytes, ...opcoesDoApp } = opcoes;
  // Pasta de dados temporária: o backup e a restauração precisam dela (o banco dos testes continua em memória).
  const dataDir = mkdtempSync(join(tmpdir(), 'locagest-teste-'));
  const app = criarApp(db, { sessaoHoras: 1, anexoMaxBytes, dataDir }, { ...opcoesDoApp, armazenamento, gerador, relogio });

  const agora = new Date().toISOString();
  app.usuariosRepo.criar({
    nome: 'Admin de Teste',
    login: 'admin',
    senhaHash: await gerarHash('senha-de-teste-1'),
    perfil: 'admin',
    trocarSenha: false,
    criadoEm: agora,
    atualizadoEm: agora,
  });
  const login = await app.fastify.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { login: 'admin', senha: 'senha-de-teste-1' },
  });
  const cookies: Cookies = { locagest_sessao: login.cookies[0]!.value };

  const resposta = async (res: { statusCode: number; body: string }) => ({
    status: res.statusCode,
    corpo: res.body ? JSON.parse(res.body) : undefined,
  });

  return {
    app,
    armazenamento,
    gerador,
    relogio,
    configurar: (chave, valor) => {
      db.insert(configuracoes)
        .values({ chave, valor, atualizadoEm: new Date().toISOString() })
        .onConflictDoUpdate({ target: configuracoes.chave, set: { valor } })
        .run();
    },
    definirHoje: (iso) => {
      const [ano, mes, dia] = iso.split('-').map(Number) as [number, number, number];
      hoje = new Date(ano, mes - 1, dia, 10, 0, 0);
    },
    cookies,
    get: async (url) => resposta(await app.fastify.inject({ method: 'GET', url, cookies })),
    enviarImagem: async (url, tipo, conteudo) =>
      resposta(await app.fastify.inject({ method: 'PUT', url, cookies, headers: { 'content-type': tipo }, payload: conteudo })),
    enviar: async (metodo, url, corpo) =>
      resposta(await app.fastify.inject({ method: metodo, url, cookies, payload: corpo as object | undefined })),
  };
}

export interface BaseDeContratos {
  clienteId: number;
  produtoId: number;
  modeloId: number;
}

/** Cliente, produto por quantidade (10 em estoque) e o modelo de contrato padrão instalado, para testes de contrato. */
export async function prepararBaseDeContratos(amb: Ambiente): Promise<BaseDeContratos> {
  const { garantirModeloPadrao } = await import('../modulos/modelos-contrato/modelo-padrao');
  garantirModeloPadrao(amb.app.db);
  const clienteId = (await amb.enviar('POST', '/api/clientes', { tipo: 'PF', documento: '529.982.247-25', nome: 'Maria da Silva' })).corpo.id;
  const produtoId = (
    await amb.enviar('POST', '/api/produtos', {
      nome: 'Andaime tubular',
      prefixo: 'AND',
      controle: 'quantidade',
      quantidadeTotal: 10,
      precos: { diaria: 1500, semanal: 7000, mensal: 22000 },
    })
  ).corpo.id;
  const modeloId = (await amb.get('/api/modelos-contrato')).corpo.itens[0].id;
  return { clienteId, produtoId, modeloId };
}

/** Contrato com 1 item, gerado e (por padrão) ativado, com o período pedido. Devolve o contrato já no estado final. */
export async function criarContratoParaTeste(
  amb: Ambiente,
  base: BaseDeContratos,
  periodo: { inicioEm: string; vencimentoEm: string; ativar?: boolean; quantidade?: number },
) {
  const criado = await amb.enviar('POST', '/api/contratos', {
    clienteId: base.clienteId,
    inicioEm: periodo.inicioEm,
    vencimentoEm: periodo.vencimentoEm,
    itens: [{ produtoId: base.produtoId, quantidade: periodo.quantidade ?? 1, periodos: [{ periodo: 'diaria', quantidade: 5, valorUnitarioCentavos: 1500 }] }],
  });
  if (criado.status !== 201) throw new Error(`criar contrato: ${JSON.stringify(criado.corpo)}`);
  const id = criado.corpo.id as number;
  const passos: [string, string, unknown?][] = [
    ['PUT', `/api/contratos/${id}/condicoes`, { modeloId: base.modeloId, condicoes: {} }],
    ['POST', `/api/contratos/${id}/gerar-pdf`],
    ...(periodo.ativar === false ? [] : [['POST', `/api/contratos/${id}/ativar`] as [string, string]]),
  ];
  let ultimo = criado;
  for (const [metodo, url, corpo] of passos) {
    ultimo = await amb.enviar(metodo as 'POST' | 'PUT', url, corpo);
    if (ultimo.status !== 200) throw new Error(`${metodo} ${url}: ${JSON.stringify(ultimo.corpo)}`);
  }
  return ultimo.corpo as { id: number; numero: string; status: string; vencimentoEm: string };
}

/** Cria um usuário comum (não administrador) já liberado para uso e devolve a sessão dele. */
export async function cookiesDeUsuarioComum(amb: Ambiente, login = 'comum'): Promise<Cookies> {
  const agora = new Date().toISOString();
  amb.app.usuariosRepo.criar({
    nome: 'Usuário Comum',
    login,
    senhaHash: await gerarHash('senha-de-teste-2'),
    perfil: 'usuario',
    trocarSenha: false,
    criadoEm: agora,
    atualizadoEm: agora,
  });
  const r = await amb.app.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { login, senha: 'senha-de-teste-2' } });
  return { locagest_sessao: r.cookies[0]!.value };
}
