import type {
  CriarUsuarioInput,
  EditarUsuarioInput,
  Permissao,
  RedefinirSenhaInput,
  UsuarioDto,
} from '@locagest/shared';
import type { PerfilAcessoRow, UsuarioRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { gerarHash } from '../auth/senha';
import type { SessoesRepositorio } from '../auth/sessoes';
import type { PerfisRepositorio } from '../perfis/repositorio';
import type { UsuariosRepositorio } from './repositorio';

/** O perfil de acesso e as permissões de quem a conta é (ver `UsuariosRepositorio.acessoDo`). */
export interface AcessoDoUsuario {
  perfilAcesso: PerfilAcessoRow | undefined;
  permissoes: Permissao[];
}

export function paraDto(u: UsuarioRow, acesso: AcessoDoUsuario): UsuarioDto {
  return {
    id: u.id,
    nome: u.nome,
    login: u.login,
    perfil: u.perfil,
    perfilAcessoId: acesso.perfilAcesso?.id ?? null,
    perfilAcesso: acesso.perfilAcesso?.nome ?? null,
    permissoes: acesso.permissoes,
    email: u.email,
    ativo: u.ativo,
    trocarSenha: u.trocarSenha,
    ultimoAcessoEm: u.ultimoAcessoEm,
    criadoEm: u.criadoEm,
  };
}

export class UsuariosServico {
  constructor(
    private readonly repo: UsuariosRepositorio,
    private readonly sessoes: SessoesRepositorio,
    private readonly perfis: PerfisRepositorio,
  ) {}

  private dto(u: UsuarioRow): UsuarioDto {
    return paraDto(u, this.repo.acessoDo(u));
  }

  listar(): UsuarioDto[] {
    return this.repo.listar().map((u) => this.dto(u));
  }

  /**
   * Quem tem só a permissão "gerenciar usuários" (não é administrador) mexe apenas em usuários comuns: não cria nem edita administradores
   * e não dá o perfil de administrador a ninguém. Perfis de acesso são sempre do administrador.
   */
  private conferirAlcance(ator: UsuarioRow | undefined, alvo: { perfil: 'admin' | 'usuario' }): void {
    if (ator && ator.perfil !== 'admin' && alvo.perfil === 'admin') {
      throw new ErroNegocio('Só um administrador mexe em administradores.', 403);
    }
  }

  /** Administrador não tem perfil de acesso; usuário comum precisa de um que exista (sem escolha, vale o padrão). */
  private perfilDeAcesso(perfil: 'admin' | 'usuario', escolhido: number | null | undefined): number | null {
    if (perfil === 'admin') return null;
    const id = escolhido ?? this.perfis.padrao()?.id;
    if (id === undefined || !this.perfis.porId(id)) {
      throw new ErroNegocio('Escolha o perfil de acesso do usuário.', 400, { perfilAcessoId: 'Escolha o perfil de acesso.' });
    }
    return id;
  }

  async criar(entrada: CriarUsuarioInput, ator?: UsuarioRow): Promise<UsuarioDto> {
    this.conferirAlcance(ator, entrada);
    if (this.repo.porLogin(entrada.login)) {
      throw new ErroNegocio('Já existe um usuário com esse login.', 409, {
        login: 'Esse login já está em uso.',
      });
    }
    const agora = new Date().toISOString();
    const criado = this.repo.criar({
      nome: entrada.nome,
      login: entrada.login,
      perfil: entrada.perfil,
      perfilAcessoId: this.perfilDeAcesso(entrada.perfil, entrada.perfilAcessoId),
      email: entrada.email,
      senhaHash: await gerarHash(entrada.senhaProvisoria),
      trocarSenha: true,
      criadoEm: agora,
      atualizadoEm: agora,
    });
    return this.dto(criado);
  }

  editar(id: number, entrada: EditarUsuarioInput, quemEditaId: number, ator?: UsuarioRow): UsuarioDto {
    const atual = this.repo.porId(id);
    if (!atual) throw naoEncontrado('Usuário');
    this.conferirAlcance(ator, atual);
    this.conferirAlcance(ator, entrada);

    const deixaDeSerAdminAtivo =
      atual.perfil === 'admin' && atual.ativo && (entrada.perfil !== 'admin' || !entrada.ativo);
    if (deixaDeSerAdminAtivo && this.repo.adminsAtivos(id) === 0) {
      throw new ErroNegocio('Precisa existir pelo menos um administrador ativo.', 409);
    }
    if (id === quemEditaId && !entrada.ativo) {
      throw new ErroNegocio('Você não pode desativar o próprio usuário.', 409);
    }

    const atualizado = this.repo.atualizar(id, {
      nome: entrada.nome,
      perfil: entrada.perfil,
      perfilAcessoId: this.perfilDeAcesso(entrada.perfil, entrada.perfilAcessoId),
      email: entrada.email,
      ativo: entrada.ativo,
    });
    if (!atualizado) throw naoEncontrado('Usuário');
    if (!entrada.ativo || entrada.perfil !== atual.perfil) this.sessoes.encerrarTodasDoUsuario(id);
    return this.dto(atualizado);
  }

  async redefinirSenha(id: number, entrada: RedefinirSenhaInput, ator?: UsuarioRow): Promise<void> {
    const alvo = this.repo.porId(id);
    if (!alvo) throw naoEncontrado('Usuário');
    this.conferirAlcance(ator, alvo);
    this.repo.atualizar(id, {
      senhaHash: await gerarHash(entrada.senhaProvisoria),
      trocarSenha: true,
      tentativasFalhas: 0,
      bloqueadoAte: null,
    });
    this.sessoes.encerrarTodasDoUsuario(id);
  }
}
