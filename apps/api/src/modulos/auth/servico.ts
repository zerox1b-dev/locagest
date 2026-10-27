import type { LoginInput, TrocarSenhaInput, UsuarioDto } from '@locagest/shared';
import type { UsuarioRow } from '../../db/schema';
import { ErroNegocio } from '../../erros';
import type { UsuariosRepositorio } from '../usuarios/repositorio';
import { paraDto } from '../usuarios/servico';
import { conferirSenha, gerarHash } from './senha';
import type { SessoesRepositorio } from './sessoes';

export const MAX_TENTATIVAS = 5;
export const BLOQUEIO_MINUTOS = 15;

const MSG_INVALIDO = 'Login ou senha incorretos.';

export class AuthServico {
  private hashFalso?: string;

  constructor(
    private readonly usuarios: UsuariosRepositorio,
    private readonly sessoes: SessoesRepositorio,
  ) {}

  async entrar(entrada: LoginInput): Promise<{ usuario: UsuarioDto; token: string; expiraEm: Date }> {
    const usuario = this.usuarios.porLogin(entrada.login);

    if (!usuario) {
      // Gasta o mesmo tempo de uma conferência real, para não revelar se o login existe.
      this.hashFalso ??= await gerarHash('senha-falsa');
      await conferirSenha(this.hashFalso, entrada.senha);
      throw new ErroNegocio(MSG_INVALIDO, 401);
    }

    const agora = new Date();
    if (usuario.bloqueadoAte && usuario.bloqueadoAte > agora.toISOString()) {
      const minutos = Math.ceil((new Date(usuario.bloqueadoAte).getTime() - agora.getTime()) / 60000);
      throw new ErroNegocio(
        `Muitas tentativas incorretas. Tente de novo em ${minutos} minuto${minutos === 1 ? '' : 's'}.`,
        429,
      );
    }

    if (!(await conferirSenha(usuario.senhaHash, entrada.senha))) {
      this.registrarFalha(usuario);
      throw new ErroNegocio(MSG_INVALIDO, 401);
    }

    if (!usuario.ativo) {
      throw new ErroNegocio('Este usuário está desativado. Procure o administrador.', 403);
    }

    const atualizado = this.usuarios.atualizar(usuario.id, {
      tentativasFalhas: 0,
      bloqueadoAte: null,
      ultimoAcessoEm: agora.toISOString(),
    });
    const { token, expiraEm } = this.sessoes.criar(usuario.id, entrada.manterConectado);
    return { usuario: this.dtoDe(atualizado ?? usuario), token, expiraEm };
  }

  async trocarSenha(usuarioId: number, entrada: TrocarSenhaInput): Promise<UsuarioDto> {
    const usuario = this.usuarios.porId(usuarioId);
    if (!usuario || !(await conferirSenha(usuario.senhaHash, entrada.senhaAtual))) {
      throw new ErroNegocio('A senha atual está incorreta.', 400, {
        senhaAtual: 'A senha atual está incorreta.',
      });
    }
    if (await conferirSenha(usuario.senhaHash, entrada.novaSenha)) {
      throw new ErroNegocio('A nova senha precisa ser diferente da atual.', 400, {
        novaSenha: 'Escolha uma senha diferente da atual.',
      });
    }
    const atualizado = this.usuarios.atualizar(usuarioId, {
      senhaHash: await gerarHash(entrada.novaSenha),
      trocarSenha: false,
    });
    return this.dtoDe(atualizado ?? usuario);
  }

  /** O usuário como a tela recebe: com o perfil de acesso e as permissões dele. */
  dtoDe(usuario: UsuarioRow): UsuarioDto {
    return paraDto(usuario, this.usuarios.acessoDo(usuario));
  }

  private registrarFalha(usuario: UsuarioRow): void {
    const tentativas = usuario.tentativasFalhas + 1;
    if (tentativas >= MAX_TENTATIVAS) {
      const ate = new Date(Date.now() + BLOQUEIO_MINUTOS * 60000).toISOString();
      this.usuarios.atualizar(usuario.id, { tentativasFalhas: 0, bloqueadoAte: ate });
    } else {
      this.usuarios.atualizar(usuario.id, { tentativasFalhas: tentativas });
    }
  }
}
