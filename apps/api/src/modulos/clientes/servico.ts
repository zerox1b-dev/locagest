import {
  normalizarBusca,
  normalizarDocumento,
  validarCnpj,
  validarDocumento,
  type ClienteDto,
  type ClienteResumoDto,
  type ConsultaCnpjDto,
  type ConsultaCnpjInput,
  type ConsultaSalvaDto,
  type CriarClienteInput,
  type EditarClienteInput,
  type HistoricoItemDto,
  type ListarClientesParams,
  type Pagina,
} from '@locagest/shared';
import type { Db } from '../../db/conexao';
import type { ClienteRow, ContatoRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import type { ConsultaCnpj } from './consulta-cnpj';
import { ClientesRepositorio } from './repositorio';

/**
 * Cliente com orçamento ou contrato não pode ser excluído, só desativado. Orçamentos e
 * contratos chegam nas etapas 4 e 6, que trocam esta implementação.
 */
export interface VinculosCliente {
  clienteVinculado(clienteId: number): boolean;
}
export const clienteSemVinculos: VinculosCliente = { clienteVinculado: () => false };

/** Pasta do cliente: orçamentos, contratos e anexos, do mais recente ao mais antigo. */
export interface HistoricoCliente {
  listar(clienteId: number, pagina: number, porPagina: number): Pagina<HistoricoItemDto>;
}
export const historicoVazio: HistoricoCliente = {
  listar: (_id, pagina, porPagina) => ({ itens: [], total: 0, pagina, porPagina }),
};

interface DadosCnpjSalvos {
  naturezaJuridica: string | null;
  porte: string | null;
  abertura: string | null;
  socios: { nome: string; qualificacao: string | null }[];
}

export class ClientesServico {
  constructor(
    private readonly db: Db,
    private readonly consultaCnpj: ConsultaCnpj,
    private readonly vinculos: VinculosCliente = clienteSemVinculos,
    private readonly historico: HistoricoCliente = historicoVazio,
  ) {}

  private get repo() {
    return new ClientesRepositorio(this.db);
  }

  listar(params: ListarClientesParams): Pagina<ClienteResumoDto> {
    const termo = params.busca?.trim() ?? '';
    const termoNome = termo ? normalizarBusca(termo) : null;
    // Só trata como documento o que não tem espaço e tem algum dígito ("529.982", "12ABC3").
    const pareceDocumento = /^[0-9A-Za-z.\-/]+$/.test(termo) && /\d/.test(termo) && normalizarDocumento(termo).length >= 3;
    const { linhas, total } = this.repo.listar(params, termoNome, pareceDocumento ? normalizarDocumento(termo) : null);
    return {
      itens: linhas.map(resumo),
      total,
      pagina: params.pagina,
      porPagina: params.porPagina,
    };
  }

  obter(id: number): ClienteDto {
    const c = this.repo.porId(id);
    if (!c) throw naoEncontrado('Cliente');
    return this.montar(c, this.repo.contatosDosClientes([id]).get(id) ?? []);
  }

  /** Para o fluxo "busca pelo CPF/CNPJ; se não existe, cadastra". */
  porDocumento(documento: string): ClienteResumoDto {
    const c = this.repo.porDocumento(normalizarDocumento(documento));
    if (!c) throw naoEncontrado('Cliente');
    return resumo(c);
  }

  criar(entrada: CriarClienteInput): ClienteDto {
    const id = this.db.transaction((tx) => {
      const repo = new ClientesRepositorio(tx);
      if (repo.porDocumento(entrada.documento)) throw documentoEmUso(entrada.tipo === 'PF' ? 'CPF' : 'CNPJ');

      const agora = new Date().toISOString();
      const consulta = entrada.tipo === 'PJ' ? entrada.consultaCnpj : null;
      const cliente = repo.inserir({
        tipo: entrada.tipo,
        documento: entrada.documento,
        nome: entrada.nome,
        nomeBusca: nomeParaBusca(entrada.nome, entrada.nomeFantasia),
        nomeFantasia: entrada.nomeFantasia,
        rg: entrada.rg,
        email: entrada.email,
        telefone: entrada.telefone,
        ...colunasEndereco(entrada.endereco),
        observacoes: entrada.observacoes,
        ...colunasConsulta(consulta, agora),
        ativo: entrada.ativo,
        criadoEm: agora,
        atualizadoEm: agora,
      });
      repo.substituirContatos(cliente.id, entrada.contatos);
      return cliente.id;
    });
    return this.obter(id);
  }

  editar(id: number, entrada: EditarClienteInput): ClienteDto {
    this.db.transaction((tx) => {
      const repo = new ClientesRepositorio(tx);
      const atual = repo.porId(id);
      if (!atual) throw naoEncontrado('Cliente');

      if (!validarDocumento(atual.tipo, entrada.documento)) {
        throw new ErroNegocio(atual.tipo === 'PF' ? 'CPF inválido. Confira os dígitos.' : 'CNPJ inválido. Confira os dígitos.', 400, {
          documento: atual.tipo === 'PF' ? 'CPF inválido.' : 'CNPJ inválido.',
        });
      }
      if (atual.tipo === 'PJ' && entrada.rg) {
        throw new ErroNegocio('O RG é só para pessoa física.', 400, { rg: 'O RG é só para pessoa física.' });
      }
      if (entrada.documento !== atual.documento && repo.porDocumento(entrada.documento, id)) {
        throw documentoEmUso(atual.tipo === 'PF' ? 'CPF' : 'CNPJ');
      }

      // Sem nova consulta, mantém a anterior; com nova, substitui.
      const agora = new Date().toISOString();
      const consulta = atual.tipo === 'PJ' && entrada.consultaCnpj ? colunasConsulta(entrada.consultaCnpj, agora) : {};

      repo.atualizar(id, {
        documento: entrada.documento,
        nome: entrada.nome,
        nomeBusca: nomeParaBusca(entrada.nome, entrada.nomeFantasia),
        nomeFantasia: entrada.nomeFantasia,
        rg: entrada.rg,
        email: entrada.email,
        telefone: entrada.telefone,
        ...colunasEndereco(entrada.endereco),
        observacoes: entrada.observacoes,
        ...consulta,
        ativo: entrada.ativo,
      });
      repo.substituirContatos(id, entrada.contatos);
    });
    return this.obter(id);
  }

  excluir(id: number): void {
    if (!this.repo.porId(id)) throw naoEncontrado('Cliente');
    if (this.vinculos.clienteVinculado(id)) {
      throw new ErroNegocio(
        'Este cliente tem orçamento ou contrato e não pode ser excluído. Desative o cadastro para ele sair das listas.',
        409,
      );
    }
    this.repo.excluir(id);
  }

  async consultarCnpj(entrada: string): Promise<ConsultaCnpjDto> {
    const cnpj = normalizarDocumento(entrada);
    // Confere os dígitos antes de chamar a fonte externa.
    if (!validarCnpj(cnpj)) {
      throw new ErroNegocio('CNPJ inválido. Confira os dígitos.', 400, { documento: 'CNPJ inválido.' });
    }
    const dados = await this.consultaCnpj.consultar(cnpj);
    return { ...dados, clienteExistenteId: this.repo.porDocumento(cnpj)?.id ?? null };
  }

  historicoDoCliente(id: number, pagina: number, porPagina: number): Pagina<HistoricoItemDto> {
    if (!this.repo.porId(id)) throw naoEncontrado('Cliente');
    return this.historico.listar(id, pagina, porPagina);
  }

  private montar(c: ClienteRow, contatos: ContatoRow[]): ClienteDto {
    return {
      ...resumo(c),
      rg: c.rg,
      endereco: {
        cep: c.cep,
        logradouro: c.logradouro,
        numero: c.numero,
        complemento: c.complemento,
        bairro: c.bairro,
        cidade: c.cidade,
        uf: c.uf,
      },
      contatos: contatos.map((x) => ({ id: x.id, nome: x.nome, cargo: x.cargo, telefone: x.telefone, email: x.email })),
      observacoes: c.observacoes,
      consulta: consultaSalva(c),
      vinculado: this.vinculos.clienteVinculado(c.id),
      criadoEm: c.criadoEm,
      atualizadoEm: c.atualizadoEm,
    };
  }
}

function resumo(c: ClienteRow): ClienteResumoDto {
  return {
    id: c.id,
    tipo: c.tipo,
    documento: c.documento,
    nome: c.nome,
    nomeFantasia: c.nomeFantasia,
    email: c.email,
    telefone: c.telefone,
    cidade: c.cidade,
    uf: c.uf,
    ativo: c.ativo,
  };
}

const nomeParaBusca = (nome: string, fantasia: string | null) => normalizarBusca(fantasia ? `${nome} ${fantasia}` : nome);

function colunasEndereco(e: CriarClienteInput['endereco']) {
  return {
    cep: e.cep,
    logradouro: e.logradouro,
    numero: e.numero,
    complemento: e.complemento,
    bairro: e.bairro,
    cidade: e.cidade,
    uf: e.uf,
  };
}

function colunasConsulta(consulta: ConsultaCnpjInput | null | undefined, agora: string) {
  if (!consulta) return { situacaoCadastral: null, cnae: null, dadosCnpjJson: null, consultadoEm: null };
  const salvos: DadosCnpjSalvos = {
    naturezaJuridica: consulta.naturezaJuridica ?? null,
    porte: consulta.porte ?? null,
    abertura: consulta.abertura ?? null,
    socios: (consulta.socios ?? []).map((s) => ({ nome: s.nome, qualificacao: s.qualificacao ?? null })),
  };
  return {
    situacaoCadastral: consulta.situacaoCadastral ?? null,
    cnae: consulta.cnae ?? null,
    dadosCnpjJson: JSON.stringify(salvos),
    consultadoEm: agora,
  };
}

function consultaSalva(c: ClienteRow): ConsultaSalvaDto | null {
  if (!c.consultadoEm) return null;
  let extra: Partial<DadosCnpjSalvos> = {};
  try {
    extra = c.dadosCnpjJson ? (JSON.parse(c.dadosCnpjJson) as DadosCnpjSalvos) : {};
  } catch {
    extra = {};
  }
  return {
    situacaoCadastral: c.situacaoCadastral,
    cnae: c.cnae,
    naturezaJuridica: extra.naturezaJuridica ?? null,
    porte: extra.porte ?? null,
    abertura: extra.abertura ?? null,
    socios: extra.socios ?? [],
    consultadoEm: c.consultadoEm,
  };
}

function documentoEmUso(rotulo: 'CPF' | 'CNPJ'): ErroNegocio {
  return new ErroNegocio(`Já existe um cliente com esse ${rotulo}.`, 409, { documento: `Esse ${rotulo} já está cadastrado.` });
}
