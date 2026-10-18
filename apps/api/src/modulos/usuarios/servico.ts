import type {
  CriarUsuarioInput,
  EditarUsuarioInput,
  RedefinirSenhaInput,
  UsuarioDto,
} from '@locagest/shared';
import type { UsuarioRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { gerarHash } from '../auth/senha';
import type { SessoesRepositorio } from '../auth/sessoes';
import type { UsuariosRepositorio } from './repositorio';

export function paraDto(u: UsuarioRow): UsuarioDto {
  return {
    id: u.id,
    nome: u.nome,
    login: u.login,
    perfil: u.perfil,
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
  ) {}

  listar(): UsuarioDto[] {
    return this.repo.listar().map(paraDto);
  }

  async criar(entrada: CriarUsuarioInput): Promise<UsuarioDto> {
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
      email: entrada.email,
      senhaHash: await gerarHash(entrada.senhaProvisoria),
      trocarSenha: true,
      criadoEm: agora,
      atualizadoEm: agora,
    });
    return paraDto(criado);
  }

  editar(id: number, entrada: EditarUsuarioInput, quemEditaId: number): UsuarioDto {
    const atual = this.repo.porId(id);
    if (!atual) throw naoEncontrado('Usuário');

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
      email: entrada.email,
      ativo: entrada.ativo,
    });
    if (!atualizado) throw naoEncontrado('Usuário');
    if (!entrada.ativo || entrada.perfil !== atual.perfil) this.sessoes.encerrarTodasDoUsuario(id);
    return paraDto(atualizado);
  }

  async redefinirSenha(id: number, entrada: RedefinirSenhaInput): Promise<void> {
    if (!this.repo.porId(id)) throw naoEncontrado('Usuário');
    this.repo.atualizar(id, {
      senhaHash: await gerarHash(entrada.senhaProvisoria),
      trocarSenha: true,
      tentativasFalhas: 0,
      bloqueadoAte: null,
    });
    this.sessoes.encerrarTodasDoUsuario(id);
  }
}
