import { normalizarBusca, normalizarDocumento, PERIODOS, type Controle, type ListarOrcamentosParams, type PeriodoDoItem, type StatusContrato } from '@locagest/shared';
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import {
  clientes,
  contratos,
  documentosGerados,
  orcamentoItemPeriodos,
  orcamentoItens,
  orcamentos,
  produtos,
  usuarios,
  type ClienteRow,
  type DocumentoGeradoRow,
  type OrcamentoRow,
} from '../../db/schema';
import { ConfiguracoesRepositorio } from '../sistema/configuracoes';
import { proximoNumero } from '../sistema/numeracao';

const contem = (coluna: SQLWrapper, termo: string): SQL =>
  sql`${coluna} like ${`%${termo.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'`;

export interface ItemGravado {
  id: number;
  produtoId: number;
  produtoNome: string;
  produtoMarca: string | null;
  produtoPrefixo: string;
  controle: Controle;
  quantidade: number;
  descontoCentavos: number;
  periodos: PeriodoDoItem[];
}

export interface NovoItem {
  produtoId: number;
  quantidade: number;
  descontoCentavos: number;
  periodos: PeriodoDoItem[];
}

export class OrcamentosRepositorio {
  constructor(private readonly db: Executor) {}

  /** Próximo número do ano (ORC-2026-0001). Chamar dentro de uma transação. */
  proximoNumero(ano: number): string {
    return proximoNumero(this.db, new ConfiguracoesRepositorio(this.db).prefixoDeOrcamento(), ano);
  }

  /** Contrato gerado a partir deste orçamento (o mais recente que não foi cancelado). */
  contratoDoOrcamento(orcamentoId: number): { id: number; numero: string; status: StatusContrato } | null {
    return (
      this.db
        .select({ id: contratos.id, numero: contratos.numero, status: contratos.status })
        .from(contratos)
        .where(and(eq(contratos.orcamentoId, orcamentoId), ne(contratos.status, 'cancelado')))
        .orderBy(desc(contratos.id))
        .limit(1)
        .get() ?? null
    );
  }

  inserir(dados: typeof orcamentos.$inferInsert): OrcamentoRow {
    return this.db.insert(orcamentos).values(dados).returning().get();
  }

  atualizar(id: number, dados: Partial<typeof orcamentos.$inferInsert>): OrcamentoRow | undefined {
    return this.db
      .update(orcamentos)
      .set({ ...dados, atualizadoEm: new Date().toISOString() })
      .where(eq(orcamentos.id, id))
      .returning()
      .get();
  }

  excluir(id: number): void {
    this.db.delete(orcamentos).where(eq(orcamentos.id, id)).run();
  }

  /** Número de qualquer contrato (até cancelado) que nasceu deste orçamento: enquanto existir, o orçamento não pode ser excluído. */
  numeroDeContratoDoOrcamento(orcamentoId: number): string | null {
    return this.db.select({ numero: contratos.numero }).from(contratos).where(eq(contratos.orcamentoId, orcamentoId)).limit(1).get()?.numero ?? null;
  }

  /** Apaga os registros dos PDFs do orçamento e devolve os caminhos dos arquivos, para o serviço removê-los do armazenamento. */
  removerDocumentos(orcamentoId: number): string[] {
    const onde = and(eq(documentosGerados.tipo, 'orcamento'), eq(documentosGerados.referenciaId, orcamentoId));
    const caminhos = this.db.select({ caminho: documentosGerados.caminho }).from(documentosGerados).where(onde).all().map((d) => d.caminho);
    this.db.delete(documentosGerados).where(onde).run();
    return caminhos;
  }

  porId(id: number): OrcamentoRow | undefined {
    return this.db.select().from(orcamentos).where(eq(orcamentos.id, id)).get();
  }

  // ---------- Itens ----------

  substituirItens(orcamentoId: number, itens: NovoItem[]): void {
    // Os períodos saem em cascata junto com os itens.
    this.db.delete(orcamentoItens).where(eq(orcamentoItens.orcamentoId, orcamentoId)).run();
    itens.forEach((item, posicao) => {
      const gravado = this.db
        .insert(orcamentoItens)
        .values({
          orcamentoId,
          produtoId: item.produtoId,
          quantidade: item.quantidade,
          descontoCentavos: item.descontoCentavos,
          posicao,
        })
        .returning()
        .get();
      if (item.periodos.length > 0) {
        this.db
          .insert(orcamentoItemPeriodos)
          .values(
            item.periodos.map((p) => ({
              itemId: gravado.id,
              periodo: p.periodo,
              quantidade: p.quantidade,
              valorUnitarioCentavos: p.valorUnitarioCentavos,
            })),
          )
          .run();
      }
    });
  }

  itensDosOrcamentos(ids: number[]): Map<number, ItemGravado[]> {
    const mapa = new Map<number, ItemGravado[]>();
    if (ids.length === 0) return mapa;
    const itens = this.db
      .select({
        id: orcamentoItens.id,
        orcamentoId: orcamentoItens.orcamentoId,
        produtoId: orcamentoItens.produtoId,
        produtoNome: produtos.nome,
        produtoMarca: produtos.marca,
        produtoPrefixo: produtos.prefixo,
        controle: produtos.controle,
        quantidade: orcamentoItens.quantidade,
        descontoCentavos: orcamentoItens.descontoCentavos,
      })
      .from(orcamentoItens)
      .innerJoin(produtos, eq(produtos.id, orcamentoItens.produtoId))
      .where(inArray(orcamentoItens.orcamentoId, ids))
      .orderBy(asc(orcamentoItens.orcamentoId), asc(orcamentoItens.posicao), asc(orcamentoItens.id))
      .all();

    const periodos = new Map<number, PeriodoDoItem[]>();
    if (itens.length > 0) {
      const linhas = this.db
        .select()
        .from(orcamentoItemPeriodos)
        .where(inArray(orcamentoItemPeriodos.itemId, itens.map((i) => i.id)))
        .all();
      for (const l of linhas) {
        periodos.set(l.itemId, [
          ...(periodos.get(l.itemId) ?? []),
          { periodo: l.periodo, quantidade: l.quantidade, valorUnitarioCentavos: l.valorUnitarioCentavos },
        ]);
      }
      for (const lista of periodos.values()) lista.sort((a, b) => PERIODOS.indexOf(a.periodo) - PERIODOS.indexOf(b.periodo));
    }

    for (const i of itens) {
      const { orcamentoId, ...resto } = i;
      mapa.set(orcamentoId, [
        ...(mapa.get(orcamentoId) ?? []),
        { ...resto, periodos: periodos.get(i.id) ?? [] },
      ]);
    }
    return mapa;
  }

  // ---------- Listagem ----------

  private filtros(p: ListarOrcamentosParams, hoje: string): SQL | undefined {
    const filtros: SQL[] = [];
    if (p.clienteId !== undefined) filtros.push(eq(orcamentos.clienteId, p.clienteId));
    filtros.push(p.arquivo === 'arquivados' ? isNotNull(orcamentos.arquivadoEm) : isNull(orcamentos.arquivadoEm));
    // "Expirado" é o gerado com validade vencida (ou já marcado como expirado).
    if (p.status === 'expirado') {
      filtros.push(or(eq(orcamentos.status, 'expirado'), and(eq(orcamentos.status, 'gerado'), lt(orcamentos.validadeAte, hoje)))!);
    } else if (p.status === 'gerado') {
      filtros.push(and(eq(orcamentos.status, 'gerado'), gte(orcamentos.validadeAte, hoje))!);
    } else if (p.status) {
      filtros.push(eq(orcamentos.status, p.status));
    }
    if (p.busca) {
      const termo = p.busca.trim();
      const alternativas: SQL[] = [
        contem(sql`lower(${orcamentos.numero})`, termo.toLowerCase()),
        contem(clientes.nomeBusca, normalizarBusca(termo)),
      ];
      const doc = normalizarDocumento(termo);
      if (/^[0-9A-Za-z.\-/]+$/.test(termo) && /\d/.test(termo) && doc.length >= 3) alternativas.push(contem(clientes.documento, doc));
      filtros.push(or(...alternativas)!);
    }
    return filtros.length ? and(...filtros) : undefined;
  }

  listar(p: ListarOrcamentosParams, hoje: string) {
    const onde = this.filtros(p, hoje);
    const sentido = p.direcao === 'asc' ? asc : desc;
    const ordem =
      p.ordem === 'numero'
        ? [sentido(orcamentos.numero)]
        : p.ordem === 'validade'
          ? [sentido(orcamentos.validadeAte), desc(orcamentos.id)]
          : [sentido(orcamentos.criadoEm), sentido(orcamentos.id)];
    const linhas = this.db
      .select({ orcamento: orcamentos, clienteNome: clientes.nome })
      .from(orcamentos)
      .innerJoin(clientes, eq(clientes.id, orcamentos.clienteId))
      .where(onde)
      .orderBy(...ordem)
      .limit(p.porPagina)
      .offset((p.pagina - 1) * p.porPagina)
      .all();
    const total =
      this.db
        .select({ n: count() })
        .from(orcamentos)
        .innerJoin(clientes, eq(clientes.id, orcamentos.clienteId))
        .where(onde)
        .get()?.n ?? 0;
    return { linhas, total };
  }

  cliente(id: number): ClienteRow | undefined {
    return this.db.select().from(clientes).where(eq(clientes.id, id)).get();
  }

  criadorDoOrcamento(usuarioId: number): string {
    return this.db.select({ nome: usuarios.nome }).from(usuarios).where(eq(usuarios.id, usuarioId)).get()?.nome ?? '—';
  }

  // ---------- Vínculos ----------

  produtoTemOrcamento(produtoId: number): boolean {
    return (
      this.db.select({ id: orcamentoItens.id }).from(orcamentoItens).where(eq(orcamentoItens.produtoId, produtoId)).limit(1).get() !==
      undefined
    );
  }

  clienteTemOrcamento(clienteId: number): boolean {
    return this.db.select({ id: orcamentos.id }).from(orcamentos).where(eq(orcamentos.clienteId, clienteId)).limit(1).get() !== undefined;
  }

  // ---------- Documentos (PDFs) ----------

  documentosDoOrcamento(orcamentoId: number) {
    return this.db
      .select({ documento: documentosGerados, usuario: usuarios.nome })
      .from(documentosGerados)
      .innerJoin(usuarios, eq(usuarios.id, documentosGerados.geradoPor))
      .where(and(eq(documentosGerados.tipo, 'orcamento'), eq(documentosGerados.referenciaId, orcamentoId)))
      .orderBy(desc(documentosGerados.versao))
      .all();
  }

  documentoPorId(id: number): DocumentoGeradoRow | undefined {
    return this.db.select().from(documentosGerados).where(eq(documentosGerados.id, id)).get();
  }

  proximaVersaoDoDocumento(orcamentoId: number): number {
    const ultimo = this.db
      .select({ v: sql<number>`coalesce(max(${documentosGerados.versao}), 0)` })
      .from(documentosGerados)
      .where(and(eq(documentosGerados.tipo, 'orcamento'), eq(documentosGerados.referenciaId, orcamentoId)))
      .get();
    return (ultimo?.v ?? 0) + 1;
  }

  inserirDocumento(dados: typeof documentosGerados.$inferInsert): DocumentoGeradoRow {
    return this.db.insert(documentosGerados).values(dados).returning().get();
  }

  temDocumentos(orcamentoId: number): boolean {
    return (
      this.db
        .select({ id: documentosGerados.id })
        .from(documentosGerados)
        .where(and(eq(documentosGerados.tipo, 'orcamento'), eq(documentosGerados.referenciaId, orcamentoId)))
        .limit(1)
        .get() !== undefined
    );
  }

  /** Pasta do cliente: um evento por PDF gerado e um por aprovação. */
  eventosDoCliente(clienteId: number, limite: number) {
    const pdfs = this.db
      .select({
        id: documentosGerados.id,
        numero: orcamentos.numero,
        versao: documentosGerados.versao,
        em: documentosGerados.geradoEm,
      })
      .from(documentosGerados)
      .innerJoin(orcamentos, and(eq(orcamentos.id, documentosGerados.referenciaId), eq(documentosGerados.tipo, 'orcamento')))
      .where(eq(orcamentos.clienteId, clienteId))
      .orderBy(desc(documentosGerados.geradoEm))
      .limit(limite)
      .all();
    const aprovacoes = this.db
      .select({ id: orcamentos.id, numero: orcamentos.numero, em: orcamentos.aprovadoEm })
      .from(orcamentos)
      .where(and(eq(orcamentos.clienteId, clienteId), sql`${orcamentos.aprovadoEm} is not null`))
      .orderBy(desc(orcamentos.aprovadoEm))
      .limit(limite)
      .all();
    const total =
      (this.db
        .select({ n: count() })
        .from(documentosGerados)
        .innerJoin(orcamentos, and(eq(orcamentos.id, documentosGerados.referenciaId), eq(documentosGerados.tipo, 'orcamento')))
        .where(eq(orcamentos.clienteId, clienteId))
        .get()?.n ?? 0) +
      (this.db
        .select({ n: count() })
        .from(orcamentos)
        .where(and(eq(orcamentos.clienteId, clienteId), sql`${orcamentos.aprovadoEm} is not null`))
        .get()?.n ?? 0);
    return { pdfs, aprovacoes, total };
  }
}
