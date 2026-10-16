import { assinarToken, hashDaChave, normalizarChave } from './nucleo';

export interface Env {
  DB: D1Database;
  /** Chave privada Ed25519 (PKCS8, base64). Segredo do Worker. */
  CHAVE_PRIVADA: string;
}

/** Tentativas de ativação por endereço IP, por hora. Passou disso, espera a próxima hora. */
const LIMITE_TENTATIVAS_POR_HORA = 30;

const MSG_CHAVE_INVALIDA = 'Chave de licença inválida ou desativada.';

interface LicencaRow {
  id: string;
  max_maquinas: number;
  status: string;
}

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

interface PedidoAtivacao {
  chave: string;
  maquina: string;
  nome: string;
  substituir?: string;
}

function lerPedido(corpo: unknown): PedidoAtivacao | string {
  if (typeof corpo !== 'object' || corpo === null) return 'Requisição inválida.';
  const c = corpo as Record<string, unknown>;
  if (typeof c.chave !== 'string' || c.chave.length > 40) return 'Informe a chave de licença.';
  if (typeof c.maquina !== 'string' || !/^[0-9a-f]{64}$/.test(c.maquina)) return 'Identificação do computador inválida.';
  const nome = typeof c.nome === 'string' ? c.nome.trim() : '';
  if (nome.length < 1 || nome.length > 60) return 'Informe um nome para o computador (até 60 caracteres).';
  if (c.substituir !== undefined && (typeof c.substituir !== 'string' || c.substituir.length > 64)) return 'Requisição inválida.';
  return { chave: c.chave, maquina: c.maquina, nome, substituir: c.substituir as string | undefined };
}

async function ativar(req: Request, env: Env): Promise<Response> {
  const ip = req.headers.get('cf-connecting-ip') ?? 'desconhecido';
  if (await excedeuTentativas(env.DB, ip)) {
    return erro(429, 'MUITAS_TENTATIVAS', 'Muitas tentativas. Aguarde um pouco e tente de novo.');
  }

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return erro(400, 'REQUISICAO_INVALIDA', 'Requisição inválida.');
  }
  const pedido = lerPedido(corpo);
  if (typeof pedido === 'string') return erro(400, 'REQUISICAO_INVALIDA', pedido);

  const chave = normalizarChave(pedido.chave);
  if (!chave) return erro(403, 'CHAVE_INVALIDA', MSG_CHAVE_INVALIDA);
  const licenca = await env.DB.prepare('SELECT id, max_maquinas, status FROM licencas WHERE chave_hash = ?1')
    .bind(await hashDaChave(chave))
    .first<LicencaRow>();
  // Mesma resposta para chave que não existe e chave revogada: não revela o que existe.
  if (!licenca || licenca.status !== 'ativa') return erro(403, 'CHAVE_INVALIDA', MSG_CHAVE_INVALIDA);

  const agora = new Date().toISOString();
  const emitir = async (): Promise<Response> =>
    json({ token: await assinarToken({ v: 1, lic: licenca.id, maq: pedido.maquina, nome: pedido.nome, em: agora }, env.CHAVE_PRIVADA) });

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

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    try {
      if (req.method === 'POST' && pathname === '/ativar') return await ativar(req, env);
      return erro(404, 'NAO_ENCONTRADO', 'Rota não encontrada.');
    } catch (e) {
      console.error('Falha na ativação:', e);
      return erro(500, 'ERRO_INTERNO', 'Erro interno. Tente novamente em instantes.');
    }
  },
} satisfies ExportedHandler<Env>;
