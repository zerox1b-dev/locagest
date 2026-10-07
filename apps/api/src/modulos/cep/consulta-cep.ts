import type { EnderecoPorCepDto } from '@locagest/shared';
import { z } from 'zod';
import { ErroNegocio } from '../../erros';

/**
 * Busca de endereço pelo CEP em fonte pública. Trocável sem mexer no resto do sistema.
 * A chamada parte sempre do servidor (nunca do navegador).
 */
export interface ConsultaCep {
  consultar(cep: string): Promise<EnderecoPorCepDto>;
}

const CABECALHOS = { accept: 'application/json', 'user-agent': 'LocaGest/1.0 (sistema interno de locacao)' };

const naoVazio = (v: string | null | undefined) => (v && v.trim() !== '' ? v.trim() : null);

export const cepNaoEncontrado = () =>
  new ErroNegocio('CEP não encontrado. Confira o número ou preencha o endereço manualmente.', 404);
export const cepIndisponivel = () =>
  new ErroNegocio('Não foi possível consultar o CEP agora. Preencha o endereço manualmente.', 503);

/** Resultado "não achei" (a fonte respondeu, mas sem esse CEP), diferente de "a fonte está fora do ar". */
class NaoAchou extends Error {}

const respostaBrasilApi = z.object({
  cep: z.string(),
  state: z.string().nullish(),
  city: z.string().nullish(),
  neighborhood: z.string().nullish(),
  street: z.string().nullish(),
});

export class BrasilApiCep implements ConsultaCep {
  constructor(
    private readonly baseUrl = 'https://brasilapi.com.br/api/cep/v2',
    private readonly timeoutMs = 5000,
    private readonly buscar: typeof fetch = fetch,
  ) {}

  async consultar(cep: string): Promise<EnderecoPorCepDto> {
    let res: Response;
    try {
      res = await this.buscar(`${this.baseUrl}/${cep}`, { signal: AbortSignal.timeout(this.timeoutMs), headers: CABECALHOS });
    } catch {
      throw cepIndisponivel();
    }
    // 404 pode ser CEP inexistente ou falha interna dos serviços da BrasilAPI; quem decide é a reserva.
    if (res.status === 404 || res.status === 400) throw new NaoAchou();
    if (!res.ok) throw cepIndisponivel();
    const analise = respostaBrasilApi.safeParse(await res.json().catch(() => null));
    if (!analise.success) throw cepIndisponivel();
    const d = analise.data;
    return {
      cep,
      logradouro: naoVazio(d.street),
      bairro: naoVazio(d.neighborhood),
      cidade: naoVazio(d.city),
      uf: naoVazio(d.state)?.toUpperCase() ?? null,
    };
  }
}

const respostaViaCep = z.object({
  erro: z.union([z.boolean(), z.string()]).nullish(),
  logradouro: z.string().nullish(),
  bairro: z.string().nullish(),
  localidade: z.string().nullish(),
  uf: z.string().nullish(),
});

export class ViaCep implements ConsultaCep {
  constructor(
    private readonly baseUrl = 'https://viacep.com.br/ws',
    private readonly timeoutMs = 5000,
    private readonly buscar: typeof fetch = fetch,
  ) {}

  async consultar(cep: string): Promise<EnderecoPorCepDto> {
    let res: Response;
    try {
      res = await this.buscar(`${this.baseUrl}/${cep}/json/`, { signal: AbortSignal.timeout(this.timeoutMs), headers: CABECALHOS });
    } catch {
      throw cepIndisponivel();
    }
    if (res.status === 400 || res.status === 404) throw new NaoAchou();
    if (!res.ok) throw cepIndisponivel();
    const analise = respostaViaCep.safeParse(await res.json().catch(() => null));
    if (!analise.success) throw cepIndisponivel();
    const d = analise.data;
    // O ViaCEP responde 200 com {"erro": true} quando o CEP não existe.
    if (d.erro === true || d.erro === 'true') throw new NaoAchou();
    return {
      cep,
      logradouro: naoVazio(d.logradouro),
      bairro: naoVazio(d.bairro),
      cidade: naoVazio(d.localidade),
      uf: naoVazio(d.uf)?.toUpperCase() ?? null,
    };
  }
}

/**
 * Tenta a fonte principal e, se ela não achar ou estiver fora do ar, a reserva. Só diz "CEP não
 * encontrado" quando uma fonte respondeu normalmente que ele não existe.
 */
export class ConsultaCepComReserva implements ConsultaCep {
  constructor(private readonly fontes: ConsultaCep[]) {}

  async consultar(cep: string): Promise<EnderecoPorCepDto> {
    let alguemRespondeu = false;
    for (const fonte of this.fontes) {
      try {
        return await fonte.consultar(cep);
      } catch (e) {
        if (e instanceof NaoAchou) alguemRespondeu = true;
        else if (!(e instanceof ErroNegocio)) throw e;
      }
    }
    throw alguemRespondeu ? cepNaoEncontrado() : cepIndisponivel();
  }
}

/** Guarda os resultados (endereços mudam raramente) e limita as consultas por minuto. */
export class ConsultaCepComCache implements ConsultaCep {
  private readonly cache = new Map<string, { dados: EnderecoPorCepDto; expiraEm: number }>();
  private chamadas: number[] = [];

  constructor(
    private readonly origem: ConsultaCep,
    private readonly ttlMs = 7 * 24 * 3_600_000,
    private readonly limitePorMinuto = 60,
    private readonly agora: () => number = Date.now,
  ) {}

  async consultar(cep: string): Promise<EnderecoPorCepDto> {
    const t = this.agora();
    const guardado = this.cache.get(cep);
    if (guardado && guardado.expiraEm > t) return guardado.dados;

    this.chamadas = this.chamadas.filter((c) => t - c < 60_000);
    if (this.chamadas.length >= this.limitePorMinuto) {
      throw new ErroNegocio('Muitas consultas de CEP seguidas. Aguarde um instante ou preencha manualmente.', 429);
    }
    this.chamadas.push(t);

    const dados = await this.origem.consultar(cep);
    if (this.cache.size >= 2000) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(cep, { dados, expiraEm: t + this.ttlMs });
    return dados;
  }
}

/** Montagem padrão: BrasilAPI, com ViaCEP de reserva, com cache. */
export function criarConsultaCepPadrao(): ConsultaCep {
  return new ConsultaCepComCache(new ConsultaCepComReserva([new BrasilApiCep(), new ViaCep()]));
}
