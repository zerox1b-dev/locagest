import { SENHA_MINIMO, trocarSenhaSchema, type SessaoDto } from '@locagest/shared';
import { Loader2, LogOut } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Campo } from '@/componentes/Campo';
import { api, ApiError } from '@/lib/api';
import { useSessao } from '@/lib/sessao';
import { cn } from '@/lib/utils';

/** `obrigatoria`: primeiro acesso com senha provisória, antes de liberar o sistema. */
export function TrocarSenha({ obrigatoria = false }: { obrigatoria?: boolean }) {
  const { atualizar, sair } = useSessao();
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const r = trocarSenhaSchema.safeParse({ senhaAtual, novaSenha });
    const problemas: Record<string, string> = r.success
      ? {}
      : Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
    if (novaSenha !== confirmacao) problemas.confirmacao = 'As senhas não são iguais.';
    setCampos(problemas);
    if (!r.success || Object.keys(problemas).length > 0) return;

    setEnviando(true);
    try {
      const { usuario } = await api<SessaoDto>('/auth/trocar-senha', { corpo: r.data });
      atualizar(usuario);
      toast.success('Senha alterada.');
      setSenhaAtual('');
      setNovaSenha('');
      setConfirmacao('');
    } catch (err) {
      if (err instanceof ApiError) {
        setCampos(err.campos);
        if (Object.keys(err.campos).length === 0) setErro(err.message);
      } else setErro('Não foi possível alterar a senha.');
    } finally {
      setEnviando(false);
    }
  }

  const cartao = (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-lg">{obrigatoria ? 'Defina sua senha' : 'Trocar minha senha'}</CardTitle>
        <CardDescription>
          {obrigatoria
            ? 'Você entrou com uma senha provisória. Escolha uma senha só sua para continuar.'
            : `Use pelo menos ${SENHA_MINIMO} caracteres.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={enviar} noValidate>
          <FieldGroup>
            <Campo id="senhaAtual" rotulo={obrigatoria ? 'Senha provisória' : 'Senha atual'} erro={campos.senhaAtual}>
              <Input
                id="senhaAtual"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
                aria-invalid={!!campos.senhaAtual}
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
            <Campo id="confirmacao" rotulo="Repita a nova senha" erro={campos.confirmacao}>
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
            <Button type="submit" size="lg" disabled={enviando} className="w-full">
              {enviando && <Loader2 className="animate-spin" />}
              Salvar nova senha
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );

  if (!obrigatoria) {
    return (
      <div>
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Trocar minha senha</h1>
        {cartao}
      </div>
    );
  }

  return (
    <main className={cn('flex min-h-screen flex-col items-center justify-center gap-4 px-4 py-10')}>
      {cartao}
      <Button variant="ghost" size="sm" onClick={() => void sair()}>
        <LogOut />
        Sair
      </Button>
    </main>
  );
}
