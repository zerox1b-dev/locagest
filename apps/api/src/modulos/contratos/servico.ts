import { createHash } from 'node:crypto';
import {
  analisarModelo,
  comporPeriodo,
  contratoPodeArquivar,
  TEXTO_PERIODOS,
  descreverCaucao,
  descreverJuros,
  descreverMulta,
  diferencaEmDias,
  formatarDataIso,
  subtotalDoItem,
  totaisDoOrcamento,
  totalDoItem,
  type CondicoesContrato,
  type ContratoDto,
  type ContratoResumoDto,
  type DocumentoContratoDto,
  type EncerrarContratoInput,
  type ItemContratoDto,
  type ListarContratosParams,
  type Pagina,
  type PadroesContratoDto,
  type PreviaModeloDto,
  type RenovarContratoInput,
  type SalvarCondicoesInput,
  type SalvarTestemunhasInput,
  type SalvarContratoInput,
  type UnidadeLivreDto,
  type UnidadesLivresParams,
} from '@locagest/shared';
import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import type { ContratoRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { aparenciaDoPdf, carregarEmpresaPdf } from '../../pdf/comum';
import { montarHtmlContrato } from '../../pdf/contrato-html';
import type { GeradorPdf } from '../../pdf/gerador';
import { enderecoEmLinha } from '../clientes/endereco';
import { DisponibilidadeServico } from '../estoque/disponibilidade';
import { ModelosContratoRepositorio } from '../modelos-contrato/repositorio';
import { renderizarCorpo, valoresDoContrato, type DadosContrato } from '../modelos-contrato/render';
import { OrcamentosRepositorio } from '../orcamentos/repositorio';
import { ProdutosRepositorio } from '../produtos/repositorio';
import { ConfiguracoesRepositorio } from '../sistema/configuracoes';
import { hojeIso, relogioDoSistema, type Relogio } from '../sistema/relogio';
import { ContratosEstoque } from './estoque';
import { ContratosRepositorio, type ItemContratoGravado, type NovoItemContrato } from './repositorio';

type Executor = Db | Parameters<Parameters<Db['transaction']>[0]>[0];

export interface DependenciasContratos {
  gerador: GeradorPdf;
  armazenamento: Armazenamento;
  relogio?: Relogio;
}

/** Tipo do arquivo assinado, conferido pelo conteúdo e não pelo que o navegador informou. */
export type TipoAnexo = { tipo: string; extensao: string };

export class ContratosServico {
  private readonly relogio: Relogio;
  private readonly gerador: GeradorPdf;
  private readonly armazenamento: Armazenamento;

  constructor(
    private readonly db: Db,
    deps: DependenciasContratos,
  ) {
    this.relogio = deps.relogio ?? relogioDoSistema;
    this.gerador = deps.gerador;
    this.armazenamento = deps.armazenamento;
  }

  private hoje = () => hojeIso(this.relogio);
  private agoraIso = () => this.relogio().toISOString();
  private get repo() {
    return new ContratosRepositorio(this.db);
  }
  private disponibilidade(executor: Executor = this.db) {
    return new DisponibilidadeServico(executor, new ContratosEstoque(this.db, this.hoje));
  }

  // ---------- Consultas ----------

  /** Condições sugeridas para um contrato novo, vindas das configurações. */
  padroes(): PadroesContratoDto {
    const config = new ConfiguracoesRepositorio(this.db);
    return {
      hoje: this.hoje(),
      padroes: {
        multaPercentualBp: config.numeroOuZero('contrato.multa_percentual_bp'),
        jurosMoraBp: config.numeroOuZero('contrato.juros_mora_bp'),
        caucaoPercentualBp: config.numeroOuZero('contrato.caucao_percentual_bp'),
      },
    };
  }

  listar(params: ListarContratosParams): Pagina<ContratoResumoDto> {
    const hoje = this.hoje();
    const { linhas, total } = this.repo.listar(params, hoje);
    return {
      itens: linhas.map(({ contrato, clienteNome, orcamentoNumero }) => this.resumo(contrato, clienteNome, orcamentoNumero, hoje)),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
    };
  }

  async obter(id: number): Promise<ContratoDto> {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    return this.montar(c);
  }

  /** Unidades do produto que podem entrar no contrato neste período (ativas e fora de outros contratos). */
  unidadesLivres(params: UnidadesLivresParams): Pagina<UnidadeLivreDto> {
    this.validarPeriodo(params.inicio, params.fim);
    const produto = new ProdutosRepositorio(this.db).produtoPorId(params.produtoId)?.produto;
    if (!produto) throw naoEncontrado('Produto');
    if (produto.controle !== 'unidade') throw new ErroNegocio('Este produto é controlado por quantidade, sem unidades.', 409);
    const { linhas, total } = this.repo.unidadesLivres(params.produtoId, params.inicio, params.fim, this.hoje(), {
      ignorarContratoId: params.ignorarContratoId,
      busca: params.busca,
      limite: params.porPagina,
      deslocamento: (params.pagina - 1) * params.porPagina,
    });
    return { itens: linhas, total, pagina: params.pagina, porPagina: params.porPagina };
  }

  // ---------- Criar, editar, excluir ----------

  criar(entrada: SalvarContratoInput, usuarioId: number): Promise<ContratoDto> {
    const id = this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      this.validarOrigem(tx, entrada, null);
      const totais = this.validarDados(tx, entrada, null);
      const agora = this.agoraIso();
      const c = repo.inserir({
        numero: repo.proximoNumero(Number(this.hoje().slice(0, 4))),
        clienteId: entrada.clienteId,
        orcamentoId: entrada.orcamentoId,
        status: 'rascunho',
        inicioEm: entrada.inicioEm,
        vencimentoEm: entrada.vencimentoEm,
        meiaDiariaDe: entrada.meiaDiariaDe,
        meiaDiariaAte: entrada.meiaDiariaAte,
        ...totais,
        criadoPor: usuarioId,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      repo.substituirItens(c.id, entrada.itens as NovoItemContrato[]);
      return c.id;
    });
    return this.obter(id);
  }

  /** Editar um contrato já gerado o devolve a rascunho: libera o estoque até gerar de novo. */
  editar(id: number, entrada: SalvarContratoInput): Promise<ContratoDto> {
    this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      const atual = this.paraEdicao(repo, id);
      const totais = this.validarDados(tx, { ...entrada, orcamentoId: atual.orcamentoId }, atual);
      repo.atualizar(id, {
        clienteId: entrada.clienteId,
        inicioEm: entrada.inicioEm,
        vencimentoEm: entrada.vencimentoEm,
        meiaDiariaDe: entrada.meiaDiariaDe,
        meiaDiariaAte: entrada.meiaDiariaAte,
        ...totais,
        ...this.reabrir(),
      });
      repo.substituirItens(id, entrada.itens as NovoItemContrato[]);
    });
    return this.obter(id);
  }

  /** Passos "Modelo" e "Condições": escolhe o modelo e grava multa, juros, caução e observações. */
  salvarCondicoes(id: number, entrada: SalvarCondicoesInput): Promise<ContratoDto> {
    this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      const atual = this.paraEdicao(repo, id);
      const modelo = new ModelosContratoRepositorio(tx).porId(entrada.modeloId);
      if (!modelo) throw new ErroNegocio('Modelo não encontrado.', 400, { modeloId: 'Escolha um modelo da lista.' });
      if (!modelo.ativo && modelo.id !== atual.modeloId) {
        throw new ErroNegocio('Este modelo está inativo.', 400, { modeloId: 'Modelo inativo.' });
      }
      const c = entrada.condicoes;
      repo.atualizar(id, {
        modeloId: modelo.id,
        multaAtrasoTipo: c.multaTipo,
        multaAtrasoValor: c.multaTipo ? c.multaValor : null,
        jurosMoraBp: c.jurosMoraBp,
        caucaoCentavos: c.caucaoCentavos,
        caucaoCondicoes: c.caucaoCondicoes,
        retiradaHora: c.retiradaHora,
        condicoesExtras: c.condicoesExtras,
        observacoes: c.observacoes,
        condicoesDefinidasEm: this.agoraIso(),
        ...this.reabrir(),
      });
    });
    return this.obter(id);
  }

  /** Passo "Cliente e testemunhas": o cliente foi conferido e as testemunhas (opcionais, até duas) ficam gravadas. */
  salvarTestemunhas(id: number, entrada: SalvarTestemunhasInput): Promise<ContratoDto> {
    this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      this.paraEdicao(repo, id);
      repo.substituirTestemunhas(id, entrada.testemunhas);
      repo.atualizar(id, { testemunhasDefinidasEm: this.agoraIso(), ...this.reabrir() });
    });
    return this.obter(id);
  }

  /** Exclusão definitiva: só de contrato já arquivado (não há botão de excluir na lista normal; arquivar vem antes). Leva junto os PDFs guardados. */
  async excluir(id: number): Promise<void> {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    if (!c.arquivadoEm) throw new ErroNegocio('Arquive o contrato antes: a exclusão só existe na lista de arquivados.', 409);
    const caminhos = [
      ...this.repo.documentosDoContrato(id, 'contrato').map(({ documento }) => documento.caminho),
      ...this.repo.documentosDoContrato(id, 'contrato_assinado').map(({ documento }) => documento.caminho),
    ];
    for (const caminho of caminhos) {
      try {
        await this.armazenamento.remover(caminho);
      } catch {
        throw new ErroNegocio('Não foi possível remover todos os arquivos do contrato. A exclusão foi cancelada.', 500);
      }
    }
    this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      repo.removerDocumentos(id);
      repo.excluir(id);
    });
  }

  // ---------- Pré-visualização e PDF ----------

  /** O contrato como vai ficar, com os dados reais, sem gerar nada. */
  async previa(id: number): Promise<PreviaModeloDto> {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    const corpo = this.corpoDoTexto(c);
    const html = await this.montarHtml(c, corpo, c.status === 'rascunho' ? { titulo: 'RASCUNHO', subtitulo: 'CONFIRA ANTES DE GERAR' } : undefined);
    return { html, problemas: analisarModelo(corpo).problemas };
  }

  /**
   * Gera o PDF (nova versão) e passa o contrato a `gerado`: é aqui que ele passa a segurar o estoque.
   * Do rascunho, grava o retrato do texto do modelo; de um contrato já gerado, refaz o PDF com o
   * mesmo retrato. Se nasceu de um orçamento, a reserva do orçamento termina na mesma transação.
   */
  async gerarPdf(id: number, usuarioId: number): Promise<ContratoDto> {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    if (c.status !== 'rascunho' && c.status !== 'gerado') {
      throw new ErroNegocio('Só dá para gerar o PDF de contrato em rascunho ou aguardando assinatura.', 409);
    }
    const itens = this.repo.itensDosContratos([id]).get(id) ?? [];
    const pendencias = c.status === 'rascunho' ? this.pendencias(c, itens) : [];
    if (pendencias.length > 0) throw new ErroNegocio(pendencias.join(' '), 409);

    const corpo = this.corpoDoTexto(c);
    const problemas = analisarModelo(corpo).problemas;
    if (problemas.length > 0) {
      const p = problemas[0]!;
      throw new ErroNegocio(
        `O texto do modelo tem ${problemas.length === 1 ? '1 aviso' : `${problemas.length} avisos`} e não dá para gerar o contrato (linha ${p.linha}: ${p.mensagem}). Corrija o modelo em "Modelos de contrato".`,
        409,
      );
    }
    this.conferirDisponibilidade(this.db, c, itens);

    const versao = this.repo.proximaVersaoDoDocumento(id, 'contrato');
    const html = await this.montarHtml(c, corpo);
    const pdf = await this.gerador.gerar(html, { rodape: `Contrato ${c.numero}` });

    // Chave nova a cada geração: o arquivo anterior nunca é sobrescrito.
    const caminho = `contratos/${id}/contrato-v${versao}.pdf`;
    await this.armazenamento.salvar(caminho, pdf);

    try {
      this.db.transaction((tx) => {
        const repo = new ContratosRepositorio(tx);
        const atual = repo.porId(id);
        if (!atual || atual.atualizadoEm !== c.atualizadoEm) {
          throw new ErroNegocio('O contrato foi alterado enquanto o PDF era gerado. Gere de novo.', 409);
        }
        // Confere de novo dentro da transação: duas pessoas não seguram o mesmo estoque.
        this.conferirDisponibilidade(tx, atual, repo.itensDosContratos([id]).get(id) ?? []);
        const agora = this.agoraIso();
        repo.inserirDocumento({
          tipo: 'contrato',
          referenciaId: id,
          versao: repo.proximaVersaoDoDocumento(id, 'contrato'),
          caminho,
          hash: createHash('sha256').update(pdf).digest('hex'),
          tamanhoBytes: pdf.length,
          geradoEm: agora,
          geradoPor: usuarioId,
        });
        if (atual.status === 'rascunho') {
          const modelo = new ModelosContratoRepositorio(tx).porId(atual.modeloId!)!;
          repo.atualizar(id, { status: 'gerado', geradoEm: agora, corpoRetrato: corpo, modeloVersao: modelo.versao });
          this.consumirReservaDoOrcamento(tx, atual, agora);
        }
      });
    } catch (e) {
      await this.armazenamento.remover(caminho);
      throw e;
    }
    return this.obter(id);
  }

  // ---------- Ativação, assinatura e encerramento ----------

  ativar(id: number): Promise<ContratoDto> {
    this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      const c = repo.porId(id);
      if (!c) throw naoEncontrado('Contrato');
      if (c.status === 'ativo') throw new ErroNegocio('Este contrato já está ativo.', 409);
      if (c.status !== 'gerado') {
        throw new ErroNegocio(
          c.status === 'rascunho' ? 'Gere o PDF do contrato antes de ativar.' : 'Só contrato aguardando assinatura pode ser ativado.',
          409,
        );
      }
      repo.atualizar(id, { status: 'ativo', ativadoEm: this.agoraIso(), ativadoVia: 'manual' });
    });
    return this.obter(id);
  }

  /** Anexa o contrato assinado (PDF ou foto). Em contrato aguardando assinatura, anexar também ativa. */
  async anexarAssinado(id: number, conteudo: Buffer, nomeOriginal: string | undefined, usuarioId: number): Promise<ContratoDto> {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    if (c.status !== 'gerado' && c.status !== 'ativo' && c.status !== 'encerrado') {
      throw new ErroNegocio(
        c.status === 'rascunho' ? 'Gere o PDF do contrato antes de anexar o assinado.' : 'Contrato cancelado não recebe anexos.',
        409,
      );
    }
    if (conteudo.length === 0) throw new ErroNegocio('Nenhum arquivo foi enviado.', 400);
    const tipo = detectarTipoAnexo(conteudo);
    if (!tipo) throw new ErroNegocio('Envie o contrato assinado em PDF ou em imagem (JPG, PNG ou WebP).', 415);

    const versao = this.repo.proximaVersaoDoDocumento(id, 'contrato_assinado');
    const caminho = `contratos/${id}/assinado-v${versao}.${tipo.extensao}`;
    await this.armazenamento.salvar(caminho, conteudo);

    try {
      this.db.transaction((tx) => {
        const repo = new ContratosRepositorio(tx);
        const atual = repo.porId(id)!;
        if (atual.status !== c.status) throw new ErroNegocio('A situação do contrato mudou. Tente anexar de novo.', 409);
        const agora = this.agoraIso();
        repo.inserirDocumento({
          tipo: 'contrato_assinado',
          referenciaId: id,
          versao: repo.proximaVersaoDoDocumento(id, 'contrato_assinado'),
          caminho,
          nomeOriginal: limparNomeDeArquivo(nomeOriginal),
          hash: createHash('sha256').update(conteudo).digest('hex'),
          tamanhoBytes: conteudo.length,
          geradoEm: agora,
          geradoPor: usuarioId,
        });
        if (atual.status === 'gerado') repo.atualizar(id, { status: 'ativo', ativadoEm: agora, ativadoVia: 'pdf_assinado' });
      });
    } catch (e) {
      await this.armazenamento.remover(caminho);
      throw e;
    }
    return this.obter(id);
  }

  /**
   * Encerra o contrato (equipamento devolvido) e libera o estoque. O que voltou com problema vai
   * para manutenção ou baixa; o resto volta ao estoque como estava.
   */
  encerrar(id: number, entrada: EncerrarContratoInput, usuarioId: number): Promise<ContratoDto> {
    this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      const c = repo.porId(id);
      if (!c) throw naoEncontrado('Contrato');
      if (c.status !== 'ativo') throw new ErroNegocio('Só contrato ativo pode ser encerrado.', 409);

      const itens = new Map((repo.itensDosContratos([id]).get(id) ?? []).map((i) => [i.id, i]));
      const repoProdutos = new ProdutosRepositorio(tx);
      const agora = this.agoraIso();
      const vistos = new Set<number>();

      for (const dev of entrada.itens) {
        const item = itens.get(dev.itemId);
        if (!item) throw new ErroNegocio('Item do contrato não encontrado.', 400);
        if (vistos.has(item.id)) throw new ErroNegocio(`${item.produtoNome} aparece mais de uma vez.`, 400);
        vistos.add(item.id);

        if (item.controle === 'unidade') {
          if (dev.manutencao > 0 || dev.baixa > 0) {
            throw new ErroNegocio(`${item.produtoNome} é controlado por unidade: marque as unidades que voltaram com problema.`, 400);
          }
          const doItem = new Set(item.unidades.map((u) => u.id));
          for (const u of dev.unidades) {
            if (!doItem.has(u.unidadeId)) throw new ErroNegocio('Há uma unidade que não pertence a este contrato.', 400);
            repoProdutos.atualizarUnidade(u.unidadeId, { estado: u.destino });
          }
        } else {
          if (dev.unidades.length > 0) throw new ErroNegocio(`${item.produtoNome} é controlado por quantidade, sem unidades.`, 400);
          const problema = dev.manutencao + dev.baixa;
          if (problema > item.quantidade) {
            throw new ErroNegocio(`${item.produtoNome}: só ${item.quantidade} no contrato, mas ${problema} marcados com problema.`, 400);
          }
          if (problema > 0) {
            const produto = repoProdutos.produtoPorId(item.produtoId)!.produto;
            const t = repoProdutos.totaisAjustes([item.produtoId]).get(item.produtoId);
            const livres = produto.quantidadeTotal - (t?.manutencaoAberta ?? 0) - (t?.baixas ?? 0);
            if (problema > livres) {
              throw new ErroNegocio(`${item.produtoNome}: o estoque tem só ${livres} livre${livres === 1 ? '' : 's'} para lançar manutenção ou baixa.`, 409);
            }
            for (const [tipo, quantidade] of [['manutencao', dev.manutencao], ['baixa', dev.baixa]] as const) {
              if (quantidade > 0) {
                repoProdutos.inserirAjuste({
                  produtoId: item.produtoId,
                  tipo,
                  quantidade,
                  observacoes: `Devolução do contrato ${c.numero}`,
                  criadoPor: usuarioId,
                  criadoEm: agora,
                });
              }
            }
          }
        }
      }
      repo.atualizar(id, { status: 'encerrado', encerradoEm: agora });
    });
    return this.obter(id);
  }

  cancelar(id: number): Promise<ContratoDto> {
    const repo = this.repo;
    const c = repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    if (c.status !== 'rascunho' && c.status !== 'gerado' && c.status !== 'ativo') {
      throw new ErroNegocio(c.status === 'cancelado' ? 'Este contrato já está cancelado.' : 'Contrato encerrado não pode ser cancelado.', 409);
    }
    repo.atualizar(id, { status: 'cancelado', canceladoEm: this.agoraIso() });
    return this.obter(id);
  }

  /** Arquivar só some da lista normal: o contrato (encerrado ou cancelado) fica guardado e pode voltar. */
  arquivar(id: number): Promise<ContratoDto> {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    if (c.arquivadoEm) throw new ErroNegocio('Este contrato já está arquivado.', 409);
    if (!contratoPodeArquivar(c.status)) {
      throw new ErroNegocio('Só dá para arquivar contrato em rascunho, encerrado ou cancelado. Contrato ativo segue gerando aviso de vencimento.', 409);
    }
    this.repo.atualizar(id, { arquivadoEm: this.agoraIso() });
    return this.obter(id);
  }

  desarquivar(id: number): Promise<ContratoDto> {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    if (!c.arquivadoEm) throw new ErroNegocio('Este contrato não está arquivado.', 409);
    this.repo.atualizar(id, { arquivadoEm: null });
    return this.obter(id);
  }

  /** Renovação: novo vencimento no mesmo contrato, com o histórico guardado. */
  renovar(id: number, entrada: RenovarContratoInput, usuarioId: number): Promise<ContratoDto> {
    this.db.transaction((tx) => {
      const repo = new ContratosRepositorio(tx);
      const c = repo.porId(id);
      if (!c) throw naoEncontrado('Contrato');
      if (c.status !== 'ativo') throw new ErroNegocio('Só contrato ativo pode ser renovado.', 409);
      if (entrada.vencimentoEm <= c.vencimentoEm) {
        throw new ErroNegocio('A nova data precisa ser depois do vencimento atual.', 400, { vencimentoEm: 'Escolha uma data depois do vencimento atual.' });
      }

      // O período novo vai do vencimento atual até o novo: os mesmos equipamentos precisam estar livres nele.
      const itens = repo.itensDosContratos([id]).get(id) ?? [];
      this.conferirDisponibilidade(tx, { id: c.id, orcamentoId: c.orcamentoId, inicioEm: c.vencimentoEm, vencimentoEm: entrada.vencimentoEm }, itens, 'renovar');

      const agora = this.agoraIso();
      repo.inserirRenovacao({
        contratoId: id,
        vencimentoAnterior: c.vencimentoEm,
        vencimentoNovo: entrada.vencimentoEm,
        valorCentavos: entrada.valorCentavos,
        observacoes: entrada.observacoes,
        criadoPor: usuarioId,
        criadoEm: agora,
      });
      repo.atualizar(id, {
        vencimentoEm: entrada.vencimentoEm,
        subtotalCentavos: c.subtotalCentavos + entrada.valorCentavos,
        totalCentavos: c.totalCentavos + entrada.valorCentavos,
      });
    });
    return this.obter(id);
  }

  // ---------- Arquivos ----------

  /** O PDF mais recente (sem assinatura) do contrato. */
  async arquivoAtual(contratoId: number, tipo: 'contrato' | 'contrato_assinado'): Promise<{ conteudo: Buffer; nome: string; tipo: string }> {
    const c = this.repo.porId(contratoId);
    if (!c) throw naoEncontrado('Contrato');
    const [maisRecente] = this.repo.documentosDoContrato(contratoId, tipo);
    if (!maisRecente) {
      throw new ErroNegocio(tipo === 'contrato' ? 'Este contrato ainda não teve o PDF gerado.' : 'Este contrato ainda não tem o PDF assinado anexado.', 404);
    }
    const conteudo = await this.armazenamento.ler(maisRecente.documento.caminho);
    if (!conteudo) throw naoEncontrado('Arquivo');
    return {
      conteudo,
      nome: nomeDoArquivo(c.numero, tipo, maisRecente.documento.versao, maisRecente.documento.caminho),
      tipo: tipoPorCaminho(maisRecente.documento.caminho),
    };
  }

  // ---------- Regras ----------

  private validarPeriodo(inicio: string, fim: string): void {
    if (!comporPeriodo(inicio, fim)) {
      throw new ErroNegocio('A data final não pode ser antes da inicial.', 400, { fim: 'A data final não pode ser antes da inicial.' });
    }
  }

  /** Contrato só edita em rascunho ou aguardando assinatura. */
  private paraEdicao(repo: ContratosRepositorio, id: number): ContratoRow {
    const c = repo.porId(id);
    if (!c) throw naoEncontrado('Contrato');
    if (c.status !== 'rascunho' && c.status !== 'gerado') {
      const motivo: Record<string, string> = {
        ativo: 'Contrato ativo não pode ser editado. Para mudar o período, use "Renovar"; para refazer, cancele e crie outro.',
        encerrado: 'Contrato encerrado não pode ser editado.',
        cancelado: 'Contrato cancelado não pode ser editado.',
      };
      throw new ErroNegocio(motivo[c.status]!, 409);
    }
    return c;
  }

  /** Mudou algo num contrato já gerado: volta a rascunho, libera o estoque e descarta o retrato do texto. */
  private reabrir() {
    return { status: 'rascunho' as const, geradoEm: null, corpoRetrato: null, modeloVersao: null };
  }

  /** Orçamento de origem: precisa estar aprovado, ser do mesmo cliente e ainda não ter contrato. */
  private validarOrigem(executor: Executor, entrada: SalvarContratoInput, atual: ContratoRow | null): void {
    if (entrada.orcamentoId === null) return;
    const orc = new OrcamentosRepositorio(executor).porId(entrada.orcamentoId);
    if (!orc) throw new ErroNegocio('Orçamento não encontrado.', 400, { orcamentoId: 'Orçamento não encontrado.' });
    if (orc.status !== 'aprovado') throw new ErroNegocio('Só orçamento aprovado vira contrato.', 409, { orcamentoId: 'O orçamento não está aprovado.' });
    if (orc.clienteId !== entrada.clienteId) {
      throw new ErroNegocio('O cliente do contrato precisa ser o mesmo do orçamento.', 400, { clienteId: 'Cliente diferente do orçamento.' });
    }
    const existente = new ContratosRepositorio(executor).contratoVigenteDoOrcamento(orc.id, atual?.id);
    if (existente) throw new ErroNegocio(`Este orçamento já tem o contrato ${existente.numero}.`, 409, { orcamentoId: `Já existe o contrato ${existente.numero}.` });
  }

  /** Confere cliente, produtos, descontos, unidades e disponibilidade, e devolve os totais calculados. */
  private validarDados(executor: Executor, entrada: SalvarContratoInput, atual: ContratoRow | null) {
    const repo = new ContratosRepositorio(executor);
    const cliente = repo.cliente(entrada.clienteId);
    if (!cliente) throw new ErroNegocio('Cliente não encontrado.', 400, { clienteId: 'Escolha um cliente da lista.' });
    if (!cliente.ativo && atual?.clienteId !== cliente.id) {
      throw new ErroNegocio('Este cliente está inativo.', 400, { clienteId: 'Cliente inativo.' });
    }

    const itensAtuais = new Set((atual ? repo.itensDosContratos([atual.id]).get(atual.id) ?? [] : []).map((i) => i.produtoId));
    const repoProdutos = new ProdutosRepositorio(executor);
    const produtosDosItens = new Map<number, NonNullable<ReturnType<ProdutosRepositorio['produtoPorId']>>['produto']>();
    const problemas: Record<string, string> = {};
    entrada.itens.forEach((item, i) => {
      const p = repoProdutos.produtoPorId(item.produtoId)?.produto;
      if (!p) {
        problemas[`itens.${i}.produtoId`] = 'Produto não encontrado.';
        return;
      }
      produtosDosItens.set(p.id, p);
      if (!p.ativo && !itensAtuais.has(p.id)) problemas[`itens.${i}.produtoId`] = `${p.nome} está inativo.`;
      if (item.descontoCentavos > subtotalDoItem(item)) problemas[`itens.${i}.descontoCentavos`] = 'O desconto passa do valor do item.';
      if (p.controle === 'quantidade' && item.unidadeIds.length > 0) {
        problemas[`itens.${i}.unidadeIds`] = `${p.nome} é controlado por quantidade, sem unidades.`;
      }
      if (p.controle === 'unidade' && item.unidadeIds.length > item.quantidade) {
        problemas[`itens.${i}.unidadeIds`] = `${p.nome}: escolha no máximo ${item.quantidade} unidade${item.quantidade === 1 ? '' : 's'}.`;
      }
    });
    if (Object.keys(problemas).length > 0) throw new ErroNegocio(Object.values(problemas)[0]!, 400, problemas);

    const totais = totaisDoOrcamento(entrada.itens, entrada.descontoCentavos, entrada.entregaCentavos);
    if (entrada.descontoCentavos > totais.subtotalCentavos) {
      throw new ErroNegocio('O desconto passa do valor do contrato.', 400, { descontoCentavos: 'O desconto passa do valor do contrato.' });
    }

    this.validarPeriodo(entrada.inicioEm, entrada.vencimentoEm);
    const disp = this.disponibilidade(executor).consultar(
      entrada.itens.map((i) => i.produtoId),
      entrada.inicioEm,
      entrada.vencimentoEm,
      this.hoje(),
      { ignorarContratoId: atual?.id, ignorarOrcamentoId: entrada.orcamentoId ?? undefined },
    );
    const faltas: Record<string, string> = {};
    entrada.itens.forEach((item, i) => {
      const livre = disp.get(item.produtoId)?.disponivel ?? 0;
      if (item.quantidade > livre) {
        faltas[`itens.${i}.quantidade`] = `${produtosDosItens.get(item.produtoId)!.nome}: só ${livre} disponível${livre === 1 ? '' : 'is'} neste período.`;
      }
    });
    if (Object.keys(faltas).length > 0) throw new ErroNegocio(Object.values(faltas).join(' '), 409, faltas);

    const naoLivres = this.unidadesComProblema(repo, entrada.itens, entrada.inicioEm, entrada.vencimentoEm, atual?.id);
    if (Object.keys(naoLivres).length > 0) throw new ErroNegocio(Object.values(naoLivres)[0]!, 409, naoLivres);
    return totais;
  }

  /** Unidades escolhidas que não são do produto, não estão ativas ou já estão em outro contrato no período. */
  private unidadesComProblema(
    repo: ContratosRepositorio,
    itens: { produtoId: number; unidadeIds: number[] }[],
    inicio: string,
    fim: string,
    ignorarContratoId: number | undefined,
  ): Record<string, string> {
    const todas = itens.flatMap((i) => i.unidadeIds);
    if (todas.length === 0) return {};
    const porId = new Map(repo.unidadesPorId(todas).map((u) => [u.id, u]));
    const ocupadas = repo.unidadesOcupadas(todas, inicio, fim, this.hoje(), ignorarContratoId);
    const nome = (u: { codigo: string; patrimonio: string | null }) => `${u.codigo}${u.patrimonio ? ` (patrimônio ${u.patrimonio})` : ''}`;
    const problemas: Record<string, string> = {};
    itens.forEach((item, i) => {
      for (const unidadeId of item.unidadeIds) {
        const u = porId.get(unidadeId);
        if (!u || u.produtoId !== item.produtoId) problemas[`itens.${i}.unidadeIds`] ??= 'Há uma unidade que não é deste produto.';
        else if (u.estado !== 'ativo') problemas[`itens.${i}.unidadeIds`] ??= `${nome(u)} está em ${u.estado === 'manutencao' ? 'manutenção' : 'baixa'}.`;
        else if (ocupadas.has(u.id)) problemas[`itens.${i}.unidadeIds`] ??= `${nome(u)} já está em outro contrato neste período.`;
      }
    });
    return problemas;
  }

  /** O que falta para gerar o PDF; vazio quando está tudo pronto. */
  private pendencias(c: ContratoRow, itens: ItemContratoGravado[]): string[] {
    const faltas: string[] = [];
    if (itens.length === 0) faltas.push('Adicione ao menos um equipamento.');
    for (const item of itens) {
      const usados = item.periodos.filter((p) => p.quantidade > 0);
      if (usados.length === 0) faltas.push(`${item.produtoNome}: defina os períodos cobrados (${TEXTO_PERIODOS}).`);
      else if (usados.some((p) => p.valorUnitarioCentavos <= 0)) faltas.push(`${item.produtoNome}: informe o valor de cada período cobrado.`);
      if (item.controle === 'unidade' && item.unidades.length !== item.quantidade) {
        faltas.push(`${item.produtoNome}: escolha ${item.quantidade} unidade${item.quantidade === 1 ? '' : 's'} (${item.unidades.length} escolhida${item.unidades.length === 1 ? '' : 's'}).`);
      }
    }
    if (itens.length > 0 && c.totalCentavos <= 0) faltas.push('O total do contrato precisa ser maior que zero.');
    if (c.modeloId === null) faltas.push('Escolha o modelo do contrato.');
    if (c.condicoesDefinidasEm === null) faltas.push('Revise e salve as condições do contrato (multa, juros e caução).');
    return faltas;
  }

  /**
   * Estoque no período do contrato. Não conta o próprio contrato nem a reserva do orçamento de
   * onde ele nasceu (essa reserva é consumida quando o contrato é gerado).
   */
  private conferirDisponibilidade(
    executor: Executor,
    c: Pick<ContratoRow, 'id' | 'orcamentoId' | 'inicioEm' | 'vencimentoEm'>,
    itens: ItemContratoGravado[],
    acao: 'gerar' | 'renovar' = 'gerar',
  ): void {
    const repo = new ContratosRepositorio(executor);
    const disp = this.disponibilidade(executor).consultar(
      itens.map((i) => i.produtoId),
      c.inicioEm,
      c.vencimentoEm,
      this.hoje(),
      { ignorarContratoId: c.id, ignorarOrcamentoId: c.orcamentoId ?? undefined },
    );
    const faltas = itens
      .filter((i) => i.quantidade > (disp.get(i.produtoId)?.disponivel ?? 0))
      .map((i) => `${i.produtoNome} (pedido ${i.quantidade}, disponível ${disp.get(i.produtoId)?.disponivel ?? 0})`);
    if (faltas.length > 0) {
      throw new ErroNegocio(
        `Não há estoque suficiente de ${faltas.join(', ')} em ${formatarDataIso(c.inicioEm)} a ${formatarDataIso(c.vencimentoEm)}. Outro orçamento aprovado ou contrato já usa esse estoque${acao === 'gerar' ? '; ajuste as quantidades' : ''}.`,
        409,
      );
    }
    const problemas = this.unidadesComProblema(
      repo,
      itens.map((i) => ({ produtoId: i.produtoId, unidadeIds: i.unidades.map((u) => u.id) })),
      c.inicioEm,
      c.vencimentoEm,
      c.id,
    );
    if (Object.keys(problemas).length > 0) throw new ErroNegocio(Object.values(problemas)[0]!, 409);
  }

  /** O contrato assume a retenção do estoque: a reserva do orçamento de origem termina. */
  private consumirReservaDoOrcamento(executor: Executor, c: ContratoRow, agora: string): void {
    if (c.orcamentoId === null) return;
    const repo = new OrcamentosRepositorio(executor);
    const o = repo.porId(c.orcamentoId);
    if (o && o.status === 'aprovado' && o.reservaLiberadaEm === null) repo.atualizar(o.id, { reservaLiberadaEm: agora });
  }

  // ---------- Texto e dados do contrato ----------

  /** Texto do contrato: o retrato gravado, ou o texto atual do modelo escolhido (rascunho). */
  private corpoDoTexto(c: ContratoRow): string {
    if (c.corpoRetrato !== null) return c.corpoRetrato;
    if (c.modeloId === null) throw new ErroNegocio('Escolha o modelo do contrato.', 409);
    const modelo = new ModelosContratoRepositorio(this.db).porId(c.modeloId);
    if (!modelo) throw new ErroNegocio('O modelo escolhido não existe mais. Escolha outro.', 409);
    return modelo.corpo;
  }

  private async montarHtml(c: ContratoRow, corpo: string, marca?: { titulo: string; subtitulo?: string }): Promise<string> {
    const empresa = await carregarEmpresaPdf(this.db, this.armazenamento);
    const dados = this.dadosDoContrato(c, empresa);
    return montarHtmlContrato({
      titulo: `Contrato ${c.numero}`,
      corpoHtml: renderizarCorpo(corpo, valoresDoContrato(dados)),
      empresa: dados.empresa,
      marca,
      ...aparenciaDoPdf(this.db),
    });
  }

  private dadosDoContrato(c: ContratoRow, empresa: DadosContrato['empresa']): DadosContrato {
    const repo = this.repo;
    const cliente = repo.cliente(c.clienteId)!;
    const itens = repo.itensDosContratos([c.id]).get(c.id) ?? [];
    return {
      numero: c.numero,
      emitidoEm: c.geradoEm ? hojeIso(() => new Date(c.geradoEm!)) : this.hoje(),
      inicio: c.inicioEm,
      fim: c.vencimentoEm,
      meiaDiariaDe: c.meiaDiariaDe,
      meiaDiariaAte: c.meiaDiariaAte,
      totalCentavos: c.totalCentavos,
      descontoGeralCentavos: c.descontoCentavos,
      entregaCentavos: c.entregaCentavos,
      multaAtraso: descreverMulta(c.multaAtrasoTipo, c.multaAtrasoValor),
      jurosMora: descreverJuros(c.jurosMoraBp),
      caucao: descreverCaucao(c.caucaoCentavos),
      caucaoCondicoes: c.caucaoCondicoes,
      retiradaHora: c.retiradaHora,
      condicoesExtras: c.condicoesExtras,
      observacoes: c.observacoes,
      cliente: {
        tipo: cliente.tipo,
        documento: cliente.documento,
        nome: cliente.nome,
        nomeFantasia: cliente.nomeFantasia,
        endereco: enderecoEmLinha(cliente),
        telefone: cliente.telefone,
        email: cliente.email,
      },
      empresa,
      testemunhas: repo.testemunhasDoContrato(c.id),
      itens: itens.map((i) => ({
        descricao: i.produtoNome,
        marca: i.produtoMarca,
        patrimonios: i.unidades.map((u) => u.patrimonio).filter((p): p is string => !!p),
        quantidade: i.quantidade,
        valorCentavos: totalDoItem(i),
      })),
    };
  }

  // ---------- Montagem de respostas ----------

  private resumo(c: ContratoRow, clienteNome: string, orcamentoNumero: string | null, hoje: string): ContratoResumoDto {
    return {
      id: c.id,
      numero: c.numero,
      status: c.status,
      clienteId: c.clienteId,
      clienteNome,
      inicioEm: c.inicioEm,
      vencimentoEm: c.vencimentoEm,
      totalCentavos: c.totalCentavos,
      vencido: c.status === 'ativo' && c.vencimentoEm < hoje,
      diasParaVencer: c.status === 'ativo' ? diferencaEmDias(hoje, c.vencimentoEm) : null,
      orcamentoNumero,
      criadoEm: c.criadoEm,
      arquivadoEm: c.arquivadoEm,
    };
  }

  private async montar(c: ContratoRow): Promise<ContratoDto> {
    const repo = this.repo;
    const hoje = this.hoje();
    const cliente = repo.cliente(c.clienteId)!;
    const gravados = repo.itensDosContratos([c.id]).get(c.id) ?? [];
    const itens: ItemContratoDto[] = gravados.map((i) => ({ ...i, subtotalCentavos: subtotalDoItem(i), totalCentavos: totalDoItem(i) }));
    const documento = (tipo: 'contrato' | 'contrato_assinado'): DocumentoContratoDto[] =>
      repo.documentosDoContrato(c.id, tipo).map(({ documento: d, usuario }, indice) => ({
        id: d.id,
        versao: d.versao,
        geradoEm: d.geradoEm,
        geradoPor: usuario,
        tamanhoBytes: d.tamanhoBytes,
        atual: indice === 0,
        nomeOriginal: d.nomeOriginal,
      }));
    const modelo = c.modeloId === null ? null : new ModelosContratoRepositorio(this.db).porId(c.modeloId);
    const condicoes: CondicoesContrato = {
      retiradaHora: c.retiradaHora,
      multaTipo: c.multaAtrasoTipo,
      multaValor: c.multaAtrasoValor,
      jurosMoraBp: c.jurosMoraBp,
      caucaoCentavos: c.caucaoCentavos,
      caucaoCondicoes: c.caucaoCondicoes,
      condicoesExtras: c.condicoesExtras,
      observacoes: c.observacoes,
    };
    return {
      ...this.resumo(c, cliente.nome, c.orcamentoId === null ? null : (repo.numeroDoOrcamento(c.orcamentoId) ?? null), hoje),
      meiaDiariaDe: c.meiaDiariaDe,
      meiaDiariaAte: c.meiaDiariaAte,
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
      orcamento: c.orcamentoId === null ? null : { id: c.orcamentoId, numero: repo.numeroDoOrcamento(c.orcamentoId) ?? '—' },
      modelo: modelo ? { id: modelo.id, nome: modelo.nome, versao: modelo.versao } : null,
      modeloAlterado: c.corpoRetrato !== null && modelo !== null && modelo !== undefined && modelo.versao !== c.modeloVersao,
      itens,
      subtotalCentavos: c.subtotalCentavos,
      descontoCentavos: c.descontoCentavos,
      entregaCentavos: c.entregaCentavos,
      condicoes,
      condicoesDefinidas: c.condicoesDefinidasEm !== null,
      testemunhas: repo.testemunhasDoContrato(c.id),
      testemunhasDefinidas: c.testemunhasDefinidasEm !== null,
      pendencias: c.status === 'rascunho' ? this.pendencias(c, gravados) : [],
      avisos: c.status === 'rascunho' ? await this.avisos() : [],
      pdfs: documento('contrato'),
      assinados: documento('contrato_assinado'),
      renovacoes: repo.renovacoesDoContrato(c.id).map(({ renovacao: r, usuario }) => ({
        id: r.id,
        vencimentoAnterior: r.vencimentoAnterior,
        vencimentoNovo: r.vencimentoNovo,
        valorCentavos: r.valorCentavos,
        observacoes: r.observacoes,
        criadoPor: usuario,
        criadoEm: r.criadoEm,
      })),
      geradoEm: c.geradoEm,
      ativadoEm: c.ativadoEm,
      ativadoVia: c.ativadoVia,
      encerradoEm: c.encerradoEm,
      canceladoEm: c.canceladoEm,
      criadoPor: repo.nomeDoUsuario(c.criadoPor),
      atualizadoEm: c.atualizadoEm,
    };
  }

  /** Avisos que não impedem gerar o PDF, mas a pessoa precisa saber. */
  private async avisos(): Promise<string[]> {
    const empresa = await carregarEmpresaPdf(this.db, this.armazenamento);
    return empresa?.razaoSocial ? [] : ['Os dados da empresa ainda não foram preenchidos: o contrato sai sem a qualificação da LOCADORA (preencha em Configurações).'];
  }
}

// ---------- Arquivos ----------

const EXTENSOES: Record<string, TipoAnexo> = {
  pdf: { tipo: 'application/pdf', extensao: 'pdf' },
  jpg: { tipo: 'image/jpeg', extensao: 'jpg' },
  png: { tipo: 'image/png', extensao: 'png' },
  webp: { tipo: 'image/webp', extensao: 'webp' },
};

/** Confere o conteúdo real do arquivo (PDF ou imagem), sem confiar no tipo informado pelo navegador. */
export function detectarTipoAnexo(b: Buffer): TipoAnexo | null {
  if (b.length > 5 && b.subarray(0, 5).toString('latin1') === '%PDF-') return EXTENSOES.pdf!;
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return EXTENSOES.jpg!;
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return EXTENSOES.png!;
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return EXTENSOES.webp!;
  return null;
}

export function tipoPorCaminho(caminho: string): string {
  return EXTENSOES[caminho.split('.').pop() ?? '']?.tipo ?? 'application/octet-stream';
}

/** Só o nome do arquivo, sem pasta, com tamanho limitado (o nome vem do navegador). */
function limparNomeDeArquivo(nome: string | undefined): string | null {
  if (!nome) return null;
  const limpo = nome.split(/[\\/]/).pop()!.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 150);
  return limpo || null;
}

export function nomeDoArquivo(numero: string, tipo: 'contrato' | 'contrato_assinado', versao: number, caminho: string): string {
  const extensao = caminho.split('.').pop() ?? 'pdf';
  return `${numero}${tipo === 'contrato_assinado' ? '-assinado' : ''}${versao > 1 ? `-v${versao}` : ''}.${extensao}`;
}

