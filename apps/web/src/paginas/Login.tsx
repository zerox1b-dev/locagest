import { loginSchema } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Warehouse } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Campo } from '@/componentes/Campo';
import { RodapeVersao } from '@/componentes/RodapeVersao';
import { api, ApiError } from '@/lib/api';
import { useSessao } from '@/lib/sessao';

export function Login() {
  const { entrar } = useSessao();
  // O link "Esqueci a senha" só aparece onde há como recuperar (aplicativo instalado e ativado).
  const recuperacao = useQuery({ queryKey: ['recuperacao-disponivel'], queryFn: () => api<{ disponivel: boolean }>('/auth/recuperacao') });
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const r = loginSchema.safeParse({ login, senha });
    if (!r.success) {
      setCampos(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setCampos({});
    setEnviando(true);
    try {
      await entrar(r.data);
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não foi possível entrar. Tente novamente.');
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
            <CardTitle className="text-lg">Entrar</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={enviar} noValidate>
              <FieldGroup>
                <Campo id="login" rotulo="Login" erro={campos.login}>
                  <Input
                    id="login"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoFocus
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    aria-invalid={!!campos.login}
                  />
                </Campo>
                <Campo id="senha" rotulo="Senha" erro={campos.senha}>
                  <Input
                    id="senha"
                    type="password"
                    autoComplete="current-password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    aria-invalid={!!campos.senha}
                  />
                </Campo>
                {erro && <FieldError role="alert">{erro}</FieldError>}
                <Button type="submit" size="lg" disabled={enviando} className="w-full">
                  {enviando && <Loader2 className="animate-spin" />}
                  Entrar
                </Button>
              </FieldGroup>
            </form>
            {recuperacao.data?.disponivel && (
              <p className="mt-4 text-center text-sm">
                <Link to="/recuperar-senha" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Esqueci a senha
                </Link>
              </p>
            )}
          </CardContent>
        </Card>
        <RodapeVersao className="mt-6 text-center" />
      </div>
    </main>
  );
}
