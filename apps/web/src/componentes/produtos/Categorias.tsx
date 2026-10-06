import { categoriaSchema, type CategoriaDto } from '@locagest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Carregando } from '@/componentes/Carregando';
import { api, ApiError } from '@/lib/api';
import { CHAVE_CATEGORIAS, useCategorias } from '@/lib/categorias';

const mensagem = (e: unknown) => (e instanceof ApiError ? e.message : 'Não foi possível salvar. Tente novamente.');

/** Cria uma categoria e devolve o resultado (usado no formulário de produto e no gerenciador). */
export function useCriarCategoria(aoCriar?: (c: CategoriaDto) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (nome: string) => api<CategoriaDto>('/categorias', { corpo: { nome } }),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: CHAVE_CATEGORIAS });
      aoCriar?.(c);
    },
  });
}

export function GerenciarCategorias({ aberto, aoFechar }: { aberto: boolean; aoFechar(): void }) {
  const qc = useQueryClient();
  const { data, isPending } = useCategorias();
  const [novoNome, setNovoNome] = useState('');
  const [erroNovo, setErroNovo] = useState('');
  const [editando, setEditando] = useState<{ id: number; nome: string } | null>(null);
  const [erroEdicao, setErroEdicao] = useState('');

  const criar = useCriarCategoria(() => {
    setNovoNome('');
    toast.success('Categoria criada.');
  });

  const renomear = useMutation({
    mutationFn: (c: { id: number; nome: string }) => api<CategoriaDto>(`/categorias/${c.id}`, { metodo: 'PUT', corpo: { nome: c.nome } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CHAVE_CATEGORIAS });
      void qc.invalidateQueries({ queryKey: ['produtos'] });
      setEditando(null);
    },
    onError: (e) => setErroEdicao(mensagem(e)),
  });

  const excluir = useMutation({
    mutationFn: (id: number) => api(`/categorias/${id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CHAVE_CATEGORIAS });
      toast.success('Categoria excluída.');
    },
    onError: (e) => toast.error(mensagem(e)),
  });

  function enviarNova(e: FormEvent) {
    e.preventDefault();
    const r = categoriaSchema.safeParse({ nome: novoNome });
    if (!r.success) return setErroNovo(r.error.issues[0]!.message);
    setErroNovo('');
    criar.mutate(r.data.nome, { onError: (err) => setErroNovo(mensagem(err)) });
  }

  function salvarEdicao() {
    if (!editando) return;
    const r = categoriaSchema.safeParse({ nome: editando.nome });
    if (!r.success) return setErroEdicao(r.error.issues[0]!.message);
    setErroEdicao('');
    renomear.mutate({ id: editando.id, nome: r.data.nome });
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Categorias</DialogTitle>
          <DialogDescription>Agrupam os produtos nas listas e filtros. Só dá para excluir categorias vazias.</DialogDescription>
        </DialogHeader>

        <form onSubmit={enviarNova} noValidate className="flex items-start gap-2">
          <div className="flex-1">
            <Input
              aria-label="Nome da nova categoria"
              placeholder="Nova categoria"
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              aria-invalid={!!erroNovo}
            />
            {erroNovo && <p className="mt-1 text-sm text-destructive">{erroNovo}</p>}
          </div>
          <Button type="submit" disabled={criar.isPending}>
            {criar.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
            Adicionar
          </Button>
        </form>

        {isPending ? (
          <Carregando />
        ) : (
          <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
            {data?.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">Nenhuma categoria ainda.</li>}
            {data?.map((c) => (
              <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                {editando?.id === c.id ? (
                  <>
                    <div className="flex-1">
                      <Input
                        autoFocus
                        aria-label={`Novo nome da categoria ${c.nome}`}
                        value={editando.nome}
                        onChange={(e) => setEditando({ id: c.id, nome: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') salvarEdicao();
                          if (e.key === 'Escape') setEditando(null);
                        }}
                        aria-invalid={!!erroEdicao}
                      />
                      {erroEdicao && <p className="mt-1 text-sm text-destructive">{erroEdicao}</p>}
                    </div>
                    <Button variant="ghost" size="icon-sm" aria-label="Salvar" title="Salvar" onClick={salvarEdicao}>
                      <Check />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Cancelar" title="Cancelar" onClick={() => setEditando(null)}>
                      <X />
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 text-sm">{c.nome}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {c.produtos} produto{c.produtos === 1 ? '' : 's'}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Renomear ${c.nome}`}
                      title="Renomear"
                      onClick={() => {
                        setErroEdicao('');
                        setEditando({ id: c.id, nome: c.nome });
                      }}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Excluir ${c.nome}`}
                      title={c.produtos > 0 ? 'Há produtos nesta categoria' : 'Excluir'}
                      disabled={c.produtos > 0 || excluir.isPending}
                      onClick={() => excluir.mutate(c.id)}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
