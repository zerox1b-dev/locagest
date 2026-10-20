// Regras do administrador criado na primeira abertura (as mesmas que a API aplica ao ler o admin-inicial.txt).

/** Confere o pedido da tela de boas-vindas. Devolve `{ erro }` ou `{ login, senha, email }` já normalizados. */
export function validarContaInicial(pedido) {
  const login = String(pedido?.login ?? '').trim().toLowerCase();
  const senha = String(pedido?.senha ?? '');
  const email = String(pedido?.email ?? '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(login)) return { erro: 'O login deve ter de 3 a 40 caracteres: letras, números, ponto, hífen ou sublinhado.' };
  if (senha.length < 8 || senha.length > 128) return { erro: 'A senha precisa ter de 8 a 128 caracteres.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { erro: 'Informe um e-mail válido.' };
  return { login, senha, email };
}

/** Texto do admin-inicial.txt: login, senha e e-mail, um por linha. */
export const textoDaContaInicial = ({ login, senha, email }) => `${login}\n${senha}\n${email}\n`;
