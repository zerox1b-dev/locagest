import {
  analisarModelo,
  normalizarBusca,
  type ListarModelosParams,
  type ModeloContratoDto,
  type ModeloContratoResumoDto,
  type Pagina,
  type PreviaModeloDto,
  type SalvarModeloInput,
} from '@locagest/shared';
import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import type { ModeloContratoRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { aparenciaDoPdf, carregarEmpresaPdf } from '../../pdf/comum';
import { montarHtmlContrato } from '../../pdf/contrato-html';
import type { GeradorPdf } from '../../pdf/gerador';
import { hojeIso, relogioDoSistema, type Relogio } from '../sistema/relogio';
import { contratoDeExemplo } from './exemplo';
import { normalizarCorpoDoModelo } from './html-restrito';
import { renderizarCorpo, valoresDoContrato } from './render';
import { ModelosContratoRepositorio } from './repositorio';

/**
 * Modelo usado por contrato não pode ser excluído (só desativado). Os contratos chegam na etapa 6,
 * que troca esta implementação; enquanto isso nada está em uso.
 */
export interface VinculosModelo {
  modeloEmUso(modeloId: number): boolean;
}
export const modeloSemVinculos: VinculosModelo = { modeloEmUso: () => false };

export class ModelosContratoServico {
  private readonly gerador: GeradorPdf;
  private readonly armazenamento: Armazenamento;
  private readonly vinculos: VinculosModelo;
  private readonly relogio: Relogio;

  constructor(
    private readonly db: Db,
    deps: { gerador: GeradorPdf; armazenamento: Armazenamento; vinculos?: VinculosModelo; relogio?: Relogio },
  ) {
    this.gerador = deps.gerador;
    this.armazenamento = deps.armazenamento;
    this.vinculos = deps.vinculos ?? modeloSemVinculos;
    this.relogio = deps.relogio ?? relogioDoSistema;
  }

  private get repo() {
    return new ModelosContratoRepositorio(this.db);
  }

  listar(params: ListarModelosParams): Pagina<ModeloContratoResumoDto> {
    const termo = params.busca ? normalizarBusca(params.busca) : null;
    const { linhas, total } = this.repo.listar(params, termo);
    return { itens: linhas.map((m) => this.resumo(m)), total, pagina: params.pagina, porPagina: params.porPagina };
  }

  obter(id: number): ModeloContratoDto {
    const m = this.repo.porId(id);
    if (!m) throw naoEncontrado('Modelo');
    return this.completo(m);
  }

  criar(entrada: SalvarModeloInput, usuarioId: number): ModeloContratoDto {
    const id = this.db.transaction((tx) => {
      const repo = new ModelosContratoRepositorio(tx);
      this.garantirNomeLivre(repo, entrada.nome);
      const agora = new Date().toISOString();
      return repo.inserir({
        nome: entrada.nome,
        nomeBusca: normalizarBusca(entrada.nome),
        corpo: normalizarCorpoDoModelo(entrada.corpo),
        ativo: entrada.ativo,
        padrao: false,
        versao: 1,
        criadoPor: usuarioId,
        criadoEm: agora,
        atualizadoEm: agora,
      }).id;
    });
    return this.obter(id);
  }

  editar(id: number, entrada: SalvarModeloInput): ModeloContratoDto {
    this.db.transaction((tx) => {
      const repo = new ModelosContratoRepositorio(tx);
      const atual = repo.porId(id);
      if (!atual) throw naoEncontrado('Modelo');
      this.garantirNomeLivre(repo, entrada.nome, id);
      // HTML do editor Normal é limpo aqui (lista fechada de tags e estilos) antes de ser gravado.
      const corpo = normalizarCorpoDoModelo(entrada.corpo);
      repo.atualizar(id, {
        nome: entrada.nome,
        nomeBusca: normalizarBusca(entrada.nome),
        corpo,
        ativo: entrada.ativo,
        versao: corpo === atual.corpo ? atual.versao : atual.versao + 1,
        atualizadoEm: new Date().toISOString(),
      });
    });
    return this.obter(id);
  }

  /** Cópia ativa e editável, para o usuário partir de um modelo pronto. */
  duplicar(id: number, usuarioId: number): ModeloContratoDto {
    const copiaId = this.db.transaction((tx) => {
      const repo = new ModelosContratoRepositorio(tx);
      const original = repo.porId(id);
      if (!original) throw naoEncontrado('Modelo');

      const base = `${original.nome} (cópia)`;
      let nome = base;
      for (let n = 2; repo.porNomeBusca(normalizarBusca(nome)); n++) nome = `${base} ${n}`;

      const agora = new Date().toISOString();
      return repo.inserir({
        nome,
        nomeBusca: normalizarBusca(nome),
        corpo: original.corpo,
        ativo: true,
        padrao: false,
        versao: 1,
        criadoPor: usuarioId,
        criadoEm: agora,
        atualizadoEm: agora,
      }).id;
    });
    return this.obter(copiaId);
  }

  excluir(id: number): void {
    const m = this.repo.porId(id);
    if (!m) throw naoEncontrado('Modelo');
    if (m.padrao) {
      throw new ErroNegocio('O modelo padrão não pode ser excluído. Se não for usá-lo, desative-o.', 409);
    }
    if (this.vinculos.modeloEmUso(id)) {
      throw new ErroNegocio('Este modelo foi usado em contratos e não pode ser excluído. Desative-o para ele sair da lista de escolha.', 409);
    }
    this.repo.excluir(id);
  }

  /** Documento completo com dados fictícios, igual ao que vira PDF. */
  async previa(corpo: string): Promise<PreviaModeloDto> {
    return { html: await this.montarPrevia(corpo), problemas: analisarModelo(corpo).problemas };
  }

  async previaPdf(corpo: string): Promise<Buffer> {
    const html = await this.montarPrevia(corpo);
    return this.gerador.gerar(html, { rodape: 'Pré-visualização do modelo · dados fictícios' });
  }

  private async montarPrevia(corpo: string): Promise<string> {
    const empresa = await carregarEmpresaPdf(this.db, this.armazenamento);
    const dados = contratoDeExemplo(empresa, hojeIso(this.relogio));
    return montarHtmlContrato({
      titulo: 'Pré-visualização do modelo de contrato',
      corpoHtml: renderizarCorpo(corpo, valoresDoContrato(dados)),
      empresa: dados.empresa,
      marca: { titulo: 'PRÉ-VISUALIZAÇÃO', subtitulo: 'DADOS FICTÍCIOS' },
      ...aparenciaDoPdf(this.db),
    });
  }

  private garantirNomeLivre(repo: ModelosContratoRepositorio, nome: string, ignorarId?: number): void {
    if (repo.porNomeBusca(normalizarBusca(nome), ignorarId)) {
      throw new ErroNegocio('Já existe um modelo com esse nome.', 409, { nome: 'Esse nome já está em uso.' });
    }
  }

  private resumo(m: ModeloContratoRow): ModeloContratoResumoDto {
    return {
      id: m.id,
      nome: m.nome,
      ativo: m.ativo,
      padrao: m.padrao,
      versao: m.versao,
      avisos: analisarModelo(m.corpo).problemas.length,
      emUso: this.vinculos.modeloEmUso(m.id),
      criadoEm: m.criadoEm,
      atualizadoEm: m.atualizadoEm,
    };
  }

  private completo(m: ModeloContratoRow): ModeloContratoDto {
    const problemas = analisarModelo(m.corpo).problemas;
    return { ...this.resumo(m), avisos: problemas.length, corpo: m.corpo, problemas };
  }
}
