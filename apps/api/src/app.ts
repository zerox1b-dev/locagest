import fastifyStatic from '@fastify/static';
import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Armazenamento } from './armazenamento/armazenamento';
import type { Config } from './config';
import type { Db } from './db/conexao';
import type { UsuarioRow } from './db/schema';
import { ErroNegocio, naoAutenticado } from './erros';
import { COOKIE_SESSAO, rotasAuth } from './modulos/auth/rotas';
import { AuthServico } from './modulos/auth/servico';
import { SessoesRepositorio } from './modulos/auth/sessoes';
import { criarConsultaCepPadrao, type ConsultaCep } from './modulos/cep/consulta-cep';
import { rotasCep } from './modulos/cep/rotas';
import { BrasilApiCnpj, ConsultaCnpjComCache, type ConsultaCnpj } from './modulos/clientes/consulta-cnpj';
import { rotasClientes } from './modulos/clientes/rotas';
import { ClientesServico, type VinculosCliente } from './modulos/clientes/servico';
import { rotasAjuda } from './modulos/ajuda/rotas';
import { rotasModelosContrato } from './modulos/modelos-contrato/rotas';
import { ModelosContratoServico, type VinculosModelo } from './modulos/modelos-contrato/servico';
import { registrarGanchoDeAuditoria } from './modulos/auditoria/gancho';
import { rotasAuditoria } from './modulos/auditoria/rotas';
import { AuditoriaServico } from './modulos/auditoria/servico';
import { rotasAvisos } from './modulos/avisos/rotas';
import { rotasBackup } from './modulos/backup/rotas';
import { BackupServico } from './modulos/backup/servico';
import { migracoesConhecidas } from './modulos/backup/restauracao';
import { PASTA_MIGRATIONS } from './db/migrar';
import { rotasInicio } from './modulos/inicio/rotas';
import { InicioServico } from './modulos/inicio/servico';
import { rotasConfiguracoes } from './modulos/configuracoes/rotas';
import { ConfiguracoesServico } from './modulos/configuracoes/servico';
import { rotasRecuperacao } from './modulos/recuperacao/rotas';
import { RecuperacaoServico } from './modulos/recuperacao/servico';
import type { ServidorLicencas } from './modulos/recuperacao/servidor-licencas';
import { rotasEmpresa } from './modulos/empresa/rotas';
import { EmpresaServico } from './modulos/empresa/servico';
import { AvisosServico } from './modulos/avisos/servico';
import { rotasContratos } from './modulos/contratos/rotas';
import { ContratosServico } from './modulos/contratos/servico';
import { ContratosEstoque } from './modulos/contratos/estoque';
import { rotasDocumentos } from './modulos/documentos/rotas';
import { DocumentosServico } from './modulos/documentos/servico';
import { HistoricoDoCliente, VinculosDeDocumentos } from './modulos/integracoes';
import { rotasOrcamentos } from './modulos/orcamentos/rotas';
import { OrcamentosServico } from './modulos/orcamentos/servico';
import type { EstoqueEmContratos } from './modulos/estoque/disponibilidade';
import type { GeradorPdf } from './pdf/gerador';
import { hojeIso, relogioDoSistema, type Relogio } from './modulos/sistema/relogio';
import { FotosProdutoServico } from './modulos/produtos/foto';
import { rotasProdutos } from './modulos/produtos/rotas';
import { ProdutosServico, type Vinculos } from './modulos/produtos/servico';
import { UsuariosRepositorio } from './modulos/usuarios/repositorio';
import { PerfisRepositorio } from './modulos/perfis/repositorio';
import { rotasPerfis } from './modulos/perfis/rotas';
import { PerfisServico } from './modulos/perfis/servico';
import { rotasUsuarios } from './modulos/usuarios/rotas';
import { UsuariosServico } from './modulos/usuarios/servico';

declare module 'fastify' {
  interface FastifyRequest {
    usuario?: UsuarioRow;
    /** Permissões do usuário desta requisição (o administrador tem todas). Ver `podeFazer`. */
    permissoes?: ReadonlySet<string>;
  }
}

// A aparência é pública: a tela de login também usa a cor e a fonte escolhidas.
const ROTAS_PUBLICAS = new Set([
  'POST /api/auth/login',
  'GET /api/aparencia',
  'GET /api/versao',
  // Esqueci a senha: a pessoa não está logada.
  'GET /api/auth/recuperacao',
  'POST /api/auth/recuperar/solicitar',
  'POST /api/auth/recuperar/confirmar',
]);

/** Empresa que desenvolve o sistema, mostrada na tela junto da versão. */
export const EMPRESA_DESENVOLVEDORA = 'Nidus Soluções Digitais';
// Com troca de senha pendente, só estas rotas funcionam.
const ROTAS_COM_TROCA_PENDENTE = new Set([
  'GET /api/auth/me',
  'POST /api/auth/logout',
  'POST /api/auth/trocar-senha',
]);

export interface App {
  fastify: FastifyInstance;
  db: Db;
  usuariosRepo: UsuariosRepositorio;
  sessoesRepo: SessoesRepositorio;
  avisos: AvisosServico;
  /** Só existe com pasta de dados (sem ela, como nos testes com banco em memória, não há backup). */
  backup?: BackupServico;
}

export function criarApp(
  db: Db,
  config: Pick<Config, 'sessaoHoras'> & Partial<Pick<Config, 'anexoMaxBytes' | 'dataDir'>>,
  opcoes: {
    vinculos?: Vinculos;
    vinculosCliente?: VinculosCliente;
    consultaCnpj?: ConsultaCnpj;
    consultaCep?: ConsultaCep;
    armazenamento: Armazenamento;
    gerador: GeradorPdf;
    contratos?: EstoqueEmContratos;
    vinculosModelo?: VinculosModelo;
    relogio?: Relogio;
    /** Front já compilado (`apps/web/dist`). Quando informado, a API também serve a interface (modo desktop/produção). */
    pastaWeb?: string;
    /** Versão do sistema exibida na tela. */
    versao?: string;
    /** Servidor de licenças (desktop): recuperação de senha e troca do e-mail por código. Sem ele, a recuperação fica indisponível. */
    servidorLicencas?: ServidorLicencas;
  },
): App {
  const fastify = Fastify({ logger: false });
  const relogio = opcoes.relogio ?? relogioDoSistema;
  const vinculosDocumentos = new VinculosDeDocumentos(db);
  const contratosEstoque = new ContratosEstoque(db, () => hojeIso(relogio));
  const usuariosRepo = new UsuariosRepositorio(db);
  const sessoes = new SessoesRepositorio(db, config.sessaoHoras * 3_600_000);
  const auth = new AuthServico(usuariosRepo, sessoes);
  const perfisRepo = new PerfisRepositorio(db);
  const usuarios = new UsuariosServico(usuariosRepo, sessoes, perfisRepo);

  fastify.register(cookie);

  fastify.addHook('onRequest', async (req) => {
    const chave = `${req.method} ${req.url.split('?')[0]}`;
    if (!req.url.startsWith('/api/') || ROTAS_PUBLICAS.has(chave)) return;

    const token = req.cookies[COOKIE_SESSAO];
    const usuario = token ? sessoes.usuarioDoToken(token) : undefined;
    if (!usuario) throw naoAutenticado();
    req.usuario = usuario;
    req.permissoes = new Set(usuariosRepo.acessoDo(usuario).permissoes);

    if (usuario.trocarSenha && !ROTAS_COM_TROCA_PENDENTE.has(chave)) {
      throw new ErroNegocio('Troque a senha provisória para continuar.', 403);
    }
  });

  fastify.setErrorHandler((erro, _req, reply) => {
    if (erro instanceof ErroNegocio) {
      return reply.code(erro.status).send({ erro: erro.message, campos: erro.campos });
    }
    const e = erro as { statusCode?: number };
    if (e.statusCode === 413) {
      return reply.code(413).send({ erro: 'O arquivo é grande demais para o limite configurado.' });
    }
    if (e.statusCode && e.statusCode < 500) {
      return reply.code(e.statusCode).send({ erro: 'Requisição inválida.' });
    }
    console.error('Erro não tratado na API:', erro);
    return reply.code(500).send({ erro: 'Erro interno. Tente novamente.' });
  });

  fastify.get('/api/versao', async () => ({ versao: opcoes.versao ?? 'dev', empresa: EMPRESA_DESENVOLVEDORA }));

  const pastaWeb = opcoes.pastaWeb;
  if (pastaWeb) fastify.register(fastifyStatic, { root: pastaWeb, wildcard: false });

  fastify.setNotFoundHandler((req, reply) => {
    // Rotas do front (React Router) caem no index.html; a API continua respondendo 404 em JSON.
    if (pastaWeb && req.method === 'GET' && !req.url.startsWith('/api/')) return reply.sendFile('index.html');
    return reply.code(404).send({ erro: 'Rota não encontrada.' });
  });

  rotasAuth(fastify, { auth, sessoes });
  rotasUsuarios(fastify, usuarios);
  rotasPerfis(fastify, new PerfisServico(db, relogio));
  rotasProdutos(
    fastify,
    new ProdutosServico(db, opcoes.vinculos ?? vinculosDocumentos, opcoes.armazenamento, relogio, opcoes.contratos ?? contratosEstoque),
    new FotosProdutoServico(db, opcoes.armazenamento),
  );

  rotasClientes(
    fastify,
    new ClientesServico(
      db,
      opcoes.consultaCnpj ?? new ConsultaCnpjComCache(new BrasilApiCnpj()),
      opcoes.vinculosCliente ?? vinculosDocumentos,
      new HistoricoDoCliente(db),
    ),
  );

  rotasCep(fastify, opcoes.consultaCep ?? criarConsultaCepPadrao());

  rotasOrcamentos(
    fastify,
    new OrcamentosServico(db, {
      gerador: opcoes.gerador,
      armazenamento: opcoes.armazenamento,
      contratos: opcoes.contratos ?? contratosEstoque,
      relogio,
    }),
  );

  rotasContratos(
    fastify,
    new ContratosServico(db, { gerador: opcoes.gerador, armazenamento: opcoes.armazenamento, relogio }),
    { anexoMaxBytes: config.anexoMaxBytes ?? 15 * 1024 * 1024 },
  );
  rotasDocumentos(fastify, new DocumentosServico(db, opcoes.armazenamento));
  const avisos = new AvisosServico(db, relogio);
  rotasAvisos(fastify, avisos);

  rotasInicio(fastify, new InicioServico(db, { relogio, contratos: opcoes.contratos ?? contratosEstoque }));

  // Backup e restauração precisam da pasta dos dados; sem ela (testes com banco em memória) as rotas não existem.
  let backup: BackupServico | undefined;
  if (config.dataDir) {
    backup = new BackupServico(db, {
      dataDir: config.dataDir,
      versao: opcoes.versao ?? 'dev',
      migracoesDoSistema: migracoesConhecidas(PASTA_MIGRATIONS),
      limiteEnvioBytes: 4 * 1024 ** 3,
      relogio,
    });
    rotasBackup(fastify, backup);
  }

  rotasConfiguracoes(fastify, new ConfiguracoesServico(db, relogio));
  rotasRecuperacao(fastify, new RecuperacaoServico(usuariosRepo, sessoes, opcoes.servidorLicencas));
  rotasEmpresa(fastify, new EmpresaServico(db, opcoes.armazenamento, relogio));
  const auditoria = new AuditoriaServico(db, relogio);
  rotasAuditoria(fastify, auditoria);
  registrarGanchoDeAuditoria(fastify, auditoria);

  rotasModelosContrato(
    fastify,
    new ModelosContratoServico(db, {
      gerador: opcoes.gerador,
      armazenamento: opcoes.armazenamento,
      vinculos: opcoes.vinculosModelo ?? vinculosDocumentos,
      relogio,
    }),
  );

  rotasAjuda(fastify, { db, gerador: opcoes.gerador, armazenamento: opcoes.armazenamento, versao: opcoes.versao ?? 'dev', relogio });

  fastify.addHook('onClose', async () => {
    await opcoes.gerador.fechar();
  });

  return { fastify, db, usuariosRepo, sessoesRepo: sessoes, avisos, backup };
}
