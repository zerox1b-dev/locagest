import type { Endereco, SocioDto } from '@locagest/shared';
import { z } from 'zod';
import { ErroNegocio } from '../../erros';

/** Dados do CNPJ já no formato do cadastro (sem o aviso de "cliente já existe", que é do serviço). */
export interface DadosCnpj {
  documento: string;
  nome: string;
  nomeFantasia: string | null;
  email: string | null;
  telefone: string | null;
  endereco: Endereco;
  situacaoCadastral: string | null;
  cnae: string | null;
  naturezaJuridica: string | null;
  porte: string | null;
  abertura: string | null;
  socios: SocioDto[];
}

/**
 * Consulta de CNPJ em fonte externa. Trocável (BrasilAPI hoje; ReceitaWS ou publica.cnpj.ws
 * como plano B) sem mexer no resto do sistema. A chamada parte sempre do servidor.
 */
export interface ConsultaCnpj {
  consultar(cnpj: string): Promise<DadosCnpj>;
}

const naoVazio = (v: string | null | undefined) => (v && v.trim() !== '' ? v.trim() : null);

const respostaBrasilApi = z.object({
  razao_social: z.string().nullish(),
  nome_fantasia: z.string().nullish(),
  email: z.string().nullish(),
  ddd_telefone_1: z.string().nullish(),
  cep: z.string().nullish(),
  logradouro: z.string().nullish(),
  numero: z.string().nullish(),
  complemento: z.string().nullish(),
  bairro: z.string().nullish(),
  municipio: z.string().nullish(),
  uf: z.string().nullish(),
  descricao_situacao_cadastral: z.string().nullish(),
  cnae_fiscal: z.number().nullish(),
  cnae_fiscal_descricao: z.string().nullish(),
  natureza_juridica: z.string().nullish(),
  porte: z.string().nullish(),
  data_inicio_atividade: z.string().nullish(),
  qsa: z
    .array(z.object({ nome_socio: z.string().nullish(), qualificacao_socio: z.string().nullish() }))
    .nullish(),
});

export class BrasilApiCnpj implements ConsultaCnpj {
  constructor(
    private readonly baseUrl = 'https://brasilapi.com.br/api/cnpj/v1',
    private readonly timeoutMs = 6000,
    private readonly buscar: typeof fetch = fetch,
  ) {}

  async consultar(cnpj: string): Promise<DadosCnpj> {
    let res: Response;
    try {
      res = await this.buscar(`${this.baseUrl}/${cnpj}`, {
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { accept: 'application/json', 'user-agent': 'LocaGest/1.0 (sistema interno de locacao)' },
      });
    } catch {
      throw indisponivel();
    }

    if (res.status === 404 || res.status === 400) {
      throw new ErroNegocio('CNPJ não encontrado na Receita Federal. Confira o número ou preencha manualmente.', 404);
    }
    if (!res.ok) throw indisponivel();

    const analise = respostaBrasilApi.safeParse(await res.json().catch(() => null));
    if (!analise.success || !analise.data.razao_social) throw indisponivel();
    const d = analise.data;

    const telefone = (d.ddd_telefone_1 ?? '').replace(/\D/g, '');
    return {
      documento: cnpj,
      nome: d.razao_social!.trim(),
      nomeFantasia: naoVazio(d.nome_fantasia),
      email: naoVazio(d.email)?.toLowerCase() ?? null,
      telefone: /^\d{10,11}$/.test(telefone) ? telefone : null,
      endereco: {
        cep: naoVazio(d.cep?.replace(/\D/g, '')),
        logradouro: naoVazio(d.logradouro),
        numero: naoVazio(d.numero),
        complemento: naoVazio(d.complemento),
        bairro: naoVazio(d.bairro),
        cidade: naoVazio(d.municipio),
        uf: naoVazio(d.uf)?.toUpperCase() ?? null,
      },
      situacaoCadastral: naoVazio(d.descricao_situacao_cadastral),
      cnae: d.cnae_fiscal ? `${d.cnae_fiscal}${d.cnae_fiscal_descricao ? ` - ${d.cnae_fiscal_descricao}` : ''}` : null,
      naturezaJuridica: naoVazio(d.natureza_juridica),
      porte: naoVazio(d.porte),
      abertura: naoVazio(d.data_inicio_atividade),
      socios: (d.qsa ?? [])
        .filter((s) => naoVazio(s.nome_socio))
        .map((s) => ({ nome: s.nome_socio!.trim(), qualificacao: naoVazio(s.qualificacao_socio) })),
    };
  }
}

const indisponivel = () =>
  new ErroNegocio('Não foi possível consultar a Receita Federal agora. Preencha os dados manualmente.', 503);

/** Guarda o resultado por um tempo e limita as chamadas, para não sobrecarregar a fonte pública. */
export class ConsultaCnpjComCache implements ConsultaCnpj {
  private readonly cache = new Map<string, { dados: DadosCnpj; expiraEm: number }>();
  private chamadas: number[] = [];

  constructor(
    private readonly origem: ConsultaCnpj,
    private readonly ttlMs = 24 * 3_600_000,
    private readonly limitePorMinuto = 30,
    private readonly agora: () => number = Date.now,
  ) {}

  async consultar(cnpj: string): Promise<DadosCnpj> {
    const t = this.agora();
    const guardado = this.cache.get(cnpj);
    if (guardado && guardado.expiraEm > t) return guardado.dados;

    this.chamadas = this.chamadas.filter((c) => t - c < 60_000);
    if (this.chamadas.length >= this.limitePorMinuto) {
      throw new ErroNegocio('Muitas consultas seguidas. Aguarde um minuto ou preencha manualmente.', 429);
    }
    this.chamadas.push(t);

    const dados = await this.origem.consultar(cnpj);
    if (this.cache.size >= 500) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(cnpj, { dados, expiraEm: t + this.ttlMs });
    return dados;
  }
}
