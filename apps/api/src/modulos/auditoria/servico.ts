import type { AuditoriaDto, EntidadeAuditoria, ListarAuditoriaParams, Pagina } from '@locagest/shared';
import type { Db } from '../../db/conexao';
import { relogioDoSistema, type Relogio } from '../sistema/relogio';
import { AuditoriaRepositorio } from './repositorio';

export interface RegistroDeAuditoria {
  usuarioId: number | null;
  entidade: EntidadeAuditoria;
  entidadeId: number | null;
  acao: string;
  resumo: string;
}

export class AuditoriaServico {
  private readonly relogio: Relogio;

  constructor(
    private readonly db: Db,
    relogio?: Relogio,
  ) {
    this.relogio = relogio ?? relogioDoSistema;
  }

  registrar(r: RegistroDeAuditoria): void {
    new AuditoriaRepositorio(this.db).inserir({ ...r, em: this.relogio().toISOString() });
  }

  listar(params: ListarAuditoriaParams): Pagina<AuditoriaDto> {
    const { linhas, total } = new AuditoriaRepositorio(this.db).listar(params);
    return {
      itens: linhas.map(({ registro: r, usuario }) => ({
        id: r.id,
        usuario: usuario ?? '',
        entidade: r.entidade,
        entidadeId: r.entidadeId,
        acao: r.acao,
        resumo: r.resumo,
        em: r.em,
      })),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
    };
  }
}
