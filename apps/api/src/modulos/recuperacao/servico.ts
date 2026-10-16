import type { CodigoEnviadoDto, ConfirmarCodigoInput, EmailRecuperacaoDto, RecuperarSenhaInput, TrocarEmailInput } from '@locagest/shared';
import { ErroNegocio } from '../../erros';
import { gerarHash } from '../auth/senha';
import type { SessoesRepositorio } from '../auth/sessoes';
import type { UsuariosRepositorio } from '../usuarios/repositorio';
import type { ServidorLicencas } from './servidor-licencas';

const INDISPONIVEL = 'A recuperação por e-mail não está disponível nesta instalação.';

/**
 * Recuperação da senha do administrador e troca do e-mail de recuperação. O e-mail vive no servidor de
 * licenças (vinculado à chave); aqui fica uma cópia no administrador principal, só para mostrar na tela.
 */
export class RecuperacaoServico {
  constructor(
    private readonly usuarios: UsuariosRepositorio,
    private readonly sessoes: SessoesRepositorio,
    private readonly servidor?: ServidorLicencas,
  ) {}

  get disponivel(): boolean {
    return this.servidor !== undefined;
  }

  private exigirServidor(): ServidorLicencas {
    if (!this.servidor) throw new ErroNegocio(INDISPONIVEL, 404);
    return this.servidor;
  }

  /** Pede o código de recuperação; ele vai para o e-mail vinculado à licença. */
  solicitar(): Promise<CodigoEnviadoDto> {
    return this.exigirServidor().solicitarRecuperacao();
  }

  /** Com o código certo, define a senha nova do administrador principal e encerra as sessões dele. */
  async recuperar(entrada: RecuperarSenhaInput): Promise<{ login: string }> {
    const servidor = this.exigirServidor();
    const admin = this.usuarios.primeiroAdminAtivo();
    if (!admin) throw new ErroNegocio('Não há administrador ativo para recuperar.', 409);
    await servidor.confirmarRecuperacao(entrada.codigo);
    this.usuarios.atualizar(admin.id, {
      senhaHash: await gerarHash(entrada.novaSenha),
      trocarSenha: false,
      tentativasFalhas: 0,
      bloqueadoAte: null,
    });
    this.sessoes.encerrarTodasDoUsuario(admin.id);
    return { login: admin.login };
  }

  /**
   * E-mail de recuperação. O do servidor de licenças é o que vale (é para onde o código vai); a cópia local do
   * administrador é atualizada com ele. Sem conexão, mostra a cópia local.
   */
  async emailAtual(): Promise<EmailRecuperacaoDto> {
    const admin = this.usuarios.primeiroAdminAtivo();
    if (this.servidor) {
      try {
        const doServidor = await this.servidor.emailAtual();
        if (admin && doServidor && admin.email !== doServidor) this.usuarios.atualizar(admin.id, { email: doServidor });
        if (doServidor) return { email: doServidor };
      } catch {
        // sem conexão ou sem licença: cai na cópia local
      }
    }
    return { email: admin?.email ?? null };
  }

  /** Envia o código de confirmação ao e-mail NOVO; a troca só vale depois de confirmada. */
  solicitarTroca(entrada: TrocarEmailInput): Promise<CodigoEnviadoDto> {
    return this.exigirServidor().solicitarTrocaEmail(entrada.email);
  }

  async confirmarTroca(entrada: ConfirmarCodigoInput): Promise<EmailRecuperacaoDto> {
    const email = await this.exigirServidor().confirmarTrocaEmail(entrada.codigo);
    const admin = this.usuarios.primeiroAdminAtivo();
    if (admin) this.usuarios.atualizar(admin.id, { email });
    return { email };
  }
}
