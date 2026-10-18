import {
  recuperarSenhaSchema,
  solicitarRecuperacaoSchema,
  SENHA_MINIMO,
  type CodigoEnviadoDto,
} from "@locagest/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Warehouse } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Campo } from "@/componentes/Campo";
import { Carregando } from "@/componentes/Carregando";
import { RodapeVersao } from "@/componentes/RodapeVersao";
import { api, ApiError } from "@/lib/api";

/** Esqueci a senha: um código vai para o e-mail cadastrado do usuário e vale por poucos minutos. */
export function RecuperarSenha() {
  const navegar = useNavigate();
  const { data, isPending } = useQuery({
    queryKey: ["recuperacao-disponivel"],
    queryFn: () => api<{ disponivel: boolean }>("/auth/recuperacao"),
  });
  const [login, setLogin] = useState("");
  const [enviado, setEnviado] = useState<CodigoEnviadoDto | null>(null);
  const [codigo, setCodigo] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function pedirCodigo() {
    setErro("");
    const v = solicitarRecuperacaoSchema.safeParse({ login });
    if (!v.success) {
      setCampos({ login: v.error.issues[0]?.message ?? "Informe o login." });
      return;
    }
    setCampos({});
    setEnviando(true);
    try {
      setEnviado(
        await api<CodigoEnviadoDto>("/auth/recuperar/solicitar", {
          metodo: "POST",
          corpo: v.data,
        }),
      );
    } catch (err) {
      setErro(
        err instanceof ApiError
          ? err.message
          : "Não foi possível enviar o código. Tente novamente.",
      );
    } finally {
      setEnviando(false);
    }
  }

  async function redefinir(e: FormEvent) {
    e.preventDefault();
    setErro("");
    const r = recuperarSenhaSchema.safeParse({ login, codigo, novaSenha });
    const problemas: Record<string, string> = r.success
      ? {}
      : Object.fromEntries(
          r.error.issues.map((i) => [String(i.path[0]), i.message]),
        );
    if (novaSenha !== confirmacao)
      problemas.confirmacao = "As senhas não são iguais.";
    setCampos(problemas);
    if (!r.success || Object.keys(problemas).length > 0) return;

    setEnviando(true);
    try {
      const { login } = await api<{ login: string }>(
        "/auth/recuperar/confirmar",
        { corpo: r.data },
      );
      toast.success(
        `Senha redefinida. Entre com o login "${login}" e a nova senha.`,
      );
      navegar("/entrar", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setCampos(err.campos);
        if (Object.keys(err.campos).length === 0) setErro(err.message);
      } else setErro("Não foi possível redefinir a senha.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <Warehouse className="size-6 text-primary" aria-hidden />
          <span className="text-xl font-semibold tracking-tight">LocaGest</span>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recuperar a senha</CardTitle>
            <CardDescription>
              {isPending
                ? " "
                : !data?.disponivel
                  ? "Disponível só no aplicativo instalado e ativado."
                  : enviado
                    ? `Enviamos um código para ${enviado.email}. Ele vale por ${enviado.validadeMinutos} minutos.`
                    : "Informe o seu login. Enviaremos um código para o e-mail cadastrado nele."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isPending ? (
              <Carregando />
            ) : !data?.disponivel ? (
              <p className="text-sm text-muted-foreground">
                Para recuperar o acesso, use o computador onde o LocaGest foi
                instalado, ou peça a um administrador que redefina a sua senha.
              </p>
            ) : !enviado ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void pedirCodigo();
                }}
                noValidate
              >
                <FieldGroup>
                  <Campo id="login" rotulo="Login" erro={campos.login}>
                    <Input
                      id="login"
                      autoFocus
                      autoCapitalize="none"
                      autoComplete="username"
                      value={login}
                      onChange={(e) => setLogin(e.target.value)}
                      aria-invalid={!!campos.login}
                    />
                  </Campo>
                  {erro && <FieldError role="alert">{erro}</FieldError>}
                  <Button
                    type="submit"
                    size="lg"
                    className="w-full"
                    disabled={enviando}
                  >
                    {enviando && <Loader2 className="animate-spin" />}
                    Enviar código por e-mail
                  </Button>
                </FieldGroup>
              </form>
            ) : (
              <form onSubmit={redefinir} noValidate>
                <FieldGroup>
                  <Campo
                    id="codigo"
                    rotulo="Código recebido"
                    erro={campos.codigo}
                  >
                    <Input
                      id="codigo"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      autoFocus
                      value={codigo}
                      onChange={(e) =>
                        setCodigo(e.target.value.replace(/\D/g, ""))
                      }
                      aria-invalid={!!campos.codigo}
                    />
                  </Campo>
                  <Campo
                    id="novaSenha"
                    rotulo="Nova senha"
                    erro={campos.novaSenha}
                    dica={`Pelo menos ${SENHA_MINIMO} caracteres.`}
                  >
                    <Input
                      id="novaSenha"
                      type="password"
                      autoComplete="new-password"
                      value={novaSenha}
                      onChange={(e) => setNovaSenha(e.target.value)}
                      aria-invalid={!!campos.novaSenha}
                    />
                  </Campo>
                  <Campo
                    id="confirmacao"
                    rotulo="Repita a nova senha"
                    erro={campos.confirmacao}
                  >
                    <Input
                      id="confirmacao"
                      type="password"
                      autoComplete="new-password"
                      value={confirmacao}
                      onChange={(e) => setConfirmacao(e.target.value)}
                      aria-invalid={!!campos.confirmacao}
                    />
                  </Campo>
                  {erro && <FieldError role="alert">{erro}</FieldError>}
                  <Button
                    type="submit"
                    size="lg"
                    disabled={enviando}
                    className="w-full"
                  >
                    {enviando && <Loader2 className="animate-spin" />}
                    Redefinir senha
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={enviando}
                    onClick={() => void pedirCodigo()}
                  >
                    Enviar um novo código
                  </Button>
                </FieldGroup>
              </form>
            )}
          </CardContent>
        </Card>
        <p className="mt-4 text-center">
          <Link
            to="/entrar"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Voltar para o login
          </Link>
        </p>
        <RodapeVersao className="mt-6 text-center" />
      </div>
    </main>
  );
}
