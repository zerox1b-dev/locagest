// Login automático depois da primeira configuração: o administrador acabou de criar a conta na tela de boas-vindas, então o sistema
// já abre com ele logado. A senha fica só na memória do processo principal, apenas até a abertura do sistema; nada vai para disco.

/** Nome do cookie de sessão da API (apps/api/src/modulos/auth/rotas.ts). */
export const COOKIE_SESSAO = 'locagest_sessao';

/** Extrai o cookie de sessão de uma lista de cabeçalhos Set-Cookie. Devolve `{ name, value, expirationDate? }` ou null. */
export function cookieDeSessao(setCookies) {
  for (const linha of setCookies ?? []) {
    const partes = String(linha).split(';').map((p) => p.trim());
    const [nome, ...resto] = partes[0].split('=');
    if (nome !== COOKIE_SESSAO) continue;
    const valor = resto.join('=');
    if (!valor) return null;
    const expira = partes.find((p) => p.toLowerCase().startsWith('expires='));
    const data = expira ? Date.parse(expira.slice('expires='.length)) : NaN;
    return { name: nome, value: valor, ...(Number.isFinite(data) ? { expirationDate: Math.floor(data / 1000) } : {}) };
  }
  return null;
}

/**
 * Entra na API com o login e a senha informados e devolve o cookie da sessão (para colocar na janela do sistema).
 * Qualquer falha devolve null: o sistema simplesmente abre na tela de login.
 */
export async function entrarAutomaticamente(url, credenciais, busca = fetch) {
  try {
    const resposta = await busca(`${url}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login: credenciais.login, senha: credenciais.senha }),
    });
    if (!resposta.ok) return null;
    return cookieDeSessao(resposta.headers.getSetCookie?.() ?? []);
  } catch {
    return null;
  }
}
