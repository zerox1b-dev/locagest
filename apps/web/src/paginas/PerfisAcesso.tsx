import {
  GRUPOS_DE_PERMISSAO,
  PERMISSOES,
  salvarPerfilAcessoSchema,
  type PerfilAcessoDto,
  type Permissao,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

export const usePerfisDeAcesso = () => useQuery({ queryKey: ['perfis'], queryFn: () => api<PerfilAcessoDto[]>('/perfis') });

const resumo = (p: PerfilAcessoDto) => (p.permissoes.length === 0 ? 'Só consulta' : `${p.permissoes.length} ${p.permissoes.length === 1 ? 'permissão' : 'permissões'}`);

type Alvo = { tipo: 'novo' } | { tipo: 'editar'; perfil: PerfilAcessoDto };

/** Usuários > Perfis de acesso: o administrador cria perfis marcando o que cada um pode fazer e escolhe o perfil de cada usuário. */
export function PerfisAcesso() {
  const qc = useQueryClient();
  const { data, isPending, error } = usePerfisDeAcesso();
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [excluindo, setExcluindo] = useState<PerfilAcessoDto | null>(null);

  const padrao = useMutation({
    mutationFn: (id: number) => api<PerfilAcessoDto[]>(`/perfis/${id}/padrao`, { metodo: 'POST' }),
    onSuccess: (lista) => {
      qc.setQueryData(['perfis'], lista);
      toast.success('Perfil padrão alterado.');
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Não foi possível alterar.'),
  });

  const excluir = useMutation({
    mutationFn: (id: number) => api(`/perfis/${id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perfis'] });
      setExcluindo(null);
      toast.success('Perfil excluído.');
    },
    onError: (e) => {
      setExcluindo(null);
      toast.error(e instanceof ApiError ? e.message : 'Não foi possível excluir.');
    },
  });

  if (isPending) return <Carregando />;
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error.message}
      </p>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Cada usuário tem um perfil. O administrador pode tudo; os demais fazem só o que o perfil deles marca. Ver e consultar é sempre livre.
        </p>
        <Button onClick={() => setAlvo({ tipo: 'novo' })}>
          <Plus />
          Novo perfil
        </Button>
      </div>

      <ul className="flex flex-col gap-2">
        {data.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <ShieldCheck className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {p.nome}
                  {p.padrao && <Badge variant="outline">Padrão dos novos usuários</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {resumo(p)} · {p.usuarios === 0 ? 'nenhum usuário' : p.usuarios === 1 ? '1 usuário' : `${p.usuarios} usuários`}
                  {p.descricao ? ` · ${p.descricao}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {!p.padrao && (
                <Button variant="ghost" size="sm" disabled={padrao.isPending} onClick={() => padrao.mutate(p.id)} title="Este perfil já vem escolhido ao criar um usuário">
                  <Star />
                  Tornar padrão
                </Button>
              )}
              <Button variant="ghost" size="icon-sm" aria-label={`Editar o perfil ${p.nome}`} title="Editar" onClick={() => setAlvo({ tipo: 'editar', perfil: p })}>
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Excluir o perfil ${p.nome}`}
                title={p.padrao ? 'Escolha outro perfil como padrão antes de excluir' : p.usuarios > 0 ? 'Há usuários com este perfil' : 'Excluir'}
                disabled={p.padrao || p.usuarios > 0}
                onClick={() => setExcluindo(p)}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={alvo !== null} onOpenChange={(o) => !o && setAlvo(null)}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
          {alvo && <FormularioPerfil key={alvo.tipo === 'editar' ? alvo.perfil.id : 'novo'} perfil={alvo.tipo === 'editar' ? alvo.perfil : null} aoFechar={() => setAlvo(null)} />}
        </DialogContent>
      </Dialog>

      <Confirmar
        aberto={excluindo !== null}
        titulo={`Excluir o perfil ${excluindo?.nome ?? ''}?`}
        descricao="O perfil é apagado. Nenhum usuário usa este perfil."
        rotuloConfirmar="Excluir perfil"
        enviando={excluir.isPending}
        aoConfirmar={() => excluindo && excluir.mutate(excluindo.id)}
        aoFechar={() => setExcluindo(null)}
      />
    </div>
  );
}

function FormularioPerfil({ perfil, aoFechar }: { perfil: PerfilAcessoDto | null; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [nome, setNome] = useState(perfil?.nome ?? '');
  const [descricao, setDescricao] = useState(perfil?.descricao ?? '');
  const [marcadas, setMarcadas] = useState<ReadonlySet<Permissao>>(new Set(perfil?.permissoes ?? []));
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const salvar = useMutation({
    mutationFn: (corpo: unknown) => (perfil ? api<PerfilAcessoDto>(`/perfis/${perfil.id}`, { metodo: 'PUT', corpo }) : api<PerfilAcessoDto>('/perfis', { corpo })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['perfis'] });
      void qc.invalidateQueries({ queryKey: ['usuarios'] });
      toast.success(perfil ? 'Perfil atualizado.' : 'Perfil criado.');
      aoFechar();
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : '');
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  const alternar = (chave: Permissao, ligada: boolean) =>
    setMarcadas((atual) => {
      const novo = new Set(atual);
      if (ligada) novo.add(chave);
      else novo.delete(chave);
      return novo;
    });

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = salvarPerfilAcessoSchema.safeParse({ nome, descricao, permissoes: [...marcadas] });
    if (!r.success) {
      setCampos(Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setCampos({});
    setErro('');
    salvar.mutate(r.data);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{perfil ? 'Editar perfil de acesso' : 'Novo perfil de acesso'}</DialogTitle>
        <DialogDescription>Marque o que quem tem este perfil pode fazer. Vale na hora, sem a pessoa precisar entrar de novo.</DialogDescription>
      </DialogHeader>
      <form onSubmit={enviar} noValidate>
        <FieldGroup>
          <Campo id="perfil-nome" rotulo="Nome do perfil" erro={campos.nome}>
            <Input id="perfil-nome" autoFocus placeholder="Ex.: Balcão, Estoque" value={nome} onChange={(e) => setNome(e.target.value)} aria-invalid={!!campos.nome} />
          </Campo>
          <Campo id="perfil-descricao" rotulo="Descrição (opcional)" erro={campos.descricao}>
            <Textarea id="perfil-descricao" rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} aria-invalid={!!campos.descricao} />
          </Campo>

          <div className="flex flex-col gap-4">
            {GRUPOS_DE_PERMISSAO.map((grupo) => {
              const itens = PERMISSOES.filter((p) => p.grupo === grupo);
              const administracao = itens.some((p) => 'administrativa' in p && p.administrativa);
              return (
                <fieldset key={grupo} className="m-0 min-w-0 rounded-lg border p-3">
                  <legend className="px-1 text-sm font-semibold">{grupo}</legend>
                  {administracao && (
                    <p className="mb-2 text-xs text-muted-foreground">Áreas do administrador. Só libere para quem você confia: elas mostram dados de clientes e mudam o funcionamento do sistema.</p>
                  )}
                  <ul className="flex flex-col gap-2.5">
                    {itens.map((p) => (
                      <li key={p.chave}>
                        <label className={cn('flex cursor-pointer items-start gap-3')}>
                          <Checkbox className="mt-0.5" checked={marcadas.has(p.chave)} onChange={(e) => alternar(p.chave, e.target.checked)} />
                          <span>
                            <span className="block text-sm font-medium">{p.rotulo}</span>
                            <span className="block text-xs text-muted-foreground">{p.descricao}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              );
            })}
          </div>
          {erro && <FieldError role="alert">{erro}</FieldError>}
        </FieldGroup>
        <DialogFooter className="mt-4">
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvar.isPending}>
            {salvar.isPending && <Loader2 className="animate-spin" />}
            {perfil ? 'Salvar' : 'Criar perfil'}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
