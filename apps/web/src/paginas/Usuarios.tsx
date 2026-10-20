import {
  criarUsuarioSchema,
  editarUsuarioSchema,
  redefinirSenhaSchema,
  SENHA_MINIMO,
  type Perfil,
  type PerfilAcessoDto,
  type UsuarioDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, Loader2, Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { api, ApiError } from '@/lib/api';
import { useSessao } from '@/lib/sessao';
import { enterNaoEnviaFormulario } from '@/lib/formulario';
import { PerfisAcesso, usePerfisDeAcesso } from '@/paginas/PerfisAcesso';
import { cn } from '@/lib/utils';

const PERFIS: { value: Perfil; label: string }[] = [
  { value: 'usuario', label: 'Usuário' },
  { value: 'admin', label: 'Administrador' },
];

const rotuloPerfil = (p: Perfil) => PERFIS.find((x) => x.value === p)?.label ?? p;

/** O que mostrar como "acesso" de um usuário: Administrador, ou o nome do perfil de acesso. */
const rotuloAcesso = (u: UsuarioDto) => (u.perfil === 'admin' ? 'Administrador' : (u.perfilAcesso ?? 'Sem perfil'));

const formatarData = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Nunca entrou';

/** `modelo` (duplicar): o novo usuário já nasce com o mesmo tipo e perfil de acesso de um existente. */
type Alvo = { tipo: 'novo'; modelo?: UsuarioDto } | { tipo: 'editar'; usuario: UsuarioDto } | { tipo: 'senha'; usuario: UsuarioDto };

export function Usuarios() {
  const { usuario: eu } = useSessao();
  // Só o administrador de verdade mexe em perfis de acesso e em outros administradores; quem só "gerencia usuários" cuida dos comuns.
  const ehAdmin = eu?.perfil === 'admin';
  const [aba, setAba] = useState<'usuarios' | 'perfis'>('usuarios');
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const { data, isPending, error } = useQuery({
    queryKey: ['usuarios'],
    queryFn: () => api<UsuarioDto[]>('/usuarios'),
  });
  const perfis = usePerfisDeAcesso();

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold">Usuários</h1>
        </div>
        {aba === 'usuarios' && (
          <Button onClick={() => setAlvo({ tipo: 'novo' })}>
            <Plus />
            Novo usuário
          </Button>
        )}
      </div>

      {ehAdmin && (
        <div role="tablist" aria-label="Usuários e perfis" className="mb-5 inline-flex rounded-lg border bg-card p-0.5">
          {([
            ['usuarios', 'Usuários'],
            ['perfis', 'Perfis de acesso'],
          ] as const).map(([chave, rotulo]) => (
            <button
              key={chave}
              type="button"
              role="tab"
              aria-selected={aba === chave}
              onClick={() => setAba(chave)}
              className={cn('rounded-md px-3.5 py-1.5 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50', aba === chave ? 'bg-accent font-medium' : 'text-muted-foreground hover:text-foreground')}
            >
              {rotulo}
            </button>
          ))}
        </div>
      )}

      {aba === 'perfis' && ehAdmin ? (
        <PerfisAcesso />
      ) : (
        <>

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead className="hidden md:table-cell">Login</TableHead>
                <TableHead className="hidden md:table-cell">Acesso</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="hidden md:table-cell">Último acesso</TableHead>
                <TableHead className="w-20 text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">
                    {u.nome}
                    <span className="block text-xs font-normal text-muted-foreground md:hidden">
                      {rotuloAcesso(u)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{u.login}</TableCell>
                  <TableCell className="hidden md:table-cell">{rotuloAcesso(u)}</TableCell>
                  <TableCell>
                    {!u.ativo ? (
                      <Badge variant="secondary">Desativado</Badge>
                    ) : u.trocarSenha ? (
                      <Badge variant="outline" className="border-warning/40 bg-warning-soft text-warning">
                        Senha provisória
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-success/30 bg-success-soft text-success">
                        Ativo
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">
                    {formatarData(u.ultimoAcessoEm)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {/* Quem só gerencia usuários não mexe em administradores. */}
                    {(ehAdmin || u.perfil !== 'admin') && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Editar ${u.nome}`}
                          title="Editar"
                          onClick={() => setAlvo({ tipo: 'editar', usuario: u })}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Criar outro usuário igual a ${u.nome}`}
                          title="Duplicar: novo usuário com o mesmo acesso"
                          onClick={() => setAlvo({ tipo: 'novo', modelo: u })}
                        >
                          <Copy />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Redefinir a senha de ${u.nome}`}
                          title="Redefinir senha"
                          onClick={() => setAlvo({ tipo: 'senha', usuario: u })}
                        >
                          <KeyRound />
                        </Button>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {alvo?.tipo === 'novo' && (
        <FormularioNovo key={alvo.modelo?.id ?? 'novo'} modelo={alvo.modelo ?? null} perfis={perfis.data ?? []} ehAdmin={ehAdmin} aoFechar={() => setAlvo(null)} />
      )}
      <FormularioEditar
        usuario={alvo?.tipo === 'editar' ? alvo.usuario : null}
        perfis={perfis.data ?? []}
        ehAdmin={ehAdmin}
        aoFechar={() => setAlvo(null)}
      />
      <FormularioSenha usuario={alvo?.tipo === 'senha' ? alvo.usuario : null} aoFechar={() => setAlvo(null)} />
        </>
      )}
    </div>
  );
}

function useEnvio(aoSucesso: () => void) {
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const tratar = (err: unknown) => {
    if (err instanceof ApiError) {
      setCampos(err.campos);
      setErro(Object.keys(err.campos).length === 0 ? err.message : '');
    } else setErro('Não foi possível salvar. Tente novamente.');
  };
  const limpar = () => {
    setCampos({});
    setErro('');
  };
  return { campos, setCampos, erro, tratar, limpar, aoSucesso };
}

function RodapeForm({ enviando, rotulo, aoCancelar }: { enviando: boolean; rotulo: string; aoCancelar: () => void }) {
  return (
    <DialogFooter className="mt-4">
      <Button type="button" variant="outline" onClick={aoCancelar}>
        Cancelar
      </Button>
      <Button type="submit" disabled={enviando}>
        {enviando && <Loader2 className="animate-spin" />}
        {rotulo}
      </Button>
    </DialogFooter>
  );
}

function FormularioNovo({ modelo, perfis, ehAdmin, aoFechar }: { modelo: UsuarioDto | null; perfis: PerfilAcessoDto[]; ehAdmin: boolean; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [nome, setNome] = useState('');
  const [login, setLogin] = useState('');
  const [email, setEmail] = useState('');
  const [perfil, setPerfil] = useState<Perfil>(ehAdmin ? (modelo?.perfil ?? 'usuario') : 'usuario');
  // Duplicar: já vem o perfil de acesso do usuário copiado; senão, o padrão dos novos usuários.
  const [perfilAcessoId, setPerfilAcessoId] = useState<number | null>(modelo?.perfilAcessoId ?? perfis.find((p) => p.padrao)?.id ?? null);
  const [senhaProvisoria, setSenhaProvisoria] = useState('');
  const envio = useEnvio(aoFechar);

  const criar = useMutation({
    mutationFn: (corpo: unknown) => api<UsuarioDto>('/usuarios', { corpo }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['usuarios'] });
      toast.success('Usuário criado. Ele troca a senha no primeiro acesso.');
      reiniciar();
      aoFechar();
    },
    onError: envio.tratar,
  });

  function reiniciar() {
    setNome('');
    setLogin('');
    setEmail('');
    setSenhaProvisoria('');
    envio.limpar();
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = criarUsuarioSchema.safeParse({ nome, login, email, perfil, perfilAcessoId: perfil === 'usuario' ? perfilAcessoId : null, senhaProvisoria });
    if (!r.success) {
      envio.setCampos(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    envio.limpar();
    criar.mutate(r.data);
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) {
          reiniciar();
          aoFechar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{modelo ? 'Duplicar usuário' : 'Novo usuário'}</DialogTitle>
          {modelo && <DialogDescription>Nome, login e senha em branco; o acesso vem igual ao de {modelo.nome}.</DialogDescription>}
        </DialogHeader>
        <form onSubmit={enviar} onKeyDown={enterNaoEnviaFormulario} noValidate>
          <FieldGroup>
            <Campo id="novo-nome" rotulo="Nome" erro={envio.campos.nome}>
              <Input id="novo-nome" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} aria-invalid={!!envio.campos.nome} />
            </Campo>
            <Campo id="novo-login" rotulo="Login" erro={envio.campos.login}>
              <Input id="novo-login" autoCapitalize="none" value={login} onChange={(e) => setLogin(e.target.value)} aria-invalid={!!envio.campos.login} />
            </Campo>
            <Campo id="novo-email" rotulo="E-mail (opcional)" erro={envio.campos.email} dica="Recebe o código se a pessoa esquecer a senha.">
              <Input id="novo-email" type="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!envio.campos.email} />
            </Campo>
            {ehAdmin && (
              <Campo id="novo-perfil" rotulo="Tipo">
                <SeletorPerfil id="novo-perfil" valor={perfil} aoMudar={setPerfil} />
              </Campo>
            )}
            {perfil === 'usuario' && (
              <Campo id="novo-acesso" rotulo="Perfil de acesso" erro={envio.campos.perfilAcessoId} dica="O que esta pessoa pode fazer no sistema.">
                <SeletorPerfilDeAcesso id="novo-acesso" perfis={perfis} valor={perfilAcessoId} aoMudar={setPerfilAcessoId} />
              </Campo>
            )}
            <Campo id="novo-senha" rotulo="Senha provisória" erro={envio.campos.senhaProvisoria} dica={`Pelo menos ${SENHA_MINIMO} caracteres.`}>
              <Input id="novo-senha" value={senhaProvisoria} onChange={(e) => setSenhaProvisoria(e.target.value)} autoComplete="off" aria-invalid={!!envio.campos.senhaProvisoria} />
            </Campo>
            {envio.erro && <FieldError role="alert">{envio.erro}</FieldError>}
          </FieldGroup>
          <RodapeForm enviando={criar.isPending} rotulo="Criar usuário" aoCancelar={() => { reiniciar(); aoFechar(); }} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SeletorPerfil({ id, valor, aoMudar }: { id: string; valor: Perfil; aoMudar: (p: Perfil) => void }) {
  return (
    <Select items={PERFIS} value={valor} onValueChange={(v) => aoMudar(v as Perfil)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PERFIS.map((p) => (
          <SelectItem key={p.value} value={p.value}>
            {p.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SeletorPerfilDeAcesso({ id, perfis, valor, aoMudar }: { id: string; perfis: PerfilAcessoDto[]; valor: number | null; aoMudar: (id: number) => void }) {
  const itens = perfis.map((p) => ({ value: String(p.id), label: p.nome }));
  return (
    <Select items={itens} value={valor === null ? '' : String(valor)} onValueChange={(v) => aoMudar(Number(v))}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Escolha um perfil" />
      </SelectTrigger>
      <SelectContent>
        {itens.map((p) => (
          <SelectItem key={p.value} value={p.value}>
            {p.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function FormularioEditar({ usuario, perfis, ehAdmin, aoFechar }: { usuario: UsuarioDto | null; perfis: PerfilAcessoDto[]; ehAdmin: boolean; aoFechar: () => void }) {
  return (
    <Dialog open={usuario !== null} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent>{usuario && <ConteudoEditar key={usuario.id} usuario={usuario} perfis={perfis} ehAdmin={ehAdmin} aoFechar={aoFechar} />}</DialogContent>
    </Dialog>
  );
}

function ConteudoEditar({ usuario, perfis, ehAdmin, aoFechar }: { usuario: UsuarioDto; perfis: PerfilAcessoDto[]; ehAdmin: boolean; aoFechar: () => void }) {
  const qc = useQueryClient();
  const { usuario: eu } = useSessao();
  const [nome, setNome] = useState(usuario.nome);
  const [email, setEmail] = useState(usuario.email ?? '');
  const [perfil, setPerfil] = useState<Perfil>(usuario.perfil);
  const [perfilAcessoId, setPerfilAcessoId] = useState<number | null>(usuario.perfilAcessoId ?? perfis.find((p) => p.padrao)?.id ?? null);
  const [ativo, setAtivo] = useState(usuario.ativo);
  const envio = useEnvio(aoFechar);
  const ehEu = eu?.id === usuario.id;

  const salvar = useMutation({
    mutationFn: (corpo: unknown) => api<UsuarioDto>(`/usuarios/${usuario.id}`, { metodo: 'PUT', corpo }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['usuarios'] });
      toast.success('Usuário atualizado.');
      aoFechar();
    },
    onError: envio.tratar,
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = editarUsuarioSchema.safeParse({ nome, email, perfil, perfilAcessoId: perfil === 'usuario' ? perfilAcessoId : null, ativo });
    if (!r.success) {
      envio.setCampos(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    envio.limpar();
    salvar.mutate(r.data);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Editar usuário</DialogTitle>
        <DialogDescription>Login: {usuario.login}</DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} noValidate>
        <FieldGroup>
          <Campo id="ed-nome" rotulo="Nome" erro={envio.campos.nome}>
            <Input id="ed-nome" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} aria-invalid={!!envio.campos.nome} />
          </Campo>
          <Campo id="ed-email" rotulo="E-mail (opcional)" erro={envio.campos.email} dica="Recebe o código se a pessoa esquecer a senha.">
            <Input id="ed-email" type="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!envio.campos.email} />
          </Campo>
          {ehAdmin && (
            <Campo id="ed-perfil" rotulo="Tipo">
              <SeletorPerfil id="ed-perfil" valor={perfil} aoMudar={setPerfil} />
            </Campo>
          )}
          {perfil === 'usuario' && (
            <Campo id="ed-acesso" rotulo="Perfil de acesso" erro={envio.campos.perfilAcessoId} dica="O que esta pessoa pode fazer no sistema.">
              <SeletorPerfilDeAcesso id="ed-acesso" perfis={perfis} valor={perfilAcessoId} aoMudar={setPerfilAcessoId} />
            </Campo>
          )}
          <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
            <div>
              <label htmlFor="ed-ativo" className="text-sm font-medium">
                Usuário ativo
              </label>
              <p className="text-xs text-muted-foreground">
                {ehEu ? 'Você não pode desativar o próprio usuário.' : 'Desativado, não consegue entrar no sistema.'}
              </p>
            </div>
            <Switch id="ed-ativo" checked={ativo} onCheckedChange={setAtivo} disabled={ehEu} />
          </div>
          {envio.erro && <FieldError role="alert">{envio.erro}</FieldError>}
        </FieldGroup>
        <RodapeForm enviando={salvar.isPending} rotulo="Salvar" aoCancelar={aoFechar} />
      </form>
    </>
  );
}

function FormularioSenha({ usuario, aoFechar }: { usuario: UsuarioDto | null; aoFechar: () => void }) {
  return (
    <Dialog open={usuario !== null} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent>{usuario && <ConteudoSenha key={usuario.id} usuario={usuario} aoFechar={aoFechar} />}</DialogContent>
    </Dialog>
  );
}

function ConteudoSenha({ usuario, aoFechar }: { usuario: UsuarioDto; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [senhaProvisoria, setSenhaProvisoria] = useState('');
  const envio = useEnvio(aoFechar);

  const redefinir = useMutation({
    mutationFn: (corpo: unknown) => api(`/usuarios/${usuario.id}/redefinir-senha`, { corpo }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['usuarios'] });
      toast.success('Senha redefinida. A pessoa troca no próximo acesso.');
      aoFechar();
    },
    onError: envio.tratar,
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = redefinirSenhaSchema.safeParse({ senhaProvisoria });
    if (!r.success) {
      envio.setCampos(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    envio.limpar();
    redefinir.mutate(r.data);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Redefinir senha</DialogTitle>
        <DialogDescription>
          {usuario.nome} sai de todos os aparelhos e define uma senha nova no próximo acesso.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} noValidate>
        <FieldGroup>
          <Campo id="rs-senha" rotulo="Nova senha provisória" erro={envio.campos.senhaProvisoria} dica={`Pelo menos ${SENHA_MINIMO} caracteres.`}>
            <Input id="rs-senha" autoFocus autoComplete="off" value={senhaProvisoria} onChange={(e) => setSenhaProvisoria(e.target.value)} aria-invalid={!!envio.campos.senhaProvisoria} />
          </Campo>
          {envio.erro && <FieldError role="alert">{envio.erro}</FieldError>}
        </FieldGroup>
        <RodapeForm enviando={redefinir.isPending} rotulo="Redefinir senha" aoCancelar={aoFechar} />
      </form>
    </>
  );
}
