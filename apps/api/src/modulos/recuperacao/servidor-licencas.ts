import { existsSync, readFileSync } from 'node:fs';
import { ErroNegocio } from '../../erros';

/** O que a API precisa do servidor de licenças (Cloudflare Worker) para recuperar senha e trocar o e-mail. */
export interface ServidorLicencas {
  /** E-mail vinculado à licença (completo), ou null se ainda não há. */
  emailAtual(): Promise<string | null>;
  /** Sem `destino`, o código vai para o e-mail da licença; com ele, para o e-mail do usuário que recupera a senha. */
  solicitarRecuperacao(destino?: string): Promise<{ email: string; validadeMinutos: number }>;
  /** Lança ErroNegocio se o código estiver errado, expirado ou já usado. Devolve o e-mail para onde o código foi (null em servidor antigo). */
  confirmarRecuperacao(codigo: string): Promise<string | null>;
  solicitarTrocaEmail(email: string): Promise<{ email: string; validadeMinutos: number }>;
  /** Devolve o e-mail novo, já vinculado à licença. */
  confirmarTrocaEmail(codigo: string): Promise<string>;
}

/** Fala com o servidor de licenças usando o token desta instalação (o que ela recebeu ao ativar). */
export class ServidorLicencasHttp implements ServidorLicencas {
  constructor(
    private readonly url: string,
    /** Arquivo `licenca.json` gravado pelo app desktop na ativação. */
    private readonly arquivoDoToken: string,
    private readonly buscar: typeof fetch = fetch,
  ) {}

  private lerToken(): string {
    try {
      const token = existsSync(this.arquivoDoToken) ? JSON.parse(readFileSync(this.arquivoDoToken, 'utf8')).token : null;
      if (typeof token === 'string' && token) return token;
    } catch {
      // arquivo ilegível: tratado abaixo
    }
    throw new ErroNegocio('Esta instalação não está ativada. Ative o sistema com a chave de licença.', 403);
  }

  private async chamar<T>(rota: string, corpo: Record<string, unknown>): Promise<T> {
    let resposta: Response;
    try {
      resposta = await this.buscar(`${this.url}${rota}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: this.lerToken(), ...corpo }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (e) {
      if (e instanceof ErroNegocio) throw e;
      throw new ErroNegocio('Não foi possível falar com o servidor de licenças. Confira a conexão com a internet e tente de novo.', 502);
    }
    const json = (await resposta.json().catch(() => null)) as { erro?: string } | null;
    if (!resposta.ok) {
      // 401 é reservado ao login do sistema; qualquer recusa do servidor de licenças vira 403 (ou o status dela).
      const status = resposta.status === 401 ? 403 : resposta.status === 410 ? 400 : resposta.status;
      throw new ErroNegocio(json?.erro ?? 'O servidor de licenças recusou o pedido.', status);
    }
    return json as T;
  }

  async emailAtual() {
    return (await this.chamar<{ email: string | null }>('/email/atual', {})).email;
  }

  solicitarRecuperacao(destino?: string) {
    return this.chamar<{ email: string; validadeMinutos: number }>('/recuperar/solicitar', destino ? { email: destino } : {});
  }

  async confirmarRecuperacao(codigo: string) {
    return (await this.chamar<{ email?: string }>('/recuperar/confirmar', { codigo })).email ?? null;
  }

  solicitarTrocaEmail(email: string) {
    return this.chamar<{ email: string; validadeMinutos: number }>('/email/solicitar', { email });
  }

  async confirmarTrocaEmail(codigo: string) {
    return (await this.chamar<{ email: string }>('/email/confirmar', { codigo })).email;
  }
}
