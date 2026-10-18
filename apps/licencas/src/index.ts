import {
  emailDeAvisoDeTroca,
  emailDeConfirmacaoDeTroca,
  emailDeRecuperacao,
  enviarEmail,
  type ConfigEmail,
} from './email';
import { assinarToken, emailValido, gerarCodigo, hashDaChave, hashDoCodigo, mascararEmail, normalizarChave, verificarToken } from './nucleo';

export interface Env extends ConfigEmail {
  DB: D1Database;
  /** Chave privada Ed25519 (PKCS8, base64). Segredo do Worker. */
  CHAVE_PRIVADA: string;
  /** Chave pública correspondente (SPKI, base64), a mesma embutida no aplicativo. Não é segredo. */
  CHAVE_PUBLICA: string;
}

/** Pedidos por endereço IP, por hora (todas as rotas). Passou disso, espera a próxima hora. */
const LIMITE_TENTATIVAS_POR_HORA = 30;
/** Códigos por e-mail enviados por licença, por hora. */
const LIMITE_CODIGOS_POR_HORA = 5;
const VALIDADE_CODIGO_MINUTOS = 15;
const TENTATIVAS_POR_CODIGO = 5;

const MSG_CHAVE_INVALIDA = 'Chave de licença inválida ou desativada.';

interface LicencaRow {
  id: string;
  max_maquinas: number;
  status: string;
  email: string | null;
}

type TipoCodigo = 'recuperacao' | 'troca_email';

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}

function erro(status: number, codigo: string, mensagem: string, extra: Record<string, unknown> = {}): Response {
  return json({ codigo, erro: mensagem, ...extra }, status);
}

async function excedeuTentativas(db: D1Database, ip: string): Promise<boolean> {
  const janela = Math.floor(Date.now() / 3_600_000);
  const linha = await db
    .prepare('INSERT INTO tentativas (ip, janela, n) VALUES (?1, ?2, 1) ON CONFLICT (ip, janela) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(ip, janela)
    .first<{ n: number }>();
  // Limpeza das janelas antigas, só de vez em quando para não pesar em toda chamada.
  if (Math.random() < 0.02) await db.prepare('DELETE FROM tentativas WHERE janela < ?1').bind(janela - 24).run();
  return (linha?.n ?? 1) > LIMITE_TENTATIVAS_POR_HORA;
}

/** Corpo JSON como objeto, ou `null` se vier algo que não seja. */
async function lerObjeto(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const corpo = await req.json();
    return typeof corpo === 'object' && corpo !== null && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const texto = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null);

// ---------------------------------------------------------------------------------------------
// Ativação
// ---------------------------------------------------------------------------------------------

interface PedidoAtivacao {
  chave: string;
  maquina: string;
  nome: string;
  email?: string;
  substituir?: string;
}

function lerPedidoAtivacao(c: Record<string, unknown>): PedidoAtivacao | string {
  const chave = texto(c.chave, 40);
  if (chave === null) return 'Informe a chave de licença.';
  if (typeof c.maquina !== 'string' || !/^[0-9a-f]{64}$/.test(c.maquina)) return 'Identificação do computador inválida.';
  const nome = typeof c.nome === 'string' ? c.nome.trim() : '';
  if (nome.length < 1 || nome.length > 60) return 'Informe um nome para o computador (até 60 caracteres).';
  if (c.substituir !== undefined && texto(c.substituir, 64) === null) return 'Requisição inválida.';
  let email: string | undefined;
  if (c.email !== undefined && c.email !== null && c.email !== '') {
    email = typeof c.email === 'string' ? c.email.trim().toLowerCase() : '';
    if (!emailValido(email)) return 'Informe um e-mail válido.';
  }
  return { chave, maquina: c.maquina, nome, email, substituir: c.substituir as string | undefined };
}

async function ativar(corpo: Record<string, unknown>, env: Env): Promise<Response> {
  const pedido = lerPedidoAtivacao(corpo);
  if (typeof pedido === 'string') return erro(400, 'REQUISICAO_INVALIDA', pedido);

  const chave = normalizarChave(pedido.chave);
  if (!chave) return erro(403, 'CHAVE_INVALIDA', MSG_CHAVE_INVALIDA);
  const licenca = await env.DB.prepare('SELECT id, max_maquinas, status, email FROM licencas WHERE chave_hash = ?1')
    .bind(await hashDaChave(chave))
    .first<LicencaRow>();
  // Mesma resposta para chave que não existe e chave revogada: não revela o que existe.
  if (!licenca || licenca.status !== 'ativa') return erro(403, 'CHAVE_INVALIDA', MSG_CHAVE_INVALIDA);

  const agora = new Date().toISOString();
  const emitir = async (): Promise<Response> => {
    // O e-mail da primeira ativação fica vinculado à chave; as seguintes não o alteram (a troca é pelas Configurações).
    let emailVinculado = licenca.email;
    if (emailVinculado === null && pedido.email) {
      const r = await env.DB.prepare('UPDATE licencas SET email = ?1 WHERE id = ?2 AND email IS NULL').bind(pedido.email, licenca.id).run();
      emailVinculado = r.meta.changes === 1 ? pedido.email : ((await env.DB.prepare('SELECT email FROM licencas WHERE id = ?1').bind(licenca.id).first<{ email: string | null }>())?.email ?? null);
    }
    return json({
      token: await assinarToken({ v: 1, lic: licenca.id, maq: pedido.maquina, nome: pedido.nome, em: agora }, env.CHAVE_PRIVADA),
      email: emailVinculado ? mascararEmail(emailVinculado) : null,
    });
  };

  // Reinstalação no mesmo computador: reaproveita a vaga, só atualiza o nome.
  const existente = await env.DB.prepare('SELECT id FROM ativacoes WHERE licenca_id = ?1 AND maquina = ?2')
    .bind(licenca.id, pedido.maquina)
    .first<{ id: string }>();
  if (existente) {
    await env.DB.prepare('UPDATE ativacoes SET nome = ?1 WHERE id = ?2').bind(pedido.nome, existente.id).run();
    return emitir();
  }

  // O INSERT só acontece se ainda houver vaga; é uma instrução única, então duas instalações
  // simultâneas não passam do limite. Para trocar de computador, o DELETE vai na mesma transação.
  const inserir = env.DB.prepare(
    `INSERT INTO ativacoes (id, licenca_id, maquina, nome, ativada_em)
     SELECT ?1, ?2, ?3, ?4, ?5
     WHERE (SELECT COUNT(*) FROM ativacoes WHERE licenca_id = ?2) < ?6`,
  ).bind(crypto.randomUUID(), licenca.id, pedido.maquina, pedido.nome, agora, licenca.max_maquinas);

  const resultados = pedido.substituir
    ? await env.DB.batch([env.DB.prepare('DELETE FROM ativacoes WHERE id = ?1 AND licenca_id = ?2').bind(pedido.substituir, licenca.id), inserir])
    : await env.DB.batch([inserir]);

  if (resultados[resultados.length - 1]!.meta.changes === 0) {
    const { results } = await env.DB.prepare('SELECT id, nome, ativada_em FROM ativacoes WHERE licenca_id = ?1 ORDER BY ativada_em')
      .bind(licenca.id)
      .all<{ id: string; nome: string; ativada_em: string }>();
    return erro(409, 'LIMITE', `Esta chave já está em uso em ${licenca.max_maquinas} computadores. Escolha qual deseja remover.`, {
      maximo: licenca.max_maquinas,
      maquinas: results.map((m) => ({ id: m.id, nome: m.nome, ativadaEm: m.ativada_em })),
    });
  }
  return emitir();
}

// ---------------------------------------------------------------------------------------------
// Rotas que exigem uma instalação já ativada (token assinado) e usam o e-mail vinculado
// ---------------------------------------------------------------------------------------------

/** Confere o token e se este computador ainda está vinculado à licença. Devolve a licença ou a resposta de erro. */
async function autenticarInstalacao(env: Env, token: unknown): Promise<LicencaRow | Response> {
  const dados = typeof token === 'string' && token.length < 2000 ? await verificarToken(token, env.CHAVE_PUBLICA) : null;
  if (!dados) return erro(403, 'TOKEN_INVALIDO', 'Esta instalação não está ativada. Ative o sistema com a chave de licença.');
  const licenca = await env.DB.prepare(
    `SELECT l.id, l.max_maquinas, l.status, l.email FROM licencas l
     JOIN ativacoes a ON a.licenca_id = l.id AND a.maquina = ?2
     WHERE l.id = ?1`,
  )
    .bind(dados.lic, dados.maq)
    .first<LicencaRow>();
  if (!licenca || licenca.status !== 'ativa') {
    return erro(403, 'TOKEN_INVALIDO', 'Este computador não está mais vinculado à licença. Ative o sistema de novo.');
  }
  return licenca;
}

/** Cria o código, grava só o hash e envia ao `destino`. Devolve `null` se tudo certo, ou a resposta de erro. */
async function enviarCodigo(env: Env, licenca: LicencaRow, tipo: TipoCodigo, destino: string): Promise<Response | null> {
  const desde = new Date(Date.now() - 3_600_000).toISOString();
  const enviados = await env.DB.prepare('SELECT COUNT(*) AS n FROM codigos WHERE licenca_id = ?1 AND criado_em > ?2')
    .bind(licenca.id, desde)
    .first<{ n: number }>();
  if ((enviados?.n ?? 0) >= LIMITE_CODIGOS_POR_HORA) {
    return erro(429, 'MUITOS_CODIGOS', 'Muitos códigos pedidos. Aguarde um pouco e tente de novo.');
  }

  const id = crypto.randomUUID();
  const codigo = gerarCodigo();
  const agora = new Date();
  await env.DB.prepare(
    'INSERT INTO codigos (id, licenca_id, tipo, codigo_hash, email_destino, expira_em, criado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)',
  )
    .bind(
      id,
      licenca.id,
      tipo,
      await hashDoCodigo(id, codigo),
      destino,
      new Date(agora.getTime() + VALIDADE_CODIGO_MINUTOS * 60_000).toISOString(),
      agora.toISOString(),
    )
    .run();

  const conteudo = tipo === 'recuperacao' ? emailDeRecuperacao(codigo, VALIDADE_CODIGO_MINUTOS) : emailDeConfirmacaoDeTroca(codigo, VALIDADE_CODIGO_MINUTOS);
  if (!(await enviarEmail(env, { para: destino, ...conteudo }))) {
    await env.DB.prepare('DELETE FROM codigos WHERE id = ?1').bind(id).run();
    return erro(502, 'EMAIL_NAO_ENVIADO', 'Não foi possível enviar o e-mail agora. Tente novamente em instantes.');
  }
  return null;
}

/** Confere o código mais recente ainda válido. Devolve o e-mail de destino dele, ou a resposta de erro. */
async function conferirCodigo(env: Env, licencaId: string, tipo: TipoCodigo, codigo: unknown): Promise<string | Response> {
  const digitado = typeof codigo === 'string' ? codigo.replace(/\s/g, '') : '';
  if (!/^\d{6}$/.test(digitado)) return erro(400, 'CODIGO_INVALIDO', 'Informe o código de 6 dígitos enviado por e-mail.');

  const linha = await env.DB.prepare(
    `SELECT id, codigo_hash, email_destino, expira_em FROM codigos
     WHERE licenca_id = ?1 AND tipo = ?2 AND usado = 0 ORDER BY criado_em DESC LIMIT 1`,
  )
    .bind(licencaId, tipo)
    .first<{ id: string; codigo_hash: string; email_destino: string; expira_em: string }>();
  if (!linha || linha.expira_em < new Date().toISOString()) {
    return erro(410, 'CODIGO_EXPIRADO', 'O código expirou ou não existe. Peça um novo.');
  }

  // Conta a tentativa antes de comparar; passou do limite, o código morre e é preciso pedir outro.
  const conta = await env.DB.prepare('UPDATE codigos SET tentativas = tentativas + 1 WHERE id = ?1 AND usado = 0 AND tentativas < ?2')
    .bind(linha.id, TENTATIVAS_POR_CODIGO)
    .run();
  if (conta.meta.changes === 0) return erro(410, 'CODIGO_EXPIRADO', 'Muitas tentativas com este código. Peça um novo.');

  if ((await hashDoCodigo(linha.id, digitado)) !== linha.codigo_hash) return erro(403, 'CODIGO_INCORRETO', 'Código incorreto.');

  // Uso único: dois pedidos simultâneos com o código certo não passam os dois.
  const usado = await env.DB.prepare('UPDATE codigos SET usado = 1 WHERE id = ?1 AND usado = 0').bind(linha.id).run();
  if (usado.meta.changes === 0) return erro(410, 'CODIGO_EXPIRADO', 'O código já foi usado. Peça um novo.');
  return linha.email_destino;
}

async function recuperarSolicitar(corpo: Record<string, unknown>, env: Env): Promise<Response> {
  const licenca = await autenticarInstalacao(env, corpo.token);
  if (licenca instanceof Response) return licenca;
  if (!licenca.email) return erro(409, 'SEM_EMAIL', 'Esta licença não tem e-mail vinculado. Fale com o suporte.');
  // O app pode pedir o código para o e-mail de um usuário (cadastrado no sistema); sem isso, vai para o e-mail da licença.
  const pedido = typeof corpo.email === 'string' ? corpo.email.trim().toLowerCase() : '';
  if (pedido && !emailValido(pedido)) return erro(400, 'REQUISICAO_INVALIDA', 'E-mail inválido.');
  const destino = pedido || licenca.email;
  const falha = await enviarCodigo(env, licenca, 'recuperacao', destino);
  return falha ?? json({ email: mascararEmail(destino), validadeMinutos: VALIDADE_CODIGO_MINUTOS });
}

async function recuperarConfirmar(corpo: Record<string, unknown>, env: Env): Promise<Response> {
  const licenca = await autenticarInstalacao(env, corpo.token);
  if (licenca instanceof Response) return licenca;
  const r = await conferirCodigo(env, licenca.id, 'recuperacao', corpo.codigo);
  return r instanceof Response ? r : json({ ok: true, email: r });
}

/** E-mail vinculado à licença (a fonte da verdade); quem pede é uma instalação ativada, com o token. */
async function emailAtual(corpo: Record<string, unknown>, env: Env): Promise<Response> {
  const licenca = await autenticarInstalacao(env, corpo.token);
  if (licenca instanceof Response) return licenca;
  return json({ email: licenca.email });
}

async function emailSolicitar(corpo: Record<string, unknown>, env: Env): Promise<Response> {
  const licenca = await autenticarInstalacao(env, corpo.token);
  if (licenca instanceof Response) return licenca;
  const novo = typeof corpo.email === 'string' ? corpo.email.trim().toLowerCase() : '';
  if (!emailValido(novo)) return erro(400, 'REQUISICAO_INVALIDA', 'Informe um e-mail válido.');
  if (novo === licenca.email) return erro(400, 'REQUISICAO_INVALIDA', 'Este já é o e-mail vinculado.');
  const falha = await enviarCodigo(env, licenca, 'troca_email', novo);
  if (falha) return falha;
  // Aviso ao e-mail atual, para quem já o usa saber que alguém pediu a troca (falha aqui não impede o fluxo).
  if (licenca.email) await enviarEmail(env, { para: licenca.email, ...emailDeAvisoDeTroca(mascararEmail(novo)) });
  return json({ email: mascararEmail(novo), validadeMinutos: VALIDADE_CODIGO_MINUTOS });
}

async function emailConfirmar(corpo: Record<string, unknown>, env: Env): Promise<Response> {
  const licenca = await autenticarInstalacao(env, corpo.token);
  if (licenca instanceof Response) return licenca;
  const r = await conferirCodigo(env, licenca.id, 'troca_email', corpo.codigo);
  if (r instanceof Response) return r;
  await env.DB.prepare('UPDATE licencas SET email = ?1 WHERE id = ?2').bind(r, licenca.id).run();
  return json({ email: r });
}

/** Libera a vaga deste computador (botão "Desativar" do app). Vale o token assinado; repetir o pedido não dá erro. */
async function desativar(corpo: Record<string, unknown>, env: Env): Promise<Response> {
  const dados = typeof corpo.token === 'string' && corpo.token.length < 2000 ? await verificarToken(corpo.token, env.CHAVE_PUBLICA) : null;
  if (!dados) return erro(403, 'TOKEN_INVALIDO', 'Esta instalação não está ativada.');
  await env.DB.prepare('DELETE FROM ativacoes WHERE licenca_id = ?1 AND maquina = ?2').bind(dados.lic, dados.maq).run();
  return json({ ok: true });
}

const ROTAS: Record<string, (corpo: Record<string, unknown>, env: Env) => Promise<Response>> = {
  '/ativar': ativar,
  '/desativar': desativar,
  '/recuperar/solicitar': recuperarSolicitar,
  '/recuperar/confirmar': recuperarConfirmar,
  '/email/atual': emailAtual,
  '/email/solicitar': emailSolicitar,
  '/email/confirmar': emailConfirmar,
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    const rota = ROTAS[pathname];
    if (!rota || req.method !== 'POST') return erro(404, 'NAO_ENCONTRADO', 'Rota não encontrada.');
    try {
      if (await excedeuTentativas(env.DB, req.headers.get('cf-connecting-ip') ?? 'desconhecido')) {
        return erro(429, 'MUITAS_TENTATIVAS', 'Muitas tentativas. Aguarde um pouco e tente de novo.');
      }
      const corpo = await lerObjeto(req);
      if (!corpo) return erro(400, 'REQUISICAO_INVALIDA', 'Requisição inválida.');
      return await rota(corpo, env);
    } catch (e) {
      console.error('Falha no servidor de licenças:', e);
      return erro(500, 'ERRO_INTERNO', 'Erro interno. Tente novamente em instantes.');
    }
  },
} satisfies ExportedHandler<Env>;
