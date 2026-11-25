import {
  codigoDaUnidade,
  montarPrecos,
  normalizarBusca,
  sugerirPrefixo,
  type AjusteDto,
  type CategoriaDto,
  type CategoriaInput,
  type CriarAjusteInput,
  type CriarProdutoInput,
  type CriarUnidadesInput,
  type EditarProdutoInput,
  type EditarUnidadeInput,
  type ExclusaoUnidadesDto,
  type ExcluirUnidadesInput,
  type ListarProdutosParams,
  type ListarUnidadesParams,
  type Pagina,
  type Precos,
  type ProdutoDto,
  type UnidadeDto,
} from '@locagest/shared';
import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import type { ProdutoRow, UnidadeRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { ContratosEstoque } from '../contratos/estoque';
import { DisponibilidadeServico, type EstoqueEmContratos } from '../estoque/disponibilidade';
import { hojeIso, relogioDoSistema, type Relogio } from '../sistema/relogio';
import {
  ProdutosRepositorio,
  type ContagemUnidades,
  type ProdutoComCategoria,
  type TotaisAjustes,
} from './repositorio';

/**
 * Item vinculado a orçamento ou contrato não pode ser excluído (só baixa/desativação),
 * mas pode ser editado. Orçamentos e contratos chegam nas etapas 4 e 6, que trocam esta
 * implementação; enquanto isso nada está vinculado.
 */
export interface Vinculos {
  produtoVinculado(produtoId: number): boolean;
  unidadeVinculada(unidadeId: number): boolean;
}

export const semVinculos: Vinculos = {
  produtoVinculado: () => false,
  unidadeVinculada: () => false,
};

const SEM_UNIDADES: ContagemUnidades = { ativo: 0, manutencao: 0, baixa: 0 };
const SEM_AJUSTES: TotaisAjustes = { manutencaoAberta: 0, baixas: 0 };

export class ProdutosServico {
  constructor(
    private readonly db: Db,
    private readonly vinculos: Vinculos = semVinculos,
    private readonly armazenamento?: Armazenamento,
    private readonly relogio: Relogio = relogioDoSistema,
    private readonly contratos: EstoqueEmContratos = new ContratosEstoque(db, () => hojeIso(relogio)),
  ) {}

  private get repo() {
    return new ProdutosRepositorio(this.db);
  }

  // ---------- Categorias ----------

  listarCategorias(): CategoriaDto[] {
    return this.repo.listarCategorias().map((l) => ({ id: l.categoria.id, nome: l.categoria.nome, produtos: l.produtos }));
  }

  criarCategoria(entrada: CategoriaInput): CategoriaDto {
    if (this.repo.categoriaPorNome(entrada.nome)) {
      throw new ErroNegocio('Já existe uma categoria com esse nome.', 409, { nome: 'Esse nome já está em uso.' });
    }
    const c = this.repo.criarCategoria(entrada.nome);
    return { id: c.id, nome: c.nome, produtos: 0 };
  }

  renomearCategoria(id: number, entrada: CategoriaInput): CategoriaDto {
    if (!this.repo.categoriaPorId(id)) throw naoEncontrado('Categoria');
    if (this.repo.categoriaPorNome(entrada.nome, id)) {
      throw new ErroNegocio('Já existe uma categoria com esse nome.', 409, { nome: 'Esse nome já está em uso.' });
    }
    const c = this.repo.renomearCategoria(id, entrada.nome);
    if (!c) throw naoEncontrado('Categoria');
    return { id: c.id, nome: c.nome, produtos: this.repo.produtosDaCategoria(id) };
  }

  excluirCategoria(id: number): void {
    if (!this.repo.categoriaPorId(id)) throw naoEncontrado('Categoria');
    const n = this.repo.produtosDaCategoria(id);
    if (n > 0) {
      throw new ErroNegocio(
        `Há ${n} produto${n === 1 ? '' : 's'} nessa categoria. Mude a categoria deles antes de excluir.`,
        409,
      );
    }
    this.repo.excluirCategoria(id);
  }

  // ---------- Produtos ----------

  listar(params: ListarProdutosParams): Pagina<ProdutoDto> {
    const { linhas, total } = this.repo.listarProdutos(params);
    return {
      itens: this.montarDtos(this.repo, linhas, params),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
    };
  }

  obter(id: number): ProdutoDto {
    const linha = this.repo.produtoPorId(id);
    if (!linha) throw naoEncontrado('Produto');
    return this.montarDtos(this.repo, [linha])[0]!;
  }

  sugerirPrefixo(nome: string, ignorarProdutoId?: number): { prefixo: string } {
    return { prefixo: sugerirPrefixo(nome, this.repo.prefixosUsados(ignorarProdutoId)) };
  }

  criar(entrada: CriarProdutoInput): ProdutoDto {
    const id = this.db.transaction((tx) => {
      const repo = new ProdutosRepositorio(tx);
      this.validarCategoria(repo, entrada.categoriaId);
      if (repo.prefixoEmUso(entrada.prefixo)) throw prefixoEmUso();

      const agora = new Date().toISOString();
      const produto = repo.inserirProduto({
        prefixo: entrada.prefixo,
        categoriaId: entrada.categoriaId,
        nome: entrada.nome,
        nomeBusca: normalizarBusca(entrada.nome),
        marca: entrada.marca,
        marcaBusca: entrada.marca ? normalizarBusca(entrada.marca) : null,
        descricao: entrada.descricao,
        observacoes: entrada.observacoes,
        controle: entrada.controle,
        patrimoniado: entrada.controle === 'unidade' && entrada.patrimoniado,
        quantidadeTotal: entrada.controle === 'quantidade' ? entrada.quantidadeTotal : 0,
        ativo: entrada.ativo,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      repo.substituirPrecos(produto.id, entrada.precos);
      return produto.id;
    });
    return this.obter(id);
  }

  editar(id: number, entrada: EditarProdutoInput): ProdutoDto {
    this.db.transaction((tx) => {
      const repo = new ProdutosRepositorio(tx);
      const atual = repo.produtoPorId(id)?.produto;
      if (!atual) throw naoEncontrado('Produto');
      this.validarCategoria(repo, entrada.categoriaId);

      if (entrada.prefixo !== atual.prefixo) {
        if (atual.proximaUnidade > 1) {
          throw new ErroNegocio('Não dá para mudar o prefixo depois que existem unidades.', 409, {
            prefixo: 'O prefixo não muda depois da primeira unidade.',
          });
        }
        if (repo.prefixoEmUso(entrada.prefixo, id)) throw prefixoEmUso();
      }

      let patrimoniado = atual.patrimoniado;
      let quantidadeTotal = atual.quantidadeTotal;
      if (atual.controle === 'unidade') {
        patrimoniado = entrada.patrimoniado;
        const faltam = patrimoniado && !atual.patrimoniado ? repo.unidadesSemPatrimonio(id) : 0;
        if (faltam > 0) {
          throw new ErroNegocio(
            `${faltam} unidade${faltam === 1 ? '' : 's'} ainda não ${faltam === 1 ? 'tem' : 'têm'} patrimônio. Preencha antes de marcar o produto como patrimoniado.`,
            409,
            { patrimoniado: 'Há unidades sem patrimônio.' },
          );
        }
      } else {
        quantidadeTotal = entrada.quantidadeTotal;
        const t = repo.totaisAjustes([id]).get(id) ?? SEM_AJUSTES;
        const minimo = t.manutencaoAberta + t.baixas;
        if (quantidadeTotal < minimo) {
          throw new ErroNegocio(
            `A quantidade total não pode ser menor que ${minimo}: é o que já está em manutenção ou baixado.`,
            409,
            { quantidadeTotal: `Mínimo de ${minimo}.` },
          );
        }
      }

      repo.atualizarProduto(id, {
        prefixo: entrada.prefixo,
        categoriaId: entrada.categoriaId,
        nome: entrada.nome,
        nomeBusca: normalizarBusca(entrada.nome),
        marca: entrada.marca,
        marcaBusca: entrada.marca ? normalizarBusca(entrada.marca) : null,
        descricao: entrada.descricao,
        observacoes: entrada.observacoes,
        patrimoniado,
        quantidadeTotal,
        ativo: entrada.ativo,
      });
      repo.substituirPrecos(id, entrada.precos);
    });
    return this.obter(id);
  }

  async excluir(id: number): Promise<void> {
    const produto = this.repo.produtoPorId(id)?.produto;
    if (!produto) throw naoEncontrado('Produto');
    if (this.vinculos.produtoVinculado(id)) {
      throw new ErroNegocio(
        'Este produto está em orçamento ou contrato e não pode ser excluído. Dê baixa nas unidades ou desative o produto.',
        409,
      );
    }
    this.repo.excluirProduto(id);
    if (produto.fotoCaminho) await this.armazenamento?.remover(produto.fotoCaminho);
  }

  // ---------- Unidades (produtos controlados por unidade) ----------

  listarUnidades(produtoId: number, params: ListarUnidadesParams): Pagina<UnidadeDto> {
    if (!this.repo.produtoPorId(produtoId)) throw naoEncontrado('Produto');
    const { linhas, total } = this.repo.listarUnidades(produtoId, params);
    return {
      itens: linhas.map((u) => this.unidadeDto(u)),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
    };
  }

  /** Gera o código (prefixo + número) de cada unidade numa transação única. */
  criarUnidades(produtoId: number, entrada: CriarUnidadesInput): UnidadeDto[] {
    return this.db.transaction((tx) => {
      const repo = new ProdutosRepositorio(tx);
      const produto = repo.produtoPorId(produtoId)?.produto;
      if (!produto) throw naoEncontrado('Produto');
      if (produto.controle !== 'unidade') {
        throw new ErroNegocio('Este produto é controlado por quantidade, não por unidade.', 409);
      }

      const patrimonios = entrada.unidades.map((u) => u.patrimonio);
      if (produto.patrimoniado && patrimonios.some((p) => !p)) {
        throw new ErroNegocio('Este produto é patrimoniado: informe o patrimônio de todas as unidades.', 400, {
          patrimonio: 'Informe o patrimônio.',
        });
      }
      this.garantirPatrimoniosLivres(repo, patrimonios.filter((p): p is string => !!p));

      const agora = new Date().toISOString();
      const criadas = repo.inserirUnidades(
        entrada.unidades.map((u, i) => ({
          produtoId,
          codigo: codigoDaUnidade(produto.prefixo, produto.proximaUnidade + i),
          patrimonio: u.patrimonio,
          estado: 'ativo' as const,
          observacoes: u.observacoes,
          criadoEm: agora,
          atualizadoEm: agora,
        })),
      );
      repo.atualizarProduto(produtoId, { proximaUnidade: produto.proximaUnidade + entrada.unidades.length });
      return criadas.map((u) => this.unidadeDto(u));
    });
  }

  editarUnidade(id: number, entrada: EditarUnidadeInput): UnidadeDto {
    return this.db.transaction((tx) => {
      const repo = new ProdutosRepositorio(tx);
      const unidade = repo.unidadePorId(id);
      if (!unidade) throw naoEncontrado('Unidade');
      const produto = repo.produtoPorId(unidade.produtoId)!.produto;

      if (produto.patrimoniado && !entrada.patrimonio) {
        throw new ErroNegocio('Este produto é patrimoniado: o patrimônio é obrigatório.', 400, {
          patrimonio: 'Informe o patrimônio.',
        });
      }
      if (entrada.patrimonio && entrada.patrimonio !== unidade.patrimonio) {
        this.garantirPatrimoniosLivres(repo, [entrada.patrimonio], id);
      }
      const atualizada = repo.atualizarUnidade(id, {
        patrimonio: entrada.patrimonio,
        estado: entrada.estado,
        observacoes: entrada.observacoes,
      });
      return this.unidadeDto(atualizada!);
    });
  }

  excluirUnidade(id: number): void {
    if (!this.repo.unidadePorId(id)) throw naoEncontrado('Unidade');
    if (this.vinculos.unidadeVinculada(id)) {
      throw new ErroNegocio('Esta unidade está em orçamento ou contrato e não pode ser excluída. Dê baixa nela.', 409);
    }
    this.repo.excluirUnidade(id);
  }

  /**
   * Exclui várias unidades de um produto de uma vez. As que estão em contrato ficam (têm de levar baixa) e são
   * devolvidas no resultado; ids que não são deste produto são ignorados.
   */
  excluirUnidades(produtoId: number, entrada: ExcluirUnidadesInput): ExclusaoUnidadesDto {
    return this.db.transaction((tx) => {
      const repo = new ProdutosRepositorio(tx);
      if (!repo.produtoPorId(produtoId)) throw naoEncontrado('Produto');
      const alvo = entrada.ids ? repo.unidadesPorIds(produtoId, entrada.ids) : repo.unidadesDoFiltro(produtoId, entrada.filtro ?? {});
      const livres: number[] = [];
      const vinculadas: string[] = [];
      for (const u of alvo) {
        if (this.vinculos.unidadeVinculada(u.id)) vinculadas.push(u.codigo);
        else livres.push(u.id);
      }
      repo.excluirUnidades(livres);
      return { excluidas: livres.length, vinculadas };
    });
  }

  // ---------- Ajustes de estoque (produtos controlados por quantidade) ----------

  listarAjustes(produtoId: number, pagina: number, porPagina: number): Pagina<AjusteDto> {
    if (!this.repo.produtoPorId(produtoId)) throw naoEncontrado('Produto');
    const { linhas, total } = this.repo.listarAjustes(produtoId, pagina, porPagina);
    return {
      itens: linhas.map(({ ajuste, usuario }) => ({
        id: ajuste.id,
        produtoId: ajuste.produtoId,
        tipo: ajuste.tipo,
        quantidade: ajuste.quantidade,
        observacoes: ajuste.observacoes,
        criadoPor: usuario,
        criadoEm: ajuste.criadoEm,
      })),
      total,
      pagina,
      porPagina,
    };
  }

  criarAjuste(produtoId: number, entrada: CriarAjusteInput, usuarioId: number): ProdutoDto {
    this.db.transaction((tx) => {
      const repo = new ProdutosRepositorio(tx);
      const produto = repo.produtoPorId(produtoId)?.produto;
      if (!produto) throw naoEncontrado('Produto');
      if (produto.controle !== 'quantidade') {
        throw new ErroNegocio('Este produto é controlado por unidade. Mude o estado de cada unidade.', 409);
      }

      const t = repo.totaisAjustes([produtoId]).get(produtoId) ?? SEM_AJUSTES;
      const livres = produto.quantidadeTotal - t.manutencaoAberta - t.baixas;
      const q = entrada.quantidade;
      if (entrada.tipo === 'ativo' && q > t.manutencaoAberta) {
        throw new ErroNegocio(`Só há ${t.manutencaoAberta} em manutenção.`, 409, { quantidade: 'Quantidade acima da manutenção.' });
      }
      if (entrada.tipo !== 'ativo' && q > livres) {
        throw new ErroNegocio(
          `Só há ${livres} disponível${livres === 1 ? '' : 'is'} no estoque. Para dar baixa em itens da manutenção, devolva-os ao estoque primeiro.`,
          409,
          { quantidade: 'Quantidade acima do estoque disponível.' },
        );
      }
      repo.inserirAjuste({
        produtoId,
        tipo: entrada.tipo,
        quantidade: q,
        observacoes: entrada.observacoes,
        criadoPor: usuarioId,
        criadoEm: new Date().toISOString(),
      });
    });
    return this.obter(produtoId);
  }

  // ---------- Apoio ----------

  private validarCategoria(repo: ProdutosRepositorio, categoriaId: number | null): void {
    if (categoriaId !== null && !repo.categoriaPorId(categoriaId)) {
      throw new ErroNegocio('Categoria não encontrada.', 400, { categoriaId: 'Escolha uma categoria da lista.' });
    }
  }

  private garantirPatrimoniosLivres(repo: ProdutosRepositorio, patrimonios: string[], ignorarUnidadeId?: number): void {
    const repetidos = patrimonios.filter((p, i) => patrimonios.indexOf(p) !== i);
    const emUso = repo.patrimoniosEmUso(patrimonios, ignorarUnidadeId);
    const problemas = [...new Set([...repetidos, ...emUso])];
    if (problemas.length > 0) {
      throw new ErroNegocio(
        `Patrimônio já usado: ${problemas.slice(0, 5).join(', ')}${problemas.length > 5 ? '...' : ''}.`,
        409,
        { patrimonio: 'Esse patrimônio já está em uso.' },
      );
    }
  }

  private unidadeDto(u: UnidadeRow): UnidadeDto {
    return {
      id: u.id,
      produtoId: u.produtoId,
      codigo: u.codigo,
      patrimonio: u.patrimonio,
      estado: u.estado,
      observacoes: u.observacoes,
      vinculada: this.vinculos.unidadeVinculada(u.id),
      criadoEm: u.criadoEm,
    };
  }

  /** Monta os DTOs da página com poucas consultas (preços, unidades e ajustes agrupados). */
  private montarDtos(repo: ProdutosRepositorio, linhas: ProdutoComCategoria[], params?: ListarProdutosParams): ProdutoDto[] {
    const ids = linhas.map((l) => l.produto.id);
    const precos = repo.precosDosProdutos(ids);
    const unidadesPorProduto = repo.contagemUnidades(ids);
    const ajustesPorProduto = repo.totaisAjustes(ids);
    const disponibilidade =
      params?.disponivelDe && params.disponivelAte
        ? new DisponibilidadeServico(this.db, this.contratos).consultar(ids, params.disponivelDe, params.disponivelAte, hojeIso(this.relogio))
        : null;

    return linhas.map(({ produto: p, categoriaNome }) => {
      const preco = precos.get(p.id) ?? {};
      const precosDto: Precos = montarPrecos(preco);
      let estoque;
      if (p.controle === 'unidade') {
        const c = unidadesPorProduto.get(p.id) ?? SEM_UNIDADES;
        estoque = { total: c.ativo + c.manutencao + c.baixa, ativas: c.ativo, manutencao: c.manutencao, baixa: c.baixa };
      } else {
        const a = ajustesPorProduto.get(p.id) ?? SEM_AJUSTES;
        estoque = {
          total: p.quantidadeTotal,
          ativas: Math.max(0, p.quantidadeTotal - a.manutencaoAberta - a.baixas),
          manutencao: a.manutencaoAberta,
          baixa: a.baixas,
        };
      }
      const dto: ProdutoDto = {
        id: p.id,
        prefixo: p.prefixo,
        nome: p.nome,
        marca: p.marca,
        categoriaId: p.categoriaId,
        categoriaNome,
        descricao: p.descricao,
        observacoes: p.observacoes,
        controle: p.controle,
        patrimoniado: p.patrimoniado,
        quantidadeTotal: p.quantidadeTotal,
        ativo: p.ativo,
        temFoto: p.fotoCaminho !== null,
        precos: precosDto,
        estoque,
        prefixoTravado: p.proximaUnidade > 1,
        vinculado: this.vinculos.produtoVinculado(p.id),
        criadoEm: p.criadoEm,
        atualizadoEm: p.atualizadoEm,
      };
      if (disponibilidade) dto.disponivelNaFaixa = disponibilidade.get(p.id)?.disponivel ?? 0;
      return dto;
    });
  }
}

function prefixoEmUso(): ErroNegocio {
  return new ErroNegocio('Já existe um produto com esse prefixo.', 409, { prefixo: 'Esse prefixo já está em uso.' });
}
