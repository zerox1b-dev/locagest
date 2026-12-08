import { createHash } from 'node:crypto';
import {
  comporPeriodo,
  orcamentoPodeArquivar,
  TEXTO_PERIODOS,
  formatarDataIso,
  montarPrecos,
  somarDias,
  subtotalDoItem,
  totaisDoOrcamento,
  totalDoItem,
  type ConsultaDisponibilidadeParams,
  type DocumentoGeradoDto,
  type ItemOrcamentoDto,
  type ListarOrcamentosParams,
  type OrcamentoDto,
  type OrcamentoResumoDto,
  type Pagina,
  type ProdutoDisponivelDto,
  type ReservaDto,
  type SalvarOrcamentoInput,
  type StatusOrcamento,
} from '@locagest/shared';
import { eq } from 'drizzle-orm';
import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import { type OrcamentoRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { aparenciaDoPdf, carregarEmpresaPdf } from '../../pdf/comum';
import { montarHtmlOrcamento } from '../../pdf/orcamento-html';
import type { GeradorPdf } from '../../pdf/gerador';
import { DisponibilidadeServico, semContratos, type EstoqueEmContratos } from '../estoque/disponibilidade';
import { enderecoEmLinha } from '../clientes/endereco';
import { ProdutosRepositorio } from '../produtos/repositorio';
import { ConfiguracoesRepositorio } from '../sistema/configuracoes';
import { hojeIso, relogioDoSistema, type Relogio } from '../sistema/relogio';
import { OrcamentosRepositorio, type ItemGravado, type NovoItem } from './repositorio';

export interface DependenciasOrcamentos {
  gerador: GeradorPdf;
  armazenamento: Armazenamento;
  contratos?: EstoqueEmContratos;
  relogio?: Relogio;
}

const ESTADOS_EDITAVEIS: StatusOrcamento[] = ['rascunho', 'gerado', 'expirado'];

export class OrcamentosServico {
  private readonly contratos: EstoqueEmContratos;
  private readonly relogio: Relogio;
  private readonly gerador: GeradorPdf;
  private readonly armazenamento: Armazenamento;

  constructor(
    private readonly db: Db,
    deps: DependenciasOrcamentos,
  ) {
    this.contratos = deps.contratos ?? semContratos;
    this.relogio = deps.relogio ?? relogioDoSistema;
    this.gerador = deps.gerador;
    this.armazenamento = deps.armazenamento;
  }

  private hoje = () => hojeIso(this.relogio);
  private agoraIso = () => this.relogio().toISOString();
  private get repo() {
    return new OrcamentosRepositorio(this.db);
  }
  private disponibilidade(executor: Db | Parameters<Parameters<Db['transaction']>[0]>[0] = this.db) {
    return new DisponibilidadeServico(executor, this.contratos);
  }

  // ---------- Consultas ----------

  /** Valores iniciais de um orçamento novo, vindos das configurações. */
  padroes(): { validadeAte: string; reservaDias: number; hoje: string } {
    const config = new ConfiguracoesRepositorio(this.db);
    const hoje = this.hoje();
    return {
      hoje,
      validadeAte: somarDias(hoje, config.numero('orcamento.validade_dias')),
      reservaDias: config.numero('reserva.dias_apos_aprovar'),
    };
  }

  listar(params: ListarOrcamentosParams): Pagina<OrcamentoResumoDto> {
    const hoje = this.hoje();
    const { linhas, total } = this.repo.listar(params, hoje);
    return {
      itens: linhas.map(({ orcamento, clienteNome }) => this.resumo(orcamento, clienteNome, hoje)),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
    };
  }

  obter(id: number): OrcamentoDto {
    const o = this.repo.porId(id);
    if (!o) throw naoEncontrado('Orçamento');
    return this.montar(this.repo, o);
  }

  /** Produtos ativos com quantos estão livres no período (para escolher o que entra no orçamento). */
  produtosDisponiveis(params: ConsultaDisponibilidadeParams): Pagina<ProdutoDisponivelDto> {
    this.validarPeriodo(params.inicio, params.fim);
    const repoProdutos = new ProdutosRepositorio(this.db);
    const { linhas, total } = repoProdutos.listarProdutos({
      pagina: params.pagina,
      porPagina: params.porPagina,
      busca: params.busca,
      situacao: 'ativos',
      ordem: 'nome',
      direcao: 'asc',
    });
    const ids = linhas.map((l) => l.produto.id);
    const precos = repoProdutos.precosDosProdutos(ids);
    const disp = this.disponibilidade().consultar(ids, params.inicio, params.fim, this.hoje(), {
      ignorarOrcamentoId: params.ignorarOrcamentoId,
      ignorarContratoId: params.ignorarContratoId,
    });
    return {
      itens: linhas.map(({ produto: p, categoriaNome }) => {
        const d = disp.get(p.id);
        const preco = precos.get(p.id) ?? {};
        return {
          id: p.id,
          nome: p.nome,
          prefixo: p.prefixo,
          marca: p.marca,
          categoriaNome,
          controle: p.controle,
          temFoto: p.fotoCaminho !== null,
          atualizadoEm: p.atualizadoEm,
          precos: montarPrecos(preco),
          disponivel: d?.disponivel ?? 0,
          emEstoque: d?.emEstoque ?? 0,
        };
      }),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
    };
  }

  /** Disponível de cada produto informado no período (para a tela atualizar os itens quando as datas mudam). */
  disponibilidadeDeProdutos(
    produtoIds: number[],
    inicio: string,
    fim: string,
    ignorar: { ignorarOrcamentoId?: number; ignorarContratoId?: number } = {},
  ): Record<number, number> {
    this.validarPeriodo(inicio, fim);
    const disp = this.disponibilidade().consultar(produtoIds, inicio, fim, this.hoje(), ignorar);
    return Object.fromEntries(produtoIds.map((id) => [id, disp.get(id)?.disponivel ?? 0]));
  }

  // ---------- Criar, editar, excluir ----------

  criar(entrada: SalvarOrcamentoInput, usuarioId: number): OrcamentoDto {
    const id = this.db.transaction((tx) => {
      const repo = new OrcamentosRepositorio(tx);
      const totais = this.validarEntrada(tx, entrada, null);
      const agora = this.agoraIso();
      const numero = repo.proximoNumero(Number(this.hoje().slice(0, 4)));
      const o = repo.inserir({
        numero,
        clienteId: entrada.clienteId,
        status: 'rascunho',
        validadeAte: entrada.validadeAte,
        inicioPrevisto: entrada.inicioPrevisto,
        fimPrevisto: entrada.fimPrevisto,
        meiaDiariaDe: entrada.meiaDiariaDe,
        meiaDiariaAte: entrada.meiaDiariaAte,
        observacoes: entrada.observacoes,
        ...totais,
        criadoPor: usuarioId,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      repo.substituirItens(o.id, entrada.itens as NovoItem[]);
      return o.id;
    });
    return this.obter(id);
  }

  /** Editar um orçamento já gerado o devolve a rascunho: o PDF antigo não vale mais como a versão final. */
  editar(id: number, entrada: SalvarOrcamentoInput): OrcamentoDto {
    this.db.transaction((tx) => {
      const repo = new OrcamentosRepositorio(tx);
      const atual = repo.porId(id);
      if (!atual) throw naoEncontrado('Orçamento');
      this.naoArquivado(atual);
      const situacao = this.statusDe(atual, this.hoje());
      if (!ESTADOS_EDITAVEIS.includes(situacao)) {
        throw new ErroNegocio(
          situacao === 'aprovado'
            ? 'Orçamento aprovado não pode ser editado. Recuse este e faça um novo, se precisar mudar.'
            : 'Orçamento recusado não pode ser editado.',
          409,
        );
      }
      const totais = this.validarEntrada(tx, entrada, atual);
      repo.atualizar(id, {
        clienteId: entrada.clienteId,
        status: 'rascunho',
        validadeAte: entrada.validadeAte,
        inicioPrevisto: entrada.inicioPrevisto,
        fimPrevisto: entrada.fimPrevisto,
        meiaDiariaDe: entrada.meiaDiariaDe,
        meiaDiariaAte: entrada.meiaDiariaAte,
        observacoes: entrada.observacoes,
        ...totais,
      });
      repo.substituirItens(id, entrada.itens as NovoItem[]);
    });
    return this.obter(id);
  }

  /**
   * Exclusão definitiva: só de orçamento já arquivado (não há botão de excluir na lista normal; arquivar vem antes). Leva junto os PDFs
   * guardados. Um orçamento que deu origem a contrato só sai depois que o contrato for excluído.
   */
  async excluir(id: number): Promise<void> {
    const o = this.repo.porId(id);
    if (!o) throw naoEncontrado('Orçamento');
    if (!o.arquivadoEm) throw new ErroNegocio('Arquive o orçamento antes: a exclusão só existe na lista de arquivados.', 409);
    const numero = this.repo.numeroDeContratoDoOrcamento(id);
    if (numero) throw new ErroNegocio(`Este orçamento deu origem ao contrato ${numero}. Exclua o contrato antes.`, 409);
    const caminhos = this.repo.documentosDoOrcamento(id).map(({ documento }) => documento.caminho);
    for (const caminho of caminhos) {
      try {
        await this.armazenamento.remover(caminho);
      } catch {
        throw new ErroNegocio('Não foi possível remover todos os arquivos do orçamento. A exclusão foi cancelada.', 500);
      }
    }
    this.db.transaction((tx) => {
      const repo = new OrcamentosRepositorio(tx);
      repo.removerDocumentos(id);
      repo.excluir(id);
    });
  }

  // ---------- PDF ----------

  /** Valida, gera o PDF (nova versão) e marca o orçamento como gerado. Não reserva estoque. */
  async gerarPdf(id: number, usuarioId: number): Promise<OrcamentoDto> {
    const hoje = this.hoje();
    const o = this.repo.porId(id);
    if (!o) throw naoEncontrado('Orçamento');
    this.naoArquivado(o);
    if (o.status !== 'rascunho' && o.status !== 'gerado') {
      throw new ErroNegocio('Só dá para gerar o PDF de orçamento em rascunho ou já gerado.', 409);
    }
    this.conferirPronto(this.db, o, hoje);

    const dto = this.montar(this.repo, o);
    const versao = this.repo.proximaVersaoDoDocumento(id);
    const html = montarHtmlOrcamento({
      numero: o.numero,
      versao,
      geradoEm: this.relogio(),
      validadeAte: o.validadeAte,
      inicioPrevisto: o.inicioPrevisto,
      fimPrevisto: o.fimPrevisto,
      meiaDiariaDe: o.meiaDiariaDe,
      meiaDiariaAte: o.meiaDiariaAte,
      observacoes: o.observacoes,
      itens: dto.itens,
      subtotalCentavos: o.subtotalCentavos,
      descontoCentavos: o.descontoCentavos,
      entregaCentavos: o.entregaCentavos,
      totalCentavos: o.totalCentavos,
      cliente: {
        tipo: dto.cliente.tipo,
        documento: dto.cliente.documento,
        nome: dto.cliente.nome,
        nomeFantasia: dto.cliente.nomeFantasia,
        telefone: dto.cliente.telefone,
        email: dto.cliente.email,
        endereco: enderecoEmLinha(this.repo.cliente(o.clienteId)!),
      },
      empresa: await carregarEmpresaPdf(this.db, this.armazenamento),
      ...aparenciaDoPdf(this.db),
    });
    const pdf = await this.gerador.gerar(html);

    // Chave nova a cada geração: o arquivo anterior nunca é sobrescrito.
    const caminho = `orcamentos/${id}/orcamento-v${versao}.pdf`;
    await this.armazenamento.salvar(caminho, pdf);

    try {
      this.db.transaction((tx) => {
        const repo = new OrcamentosRepositorio(tx);
        const atual = repo.porId(id);
        if (!atual || atual.atualizadoEm !== o.atualizadoEm) {
          throw new ErroNegocio('O orçamento foi alterado enquanto o PDF era gerado. Gere de novo.', 409);
        }
        repo.inserirDocumento({
          tipo: 'orcamento',
          referenciaId: id,
          versao: repo.proximaVersaoDoDocumento(id),
          caminho,
          hash: createHash('sha256').update(pdf).digest('hex'),
          tamanhoBytes: pdf.length,
          geradoEm: this.agoraIso(),
          geradoPor: usuarioId,
        });
        repo.atualizar(id, { status: 'gerado' });
      });
    } catch (erro) {
      await this.armazenamento.remover(caminho);
      throw erro;
    }
    return this.obter(id);
  }

  async arquivoDoDocumento(documentoId: number): Promise<{ conteudo: Buffer; nome: string }> {
    const repo = this.repo;
    const doc = repo.documentoPorId(documentoId);
    if (!doc || doc.tipo !== 'orcamento') throw naoEncontrado('Documento');
    const o = repo.porId(doc.referenciaId);
    const conteudo = await this.armazenamento.ler(doc.caminho);
    if (!o || !conteudo) throw naoEncontrado('Arquivo');
    return { conteudo, nome: `${o.numero}${doc.versao > 1 ? `-v${doc.versao}` : ''}.pdf` };
  }

  /** O PDF mais recente do orçamento. */
  async arquivoAtual(orcamentoId: number): Promise<{ conteudo: Buffer; nome: string }> {
    if (!this.repo.porId(orcamentoId)) throw naoEncontrado('Orçamento');
    const [maisRecente] = this.repo.documentosDoOrcamento(orcamentoId);
    if (!maisRecente) throw new ErroNegocio('Este orçamento ainda não teve o PDF gerado.', 404);
    return this.arquivoDoDocumento(maisRecente.documento.id);
  }

  // ---------- Aprovação, recusa e reserva ----------

  /**
   * Aprovar **reserva** as quantidades por alguns dias corridos (padrão 7). A disponibilidade é
   * conferida de novo, na mesma transação, para duas pessoas não reservarem o mesmo estoque.
   */
  aprovar(id: number): OrcamentoDto {
    this.db.transaction((tx) => {
      const repo = new OrcamentosRepositorio(tx);
      const o = repo.porId(id);
      if (!o) throw naoEncontrado('Orçamento');
      this.naoArquivado(o);
      const hoje = this.hoje();
      const situacao = this.statusDe(o, hoje);
      if (situacao === 'aprovado') throw new ErroNegocio('Este orçamento já está aprovado.', 409);
      if (situacao === 'expirado') {
        throw new ErroNegocio('A validade deste orçamento já passou. Edite a validade e gere o PDF de novo antes de aprovar.', 409);
      }
      if (situacao !== 'gerado') {
        throw new ErroNegocio(
          situacao === 'rascunho' ? 'Gere o PDF do orçamento antes de aprovar.' : 'Orçamento recusado não pode ser aprovado.',
          409,
        );
      }
      this.conferirDisponibilidade(tx, repo, o, hoje, 'aprovar');
      const dias = new ConfiguracoesRepositorio(tx).numero('reserva.dias_apos_aprovar');
      repo.atualizar(id, {
        status: 'aprovado',
        aprovadoEm: this.agoraIso(),
        reservaAprovacaoAte: somarDias(hoje, dias),
        reservaLiberadaEm: null,
      });
    });
    return this.obter(id);
  }

  /** Recusar (ou cancelar um aprovado): sai de aprovado, então a reserva termina junto. */
  recusar(id: number): OrcamentoDto {
    const repo = this.repo;
    const o = repo.porId(id);
    if (!o) throw naoEncontrado('Orçamento');
    const situacao = this.statusDe(o, this.hoje());
    if (situacao !== 'gerado' && situacao !== 'aprovado' && situacao !== 'expirado') {
      throw new ErroNegocio('Só dá para recusar orçamento já gerado.', 409);
    }
    repo.atualizar(id, { status: 'recusado' });
    return this.obter(id);
  }

  /** Arquivar só some da lista normal: o orçamento fica guardado e pode voltar (desarquivar). */
  arquivar(id: number): OrcamentoDto {
    const o = this.repo.porId(id);
    if (!o) throw naoEncontrado('Orçamento');
    if (o.arquivadoEm) throw new ErroNegocio('Este orçamento já está arquivado.', 409);
    const comContrato = this.repo.contratoDoOrcamento(o.id) !== null;
    if (!orcamentoPodeArquivar(this.statusDe(o, this.hoje()), comContrato)) {
      throw new ErroNegocio('Só dá para arquivar orçamento em rascunho, recusado, expirado ou aprovado que já virou contrato.', 409);
    }
    this.repo.atualizar(id, { arquivadoEm: this.agoraIso() });
    return this.obter(id);
  }

  desarquivar(id: number): OrcamentoDto {
    const o = this.repo.porId(id);
    if (!o) throw naoEncontrado('Orçamento');
    if (!o.arquivadoEm) throw new ErroNegocio('Este orçamento não está arquivado.', 409);
    this.repo.atualizar(id, { arquivadoEm: null });
    return this.obter(id);
  }

  /** Arquivado fica parado: para mexer nele, desarquive antes. */
  private naoArquivado(o: OrcamentoRow): void {
    if (o.arquivadoEm) throw new ErroNegocio('Este orçamento está arquivado. Desarquive antes de mexer nele.', 409);
  }

  liberarReserva(id: number): OrcamentoDto {
    const repo = this.repo;
    const o = repo.porId(id);
    if (!o) throw naoEncontrado('Orçamento');
    if (!this.reserva(o, this.hoje()).ativa) throw new ErroNegocio('Não há reserva ativa neste orçamento.', 409);
    repo.atualizar(id, { reservaLiberadaEm: this.agoraIso() });
    return this.obter(id);
  }

  // ---------- Regras ----------

  private validarPeriodo(inicio: string, fim: string): void {
    if (!comporPeriodo(inicio, fim)) {
      throw new ErroNegocio('A data final não pode ser antes da inicial.', 400, { fim: 'A data final não pode ser antes da inicial.' });
    }
  }

  /** Confere cliente, produtos, descontos e disponibilidade, e devolve os totais calculados. */
  private validarEntrada(executor: Parameters<Parameters<Db['transaction']>[0]>[0], entrada: SalvarOrcamentoInput, atual: OrcamentoRow | null) {
    const repo = new OrcamentosRepositorio(executor);
    const cliente = repo.cliente(entrada.clienteId);
    if (!cliente) throw new ErroNegocio('Cliente não encontrado.', 400, { clienteId: 'Escolha um cliente da lista.' });
    if (!cliente.ativo && atual?.clienteId !== cliente.id) {
      throw new ErroNegocio('Este cliente está inativo.', 400, { clienteId: 'Cliente inativo.' });
    }

    const itensAtuais = new Set((atual ? repo.itensDosOrcamentos([atual.id]).get(atual.id) ?? [] : []).map((i) => i.produtoId));
    const repoProdutos = new ProdutosRepositorio(executor);
    const problemas: Record<string, string> = {};
    entrada.itens.forEach((item, i) => {
      const p = repoProdutos.produtoPorId(item.produtoId)?.produto;
      if (!p) problemas[`itens.${i}.produtoId`] = 'Produto não encontrado.';
      else if (!p.ativo && !itensAtuais.has(p.id)) problemas[`itens.${i}.produtoId`] = `${p.nome} está inativo.`;
      const subtotal = subtotalDoItem(item);
      if (item.descontoCentavos > subtotal) problemas[`itens.${i}.descontoCentavos`] = 'O desconto passa do valor do item.';
    });
    if (Object.keys(problemas).length > 0) {
      throw new ErroNegocio(Object.values(problemas)[0]!, 400, problemas);
    }

    const totais = totaisDoOrcamento(entrada.itens, entrada.descontoCentavos, entrada.entregaCentavos);
    if (entrada.descontoCentavos > totais.subtotalCentavos) {
      throw new ErroNegocio('O desconto passa do valor do orçamento.', 400, { descontoCentavos: 'O desconto passa do valor do orçamento.' });
    }

    this.validarPeriodo(entrada.inicioPrevisto, entrada.fimPrevisto);
    const disp = this.disponibilidade(executor).consultar(
      entrada.itens.map((i) => i.produtoId),
      entrada.inicioPrevisto,
      entrada.fimPrevisto,
      this.hoje(),
      { ignorarOrcamentoId: atual?.id },
    );
    const faltas: Record<string, string> = {};
    entrada.itens.forEach((item, i) => {
      const livre = disp.get(item.produtoId)?.disponivel ?? 0;
      if (item.quantidade > livre) {
        const nome = repoProdutos.produtoPorId(item.produtoId)!.produto.nome;
        faltas[`itens.${i}.quantidade`] = `${nome}: só ${livre} disponível${livre === 1 ? '' : 'is'} neste período.`;
      }
    });
    if (Object.keys(faltas).length > 0) {
      throw new ErroNegocio(Object.values(faltas).join(' '), 409, faltas);
    }
    return totais;
  }

  /** Um orçamento só vira PDF com itens, composição de período, preços e validade em dia. */
  private conferirPronto(executor: Db, o: OrcamentoRow, hoje: string): void {
    const repo = new OrcamentosRepositorio(executor);
    if (o.validadeAte < hoje) {
      throw new ErroNegocio('A validade deste orçamento já passou. Edite a validade antes de gerar o PDF.', 409);
    }
    const itens = repo.itensDosOrcamentos([o.id]).get(o.id) ?? [];
    if (itens.length === 0) throw new ErroNegocio('Adicione ao menos um produto antes de gerar o PDF.', 409);
    for (const item of itens) {
      const usados = item.periodos.filter((p) => p.quantidade > 0);
      if (usados.length === 0) {
        throw new ErroNegocio(`${item.produtoNome}: defina os períodos cobrados (${TEXTO_PERIODOS}).`, 409);
      }
      if (usados.some((p) => p.valorUnitarioCentavos <= 0)) {
        throw new ErroNegocio(`${item.produtoNome}: informe o valor de cada período cobrado.`, 409);
      }
    }
    if (o.totalCentavos <= 0) throw new ErroNegocio('O total do orçamento precisa ser maior que zero.', 409);
    this.conferirDisponibilidade(executor, repo, o, hoje, 'gerar');
  }

  private conferirDisponibilidade(
    executor: Parameters<Parameters<Db['transaction']>[0]>[0] | Db,
    repo: OrcamentosRepositorio,
    o: OrcamentoRow,
    hoje: string,
    acao: 'gerar' | 'aprovar',
  ): void {
    const itens = repo.itensDosOrcamentos([o.id]).get(o.id) ?? [];
    const disp = this.disponibilidade(executor).consultar(
      itens.map((i) => i.produtoId),
      o.inicioPrevisto,
      o.fimPrevisto,
      hoje,
      { ignorarOrcamentoId: o.id },
    );
    const faltas = itens
      .filter((i) => i.quantidade > (disp.get(i.produtoId)?.disponivel ?? 0))
      .map((i) => `${i.produtoNome} (pedido ${i.quantidade}, disponível ${disp.get(i.produtoId)?.disponivel ?? 0})`);
    if (faltas.length > 0) {
      throw new ErroNegocio(
        `Não há estoque suficiente de ${faltas.join(', ')} em ${formatarDataIso(o.inicioPrevisto)} a ${formatarDataIso(o.fimPrevisto)}. Outro orçamento aprovado ou contrato já usa esse estoque; ajuste as quantidades${acao === 'aprovar' ? ' e gere o PDF de novo' : ''}.`,
        409,
      );
    }
  }

  // ---------- Montagem de respostas ----------

  /** Um orçamento gerado com a validade vencida aparece como expirado. */
  private statusDe(o: OrcamentoRow, hoje: string): StatusOrcamento {
    return o.status === 'gerado' && o.validadeAte < hoje ? 'expirado' : o.status;
  }

  private reserva(o: OrcamentoRow, hoje: string): ReservaDto {
    const ativa =
      o.status === 'aprovado' && o.reservaLiberadaEm === null && o.reservaAprovacaoAte !== null && hoje <= o.reservaAprovacaoAte;
    return { ativa, ate: o.reservaAprovacaoAte, liberadaEm: o.reservaLiberadaEm };
  }

  private resumo(o: OrcamentoRow, clienteNome: string, hoje: string): OrcamentoResumoDto {
    return {
      id: o.id,
      numero: o.numero,
      status: this.statusDe(o, hoje),
      clienteId: o.clienteId,
      clienteNome,
      validadeAte: o.validadeAte,
      inicioPrevisto: o.inicioPrevisto,
      fimPrevisto: o.fimPrevisto,
      totalCentavos: o.totalCentavos,
      criadoEm: o.criadoEm,
      reserva: this.reserva(o, hoje),
      arquivadoEm: o.arquivadoEm,
    };
  }

  private montar(repo: OrcamentosRepositorio, o: OrcamentoRow): OrcamentoDto {
    const hoje = this.hoje();
    const cliente = repo.cliente(o.clienteId)!;
    const itens: ItemOrcamentoDto[] = (repo.itensDosOrcamentos([o.id]).get(o.id) ?? []).map((i: ItemGravado) => ({
      ...i,
      subtotalCentavos: subtotalDoItem(i),
      totalCentavos: totalDoItem(i),
    }));
    const documentos: DocumentoGeradoDto[] = repo.documentosDoOrcamento(o.id).map(({ documento, usuario }, indice) => ({
      id: documento.id,
      versao: documento.versao,
      geradoEm: documento.geradoEm,
      geradoPor: usuario,
      tamanhoBytes: documento.tamanhoBytes,
      atual: indice === 0,
    }));
    return {
      ...this.resumo(o, cliente.nome, hoje),
      cliente: {
        id: cliente.id,
        tipo: cliente.tipo,
        documento: cliente.documento,
        nome: cliente.nome,
        nomeFantasia: cliente.nomeFantasia,
        email: cliente.email,
        telefone: cliente.telefone,
        cidade: cliente.cidade,
        uf: cliente.uf,
        ativo: cliente.ativo,
      },
      meiaDiariaDe: o.meiaDiariaDe,
      meiaDiariaAte: o.meiaDiariaAte,
      observacoes: o.observacoes,
      subtotalCentavos: o.subtotalCentavos,
      descontoCentavos: o.descontoCentavos,
      entregaCentavos: o.entregaCentavos,
      itens,
      documentos,
      aprovadoEm: o.aprovadoEm,
      contrato: repo.contratoDoOrcamento(o.id),
      criadoPor: repo.criadorDoOrcamento(o.criadoPor),
      atualizadoEm: o.atualizadoEm,
    };
  }
}
