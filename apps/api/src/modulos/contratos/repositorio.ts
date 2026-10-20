import {
  normalizarBusca,
  normalizarDocumento,
  PERIODOS,
  somarDias,
  type Controle,
  type EstadoUnidade,
  type HistoricoItemDto,
  type ListarContratosParams,
  type PeriodoDoItem,
} from '@locagest/shared';
import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, ne, notInArray, or, sql, sum, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { Executor } from '../../db/conexao';
import {
  clientes,
  contratoItemPeriodos,
  contratoItemUnidades,
  contratoItens,
  contratoRenovacoes,
  contratoTestemunhas,
  contratos,
  documentosGerados,
  orcamentos,
  produtos,
  unidades,
  usuarios,
  type ClienteRow,
  type ContratoRenovacaoRow,
  type ContratoRow,
  type DocumentoGeradoRow,
} from '../../db/schema';
import { ConfiguracoesRepositorio } from '../sistema/configuracoes';
import { proximoNumero } from '../sistema/numeracao';

const contem = (coluna: SQLWrapper, termo: string): SQL =>
  sql`${coluna} like ${`%${termo.replace(/[\\%_]/g, '\\$&')}%`} escape '\\'`;

/** Colunas de data dos marcos do contrato (ativação, encerramento, cancelamento). */
type ColunaDeMarco = typeof contratos.ativadoEm | typeof contratos.encerradoEm | typeof contratos.canceladoEm;

/** Data usada como "fim" de um contrato ativo vencido e não encerrado: o equipamento ainda não voltou. */
const SEM_FIM = '9999-12-31';

/**
 * Condição de "este contrato segura estoque no período [inicio, fim]": só `gerado` e `ativo` seguram;
 * um `ativo` vencido e não encerrado segue segurando até ser encerrado (ou cancelado).
 * Sobreposição inclusiva nas pontas, como no resto do sistema.
 */
export function seguraEstoque(hoje: string, inicio: string, fim: string): SQL {
  const fimEfetivo = sql`case when ${contratos.status} = 'ativo' and ${contratos.vencimentoEm} < ${hoje} then ${SEM_FIM} else ${contratos.vencimentoEm} end`;
  return and(inArray(contratos.status, ['gerado', 'ativo']), lte(contratos.inicioEm, fim), sql`${fimEfetivo} >= ${inicio}`)!;
}

export interface UnidadeGravada {
  id: number;
  codigo: string;
  patrimonio: string | null;
  estado: EstadoUnidade;
}

export interface ItemContratoGravado {
  id: number;
  produtoId: number;
  produtoNome: string;
  produtoMarca: string | null;
  produtoPrefixo: string;
  controle: Controle;
  patrimoniado: boolean;
  quantidade: number;
  descontoCentavos: number;
  periodos: PeriodoDoItem[];
  unidades: UnidadeGravada[];
}

export interface NovoItemContrato {
  produtoId: number;
  quantidade: number;
  descontoCentavos: number;
  periodos: PeriodoDoItem[];
  unidadeIds: number[];
}

export class ContratosRepositorio {
  constructor(private readonly db: Executor) {}

  /** Próximo número do ano (CTR-2026-0001). Chamar dentro de uma transação. */
  proximoNumero(ano: number): string {
    return proximoNumero(this.db, new ConfiguracoesRepositorio(this.db).prefixoDeContrato(), ano);
  }

  inserir(dados: typeof contratos.$inferInsert): ContratoRow {
    return this.db.insert(contratos).values(dados).returning().get();
  }

  atualizar(id: number, dados: Partial<typeof contratos.$inferInsert>): ContratoRow | undefined {
    return this.db
      .update(contratos)
      .set({ ...dados, atualizadoEm: new Date().toISOString() })
      .where(eq(contratos.id, id))
      .returning()
      .get();
  }

  excluir(id: number): void {
    this.db.delete(contratos).where(eq(contratos.id, id)).run();
  }

  /** Apaga os registros dos PDFs do contrato (sem assinatura e assinados) e devolve os caminhos dos arquivos, para o serviço removê-los do armazenamento. */
  removerDocumentos(contratoId: number): string[] {
    const onde = and(inArray(documentosGerados.tipo, ['contrato', 'contrato_assinado']), eq(documentosGerados.referenciaId, contratoId));
    const caminhos = this.db.select({ caminho: documentosGerados.caminho }).from(documentosGerados).where(onde).all().map((d) => d.caminho);
    this.db.delete(documentosGerados).where(onde).run();
    return caminhos;
  }

  porId(id: number): ContratoRow | undefined {
    return this.db.select().from(contratos).where(eq(contratos.id, id)).get();
  }

  /** Contrato de um orçamento que ainda vale (não foi cancelado). */
  contratoVigenteDoOrcamento(orcamentoId: number, ignorarContratoId?: number): ContratoRow | undefined {
    const filtros = [eq(contratos.orcamentoId, orcamentoId), ne(contratos.status, 'cancelado')];
    if (ignorarContratoId !== undefined) filtros.push(ne(contratos.id, ignorarContratoId));
    return this.db.select().from(contratos).where(and(...filtros)).limit(1).get();
  }

  // ---------- Testemunhas ----------

  testemunhasDoContrato(contratoId: number): { nome: string; cpf: string | null }[] {
    return this.db
      .select({ nome: contratoTestemunhas.nome, cpf: contratoTestemunhas.cpf })
      .from(contratoTestemunhas)
      .where(eq(contratoTestemunhas.contratoId, contratoId))
      .orderBy(asc(contratoTestemunhas.posicao))
      .all();
  }

  substituirTestemunhas(contratoId: number, testemunhas: { nome: string; cpf: string | null }[]): void {
    this.db.delete(contratoTestemunhas).where(eq(contratoTestemunhas.contratoId, contratoId)).run();
    if (testemunhas.length === 0) return;
    this.db
      .insert(contratoTestemunhas)
      .values(testemunhas.map((t, i) => ({ contratoId, posicao: i + 1, nome: t.nome, cpf: t.cpf })))
      .run();
  }

  // ---------- Itens ----------

  substituirItens(contratoId: number, itens: NovoItemContrato[]): void {
    // Períodos e unidades saem em cascata junto com os itens.
    this.db.delete(contratoItens).where(eq(contratoItens.contratoId, contratoId)).run();
    itens.forEach((item, posicao) => {
      const gravado = this.db
        .insert(contratoItens)
        .values({ contratoId, produtoId: item.produtoId, quantidade: item.quantidade, descontoCentavos: item.descontoCentavos, posicao })
        .returning()
        .get();
      if (item.periodos.length > 0) {
        this.db
          .insert(contratoItemPeriodos)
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
      if (item.unidadeIds.length > 0) {
        this.db
          .insert(contratoItemUnidades)
          .values(item.unidadeIds.map((unidadeId) => ({ itemId: gravado.id, unidadeId })))
          .run();
      }
    });
  }

  itensDosContratos(ids: number[]): Map<number, ItemContratoGravado[]> {
    const mapa = new Map<number, ItemContratoGravado[]>();
    if (ids.length === 0) return mapa;
    const itens = this.db
      .select({
        id: contratoItens.id,
        contratoId: contratoItens.contratoId,
        produtoId: contratoItens.produtoId,
        produtoNome: produtos.nome,
        produtoMarca: produtos.marca,
        produtoPrefixo: produtos.prefixo,
        controle: produtos.controle,
        patrimoniado: produtos.patrimoniado,
        quantidade: contratoItens.quantidade,
        descontoCentavos: contratoItens.descontoCentavos,
      })
      .from(contratoItens)
      .innerJoin(produtos, eq(produtos.id, contratoItens.produtoId))
      .where(inArray(contratoItens.contratoId, ids))
      .orderBy(asc(contratoItens.contratoId), asc(contratoItens.posicao), asc(contratoItens.id))
      .all();

    const itemIds = itens.map((i) => i.id);
    const periodos = new Map<number, PeriodoDoItem[]>();
    const unidadesPorItem = new Map<number, UnidadeGravada[]>();
    if (itemIds.length > 0) {
      for (const l of this.db.select().from(contratoItemPeriodos).where(inArray(contratoItemPeriodos.itemId, itemIds)).all()) {
        periodos.set(l.itemId, [
          ...(periodos.get(l.itemId) ?? []),
          { periodo: l.periodo, quantidade: l.quantidade, valorUnitarioCentavos: l.valorUnitarioCentavos },
        ]);
      }
      for (const lista of periodos.values()) lista.sort((a, b) => PERIODOS.indexOf(a.periodo) - PERIODOS.indexOf(b.periodo));

      const linhasUnidades = this.db
        .select({
          itemId: contratoItemUnidades.itemId,
          id: unidades.id,
          codigo: unidades.codigo,
          patrimonio: unidades.patrimonio,
          estado: unidades.estado,
        })
        .from(contratoItemUnidades)
        .innerJoin(unidades, eq(unidades.id, contratoItemUnidades.unidadeId))
        .where(inArray(contratoItemUnidades.itemId, itemIds))
        .orderBy(asc(unidades.id))
        .all();
      for (const { itemId, ...u } of linhasUnidades) unidadesPorItem.set(itemId, [...(unidadesPorItem.get(itemId) ?? []), u]);
    }

    for (const i of itens) {
      const { contratoId, ...resto } = i;
      mapa.set(contratoId, [
        ...(mapa.get(contratoId) ?? []),
        { ...resto, periodos: periodos.get(i.id) ?? [], unidades: unidadesPorItem.get(i.id) ?? [] },
      ]);
    }
    return mapa;
  }

  // ---------- Listagem ----------

  private filtros(p: ListarContratosParams, hoje: string): SQL | undefined {
    const filtros: SQL[] = [];
    if (p.venceEmDias !== undefined) {
      filtros.push(and(eq(contratos.status, 'ativo'), lte(contratos.vencimentoEm, somarDias(hoje, p.venceEmDias)))!);
    }
    if (p.venceDepoisDeDias !== undefined) {
      filtros.push(and(eq(contratos.status, 'ativo'), gt(contratos.vencimentoEm, somarDias(hoje, p.venceDepoisDeDias)))!);
    }
    if (p.clienteId !== undefined) filtros.push(eq(contratos.clienteId, p.clienteId));
    filtros.push(p.arquivo === 'arquivados' ? isNotNull(contratos.arquivadoEm) : isNull(contratos.arquivadoEm));
    if (p.status) filtros.push(eq(contratos.status, p.status));
    if (p.vencidos) filtros.push(and(eq(contratos.status, 'ativo'), lt(contratos.vencimentoEm, hoje))!);
    if (p.busca) {
      const termo = p.busca.trim();
      const alternativas: SQL[] = [
        contem(sql`lower(${contratos.numero})`, termo.toLowerCase()),
        contem(clientes.nomeBusca, normalizarBusca(termo)),
      ];
      const doc = normalizarDocumento(termo);
      if (/^[0-9A-Za-z.\-/]+$/.test(termo) && /\d/.test(termo) && doc.length >= 3) alternativas.push(contem(clientes.documento, doc));
      filtros.push(or(...alternativas)!);
    }
    return filtros.length ? and(...filtros) : undefined;
  }

  listar(p: ListarContratosParams, hoje: string) {
    const onde = this.filtros(p, hoje);
    const sentido = p.direcao === 'asc' ? asc : desc;
    const ordem =
      p.ordem === 'numero'
        ? [sentido(contratos.numero)]
        : p.ordem === 'vencimento'
          ? [sentido(contratos.vencimentoEm), desc(contratos.id)]
          : [sentido(contratos.criadoEm), sentido(contratos.id)];
    const linhas = this.db
      .select({ contrato: contratos, clienteNome: clientes.nome, orcamentoNumero: orcamentos.numero })
      .from(contratos)
      .innerJoin(clientes, eq(clientes.id, contratos.clienteId))
      .leftJoin(orcamentos, eq(orcamentos.id, contratos.orcamentoId))
      .where(onde)
      .orderBy(...ordem)
      .limit(p.porPagina)
      .offset((p.pagina - 1) * p.porPagina)
      .all();
    const total =
      this.db
        .select({ n: count() })
        .from(contratos)
        .innerJoin(clientes, eq(clientes.id, contratos.clienteId))
        .where(onde)
        .get()?.n ?? 0;
    return { linhas, total };
  }

  cliente(id: number): ClienteRow | undefined {
    return this.db.select().from(clientes).where(eq(clientes.id, id)).get();
  }

  nomeDoUsuario(usuarioId: number): string {
    return this.db.select({ nome: usuarios.nome }).from(usuarios).where(eq(usuarios.id, usuarioId)).get()?.nome ?? '—';
  }

  numeroDoOrcamento(orcamentoId: number): string | undefined {
    return this.db.select({ numero: orcamentos.numero }).from(orcamentos).where(eq(orcamentos.id, orcamentoId)).get()?.numero;
  }

  // ---------- Estoque ----------

  /**
   * Quanto de cada produto os contratos seguram no período. Produto por quantidade: soma das quantidades.
   * Produto por unidade: unidades ativas escolhidas (uma unidade que foi para manutenção já não conta como estoque).
   */
  quantidadeEmContratos(produtoIds: number[], inicio: string, fim: string, hoje: string, ignorarContratoId?: number): Map<number, number> {
    const mapa = new Map<number, number>();
    if (produtoIds.length === 0) return mapa;
    const ignorar = ignorarContratoId === undefined ? undefined : ne(contratos.id, ignorarContratoId);

    const porQuantidade = this.db
      .select({ produtoId: contratoItens.produtoId, soma: sum(contratoItens.quantidade) })
      .from(contratoItens)
      .innerJoin(contratos, eq(contratos.id, contratoItens.contratoId))
      .innerJoin(produtos, eq(produtos.id, contratoItens.produtoId))
      .where(and(seguraEstoque(hoje, inicio, fim), eq(produtos.controle, 'quantidade'), inArray(contratoItens.produtoId, produtoIds), ignorar))
      .groupBy(contratoItens.produtoId)
      .all();
    for (const l of porQuantidade) mapa.set(l.produtoId, Number(l.soma ?? 0));

    const porUnidade = this.db
      .select({ produtoId: contratoItens.produtoId, n: sql<number>`count(distinct ${contratoItemUnidades.unidadeId})` })
      .from(contratoItemUnidades)
      .innerJoin(contratoItens, eq(contratoItens.id, contratoItemUnidades.itemId))
      .innerJoin(contratos, eq(contratos.id, contratoItens.contratoId))
      .innerJoin(unidades, eq(unidades.id, contratoItemUnidades.unidadeId))
      .where(and(seguraEstoque(hoje, inicio, fim), eq(unidades.estado, 'ativo'), inArray(contratoItens.produtoId, produtoIds), ignorar))
      .groupBy(contratoItens.produtoId)
      .all();
    for (const l of porUnidade) mapa.set(l.produtoId, Number(l.n));
    return mapa;
  }

  /** Entre as unidades informadas, as que já estão em outro contrato que segura estoque no período. */
  unidadesOcupadas(unidadeIds: number[], inicio: string, fim: string, hoje: string, ignorarContratoId?: number): Set<number> {
    if (unidadeIds.length === 0) return new Set();
    const ignorar = ignorarContratoId === undefined ? undefined : ne(contratos.id, ignorarContratoId);
    return new Set(
      this.db
        .selectDistinct({ unidadeId: contratoItemUnidades.unidadeId })
        .from(contratoItemUnidades)
        .innerJoin(contratoItens, eq(contratoItens.id, contratoItemUnidades.itemId))
        .innerJoin(contratos, eq(contratos.id, contratoItens.contratoId))
        .where(and(seguraEstoque(hoje, inicio, fim), inArray(contratoItemUnidades.unidadeId, unidadeIds), ignorar))
        .all()
        .map((l) => l.unidadeId),
    );
  }

  unidadesPorId(ids: number[]) {
    if (ids.length === 0) return [];
    return this.db.select().from(unidades).where(inArray(unidades.id, ids)).all();
  }

  /** Unidades ativas do produto que nenhum contrato segura no período (as que podem entrar no contrato). */
  unidadesLivres(
    produtoId: number,
    inicio: string,
    fim: string,
    hoje: string,
    opcoes: { ignorarContratoId?: number; busca?: string; limite: number; deslocamento: number },
  ) {
    const ignorar = opcoes.ignorarContratoId === undefined ? undefined : ne(contratos.id, opcoes.ignorarContratoId);
    const ocupadas = this.db
      .select({ id: contratoItemUnidades.unidadeId })
      .from(contratoItemUnidades)
      .innerJoin(contratoItens, eq(contratoItens.id, contratoItemUnidades.itemId))
      .innerJoin(contratos, eq(contratos.id, contratoItens.contratoId))
      .where(and(seguraEstoque(hoje, inicio, fim), ignorar));
    const filtros: SQL[] = [eq(unidades.produtoId, produtoId), eq(unidades.estado, 'ativo'), notInArray(unidades.id, ocupadas)];
    if (opcoes.busca) {
      const termo = opcoes.busca.toLowerCase();
      filtros.push(or(contem(sql`lower(${unidades.codigo})`, termo), contem(sql`lower(${unidades.patrimonio})`, termo))!);
    }
    const onde = and(...filtros);
    const linhas = this.db
      .select({ id: unidades.id, codigo: unidades.codigo, patrimonio: unidades.patrimonio })
      .from(unidades)
      .where(onde)
      .orderBy(asc(unidades.id))
      .limit(opcoes.limite)
      .offset(opcoes.deslocamento)
      .all();
    const total = this.db.select({ n: count() }).from(unidades).where(onde).get()?.n ?? 0;
    return { linhas, total };
  }

  // ---------- Vínculos ----------

  produtoTemContrato(produtoId: number): boolean {
    return this.db.select({ id: contratoItens.id }).from(contratoItens).where(eq(contratoItens.produtoId, produtoId)).limit(1).get() !== undefined;
  }

  unidadeEmContrato(unidadeId: number): boolean {
    return (
      this.db.select({ id: contratoItemUnidades.id }).from(contratoItemUnidades).where(eq(contratoItemUnidades.unidadeId, unidadeId)).limit(1).get() !==
      undefined
    );
  }

  clienteTemContrato(clienteId: number): boolean {
    return this.db.select({ id: contratos.id }).from(contratos).where(eq(contratos.clienteId, clienteId)).limit(1).get() !== undefined;
  }

  modeloEmUso(modeloId: number): boolean {
    return this.db.select({ id: contratos.id }).from(contratos).where(eq(contratos.modeloId, modeloId)).limit(1).get() !== undefined;
  }

  // ---------- Documentos (PDFs) ----------

  documentosDoContrato(contratoId: number, tipo: 'contrato' | 'contrato_assinado') {
    return this.db
      .select({ documento: documentosGerados, usuario: usuarios.nome })
      .from(documentosGerados)
      .innerJoin(usuarios, eq(usuarios.id, documentosGerados.geradoPor))
      .where(and(eq(documentosGerados.tipo, tipo), eq(documentosGerados.referenciaId, contratoId)))
      .orderBy(desc(documentosGerados.versao))
      .all();
  }

  documentoPorId(id: number): DocumentoGeradoRow | undefined {
    return this.db.select().from(documentosGerados).where(eq(documentosGerados.id, id)).get();
  }

  proximaVersaoDoDocumento(contratoId: number, tipo: 'contrato' | 'contrato_assinado'): number {
    const ultimo = this.db
      .select({ v: sql<number>`coalesce(max(${documentosGerados.versao}), 0)` })
      .from(documentosGerados)
      .where(and(eq(documentosGerados.tipo, tipo), eq(documentosGerados.referenciaId, contratoId)))
      .get();
    return (ultimo?.v ?? 0) + 1;
  }

  inserirDocumento(dados: typeof documentosGerados.$inferInsert): DocumentoGeradoRow {
    return this.db.insert(documentosGerados).values(dados).returning().get();
  }

  temDocumentos(contratoId: number): boolean {
    return (
      this.db
        .select({ id: documentosGerados.id })
        .from(documentosGerados)
        .where(and(inArray(documentosGerados.tipo, ['contrato', 'contrato_assinado']), eq(documentosGerados.referenciaId, contratoId)))
        .limit(1)
        .get() !== undefined
    );
  }

  // ---------- Renovações ----------

  renovacoesDoContrato(contratoId: number): { renovacao: ContratoRenovacaoRow; usuario: string }[] {
    return this.db
      .select({ renovacao: contratoRenovacoes, usuario: usuarios.nome })
      .from(contratoRenovacoes)
      .innerJoin(usuarios, eq(usuarios.id, contratoRenovacoes.criadoPor))
      .where(eq(contratoRenovacoes.contratoId, contratoId))
      .orderBy(desc(contratoRenovacoes.id))
      .all();
  }

  inserirRenovacao(dados: typeof contratoRenovacoes.$inferInsert): void {
    this.db.insert(contratoRenovacoes).values(dados).run();
  }

  // ---------- Pasta do cliente ----------

  /**
   * Eventos de contrato do cliente (PDF gerado, PDF assinado anexado, ativação, encerramento e
   * cancelamento), do mais recente ao mais antigo, até `limite` de cada tipo.
   */
  eventosDoCliente(clienteId: number, limite: number): { eventos: HistoricoItemDto[]; total: number } {
    const pdfs = (tipo: 'contrato' | 'contrato_assinado') =>
      this.db
        .select({
          id: documentosGerados.id,
          numero: contratos.numero,
          versao: documentosGerados.versao,
          nomeOriginal: documentosGerados.nomeOriginal,
          em: documentosGerados.geradoEm,
        })
        .from(documentosGerados)
        .innerJoin(contratos, and(eq(contratos.id, documentosGerados.referenciaId), eq(documentosGerados.tipo, tipo)))
        .where(eq(contratos.clienteId, clienteId))
        .orderBy(desc(documentosGerados.geradoEm))
        .limit(limite)
        .all();
    const marcos = (coluna: ColunaDeMarco) =>
      this.db
        .select({ numero: contratos.numero, via: contratos.ativadoVia, em: coluna })
        .from(contratos)
        .where(and(eq(contratos.clienteId, clienteId), sql`${coluna} is not null`))
        .orderBy(desc(coluna))
        .limit(limite)
        .all();

    const eventos: HistoricoItemDto[] = [
      ...pdfs('contrato').map((p) => ({
        tipo: 'contrato' as const,
        titulo: `Contrato ${p.numero} gerado`,
        descricao: p.versao > 1 ? `Nova versão (${p.versao})` : null,
        em: p.em,
        arquivoUrl: `/api/documentos/${p.id}/arquivo`,
      })),
      ...pdfs('contrato_assinado').map((p) => ({
        tipo: 'anexo' as const,
        titulo: `PDF assinado do contrato ${p.numero} anexado`,
        descricao: p.nomeOriginal,
        em: p.em,
        arquivoUrl: `/api/documentos/${p.id}/arquivo`,
      })),
      ...marcos(contratos.ativadoEm).map((m) => ({
        tipo: 'contrato' as const,
        titulo: `Contrato ${m.numero} ativado`,
        descricao: m.via === 'pdf_assinado' ? 'Ao anexar o PDF assinado' : 'Pelo botão Ativar contrato',
        em: m.em!,
        arquivoUrl: null,
      })),
      ...marcos(contratos.encerradoEm).map((m) => ({
        tipo: 'contrato' as const,
        titulo: `Contrato ${m.numero} encerrado`,
        descricao: null,
        em: m.em!,
        arquivoUrl: null,
      })),
      ...marcos(contratos.canceladoEm).map((m) => ({
        tipo: 'contrato' as const,
        titulo: `Contrato ${m.numero} cancelado`,
        descricao: null,
        em: m.em!,
        arquivoUrl: null,
      })),
    ];

    const contar = (tipo: 'contrato' | 'contrato_assinado') =>
      this.db
        .select({ n: count() })
        .from(documentosGerados)
        .innerJoin(contratos, and(eq(contratos.id, documentosGerados.referenciaId), eq(documentosGerados.tipo, tipo)))
        .where(eq(contratos.clienteId, clienteId))
        .get()?.n ?? 0;
    const contarMarcos = (coluna: ColunaDeMarco) =>
      this.db
        .select({ n: count() })
        .from(contratos)
        .where(and(eq(contratos.clienteId, clienteId), sql`${coluna} is not null`))
        .get()?.n ?? 0;
    const total =
      contar('contrato') + contar('contrato_assinado') + contarMarcos(contratos.ativadoEm) + contarMarcos(contratos.encerradoEm) + contarMarcos(contratos.canceladoEm);

    return { eventos, total };
  }
}
