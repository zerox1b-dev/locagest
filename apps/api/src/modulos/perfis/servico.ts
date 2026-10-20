import type { PerfilAcessoDto, Permissao, SalvarPerfilAcessoInput } from '@locagest/shared';
import { CHAVES_PERMISSAO } from '@locagest/shared';
import type { Db } from '../../db/conexao';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { relogioDoSistema, type Relogio } from '../sistema/relogio';
import { PerfisRepositorio, type PerfilComPermissoes } from './repositorio';

const validas = new Set<string>(CHAVES_PERMISSAO);

export function paraDtoDoPerfil(p: PerfilComPermissoes): PerfilAcessoDto {
  return {
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    padrao: p.padrao,
    // Permissão que não existe mais no catálogo (versão antiga gravada) é ignorada.
    permissoes: CHAVES_PERMISSAO.filter((c) => p.permissoes.includes(c) && validas.has(c)) as Permissao[],
    usuarios: p.usuarios,
  };
}

/** Perfis de acesso: o administrador cria, edita e exclui; só o administrador de verdade chega aqui (ver as rotas). */
export class PerfisServico {
  private readonly relogio: Relogio;

  constructor(
    private readonly db: Db,
    relogio?: Relogio,
  ) {
    this.relogio = relogio ?? relogioDoSistema;
  }

  private get repo() {
    return new PerfisRepositorio(this.db);
  }

  listar(): PerfilAcessoDto[] {
    return this.repo.listar().map(paraDtoDoPerfil);
  }

  private conferirNome(nome: string, ignorarId?: number): void {
    if (this.repo.nomeEmUso(nome, ignorarId)) {
      throw new ErroNegocio('Já existe um perfil com esse nome.', 409, { nome: 'Já existe um perfil com esse nome.' });
    }
  }

  criar(entrada: SalvarPerfilAcessoInput): PerfilAcessoDto {
    this.conferirNome(entrada.nome);
    const agora = this.relogio().toISOString();
    return paraDtoDoPerfil(this.db.transaction((tx) => new PerfisRepositorio(tx).criar(entrada, entrada.permissoes, agora)));
  }

  editar(id: number, entrada: SalvarPerfilAcessoInput): PerfilAcessoDto {
    if (!this.repo.porId(id)) throw naoEncontrado('Perfil');
    this.conferirNome(entrada.nome, id);
    const agora = this.relogio().toISOString();
    const atualizado = this.db.transaction((tx) => new PerfisRepositorio(tx).atualizar(id, entrada, entrada.permissoes, agora));
    if (!atualizado) throw naoEncontrado('Perfil');
    return paraDtoDoPerfil(atualizado);
  }

  excluir(id: number): void {
    const p = this.repo.porId(id);
    if (!p) throw naoEncontrado('Perfil');
    if (p.padrao) throw new ErroNegocio('Este é o perfil padrão dos novos usuários. Escolha outro perfil como padrão antes de excluir.', 409);
    if (p.usuarios > 0) {
      throw new ErroNegocio(`${p.usuarios === 1 ? 'Há 1 usuário' : `Há ${p.usuarios} usuários`} com este perfil. Troque o perfil deles antes de excluir.`, 409);
    }
    this.repo.excluir(id);
  }

  definirPadrao(id: number): PerfilAcessoDto[] {
    if (!this.repo.porId(id)) throw naoEncontrado('Perfil');
    this.db.transaction((tx) => new PerfisRepositorio(tx).definirPadrao(id, this.relogio().toISOString()));
    return this.listar();
  }
}
