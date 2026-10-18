import type { CodigoEnviadoDto, ConfirmarCodigoInput, EmailRecuperacaoDto, RecuperarSenhaInput, SolicitarRecuperacaoInput, TrocarEmailInput } from '@locagest/shared';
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

  /**
   * Usuário ativo e e-mail para onde vai o código. O e-mail é o cadastrado no usuário; o administrador principal sem
   * e-mail próprio usa o da licença (destino indefinido). Mensagem igual para login inexistente e usuário sem e-mail.
   */
  private alvo(login: string) {
    const usuario = this.usuarios.porLogin(login);
    const ehAdminPrincipal = usuario !== undefined && usuario.id === this.usuarios.primeiroAdminAtivo()?.id;
    if (!usuario || !usuario.ativo || (!usuario.email && !ehAdminPrincipal)) {
      throw new ErroNegocio('Não foi possível enviar o código para este login. Confira o login ou peça a um administrador que cadastre o seu e-mail.', 400);
    }
    return { usuario, destino: usuario.email ?? undefined };
  }

  /** Pede o código de recuperação; ele vai para o e-mail cadastrado do usuário. */
  solicitar(entrada: SolicitarRecuperacaoInput): Promise<CodigoEnviadoDto> {
    const servidor = this.exigirServidor();
    return servidor.solicitarRecuperacao(this.alvo(entrada.login).destino);
  }

  /** Com o código certo (enviado ao e-mail do usuário), define a senha nova dele e encerra as sessões dele. */
  async recuperar(entrada: RecuperarSenhaInput): Promise<{ login: string }> {
    const servidor = this.exigirServidor();
    const { usuario, destino } = this.alvo(entrada.login);
    const enviadoPara = await servidor.confirmarRecuperacao(entrada.codigo);
    // O código tem de ter ido para o e-mail deste usuário (a licença é uma só, e vários usuários pedem códigos).
    if (destino && enviadoPara !== destino) throw new ErroNegocio('Este código foi enviado para outro e-mail. Peça um novo código para este login.', 403);
    this.usuarios.atualizar(usuario.id, {
      senhaHash: await gerarHash(entrada.novaSenha),
      trocarSenha: false,
      tentativasFalhas: 0,
      bloqueadoAte: null,
    });
    this.sessoes.encerrarTodasDoUsuario(usuario.id);
    return { login: usuario.login };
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
