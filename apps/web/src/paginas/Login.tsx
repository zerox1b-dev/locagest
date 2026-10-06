import { loginSchema } from '@locagest/shared';
import { Loader2, Warehouse } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Campo } from '@/componentes/Campo';
import { ApiError } from '@/lib/api';
import { useSessao } from '@/lib/sessao';

export function Login() {
  const { entrar } = useSessao();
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
            <CardDescription>Use o login e a senha fornecidos pelo administrador.</CardDescription>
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
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
