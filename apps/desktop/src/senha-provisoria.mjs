/**
 * A API escreve no terminal a linha "senha provisória: XXXX" ao criar o administrador padrão. O app captura essa
 * linha para mostrar a senha ao usuário na primeira abertura. Devolve a senha, ou `undefined` se a linha for outra.
 */
export function lerSenhaProvisoria(linha) {
  return /senha provisória: (\S+)/.exec(linha)?.[1];
}
