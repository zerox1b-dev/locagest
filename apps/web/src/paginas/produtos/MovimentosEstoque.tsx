import {
  criarAjusteSchema,
  ROTULO_AJUSTE,
  type AjusteDto,
  type Pagina,
  type ProdutoDto,
  type TipoAjuste,
} from '@locagest/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { api, ApiError } from '@/lib/api';
import { formatarDataHora } from '@/lib/formatar';
import { enterNaoEnviaFormulario } from '@/lib/formulario';

const POR_PAGINA = 10;

const OPCOES: OpcaoSeletor<TipoAjuste>[] = [
  { value: 'manutencao', label: 'Enviar para manutenção' },
  { value: 'ativo', label: 'Voltou da manutenção' },
  { value: 'baixa', label: 'Dar baixa' },
];

/** Produtos por quantidade: manutenção e baixa são lançamentos, com histórico. */
export function MovimentosEstoque({ produto }: { produto: ProdutoDto }) {
  const [pagina, setPagina] = useState(1);
  const [lancando, setLancando] = useState(false);

  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['ajustes', produto.id, pagina],
    queryFn: () => api<Pagina<AjusteDto>>(`/produtos/${produto.id}/ajustes?pagina=${pagina}&porPagina=${POR_PAGINA}`),
    placeholderData: keepPreviousData,
  });

  return (
    <section aria-labelledby="titulo-movimentos">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-movimentos" className="text-lg font-semibold tracking-tight">
          Manutenção e baixa
        </h2>
        <Button onClick={() => setLancando(true)}>
          <Plus />
          Registrar movimentação
        </Button>
      </div>

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : data.total === 0 ? (
        <div className="rounded-lg border border-dashed bg-card px-6 py-10 text-center">
          <p className="font-medium">Nenhuma movimentação ainda</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Ao receber equipamentos de volta, lance aqui o que foi para manutenção ou recebeu baixa.
          </p>
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Movimentação</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead className="hidden 2xl:table-cell">Por</TableHead>
                  <TableHead className="hidden 2xl:table-cell">Observações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatarDataHora(a.criadoEm)}</TableCell>
                    <TableCell>
                      {ROTULO_AJUSTE[a.tipo]}
                      <span className="block text-xs text-muted-foreground 2xl:hidden">
                        {[a.criadoPor, a.observacoes].filter(Boolean).join(" · ")}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{a.quantidade}</TableCell>
                    <TableCell className="hidden text-muted-foreground 2xl:table-cell">{a.criadoPor}</TableCell>
                    <TableCell className="hidden max-w-xs truncate text-muted-foreground 2xl:table-cell">{a.observacoes ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Paginacao pagina={data.pagina} porPagina={data.porPagina} total={data.total} aoMudar={setPagina} />
        </div>
      )}

      <Lancamento produto={produto} aberto={lancando} aoFechar={() => setLancando(false)} />
    </section>
  );
}

function Lancamento({ produto, aberto, aoFechar }: { produto: ProdutoDto; aberto: boolean; aoFechar(): void }) {
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<TipoAjuste>('manutencao');
  const [quantidade, setQuantidade] = useState('1');
  const [observacoes, setObservacoes] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const limite = tipo === 'ativo' ? produto.estoque.manutencao : produto.estoque.ativas;
  const dica =
    tipo === 'ativo'
      ? `${produto.estoque.manutencao} em manutenção agora.`
      : `${produto.estoque.ativas} disponível${produto.estoque.ativas === 1 ? '' : 'is'} no estoque agora.`;

  const lancar = useMutation({
    mutationFn: (corpo: unknown) => api<ProdutoDto>(`/produtos/${produto.id}/ajustes`, { corpo }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ajustes', produto.id] });
      void qc.invalidateQueries({ queryKey: ['produto', String(produto.id)] });
      void qc.invalidateQueries({ queryKey: ['produtos'] });
      toast.success('Movimentação registrada.');
      reiniciar();
      aoFechar();
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(e.message);
      } else setErro('Não foi possível registrar. Tente novamente.');
    },
  });

  function reiniciar() {
    setTipo('manutencao');
    setQuantidade('1');
    setObservacoes('');
    setCampos({});
    setErro('');
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = criarAjusteSchema.safeParse({ tipo, quantidade: Number(quantidade), observacoes });
    if (!r.success) {
      const problemas: Record<string, string> = {};
      for (const i of r.error.issues) problemas[String(i.path[0])] ??= i.message;
      return setCampos(problemas);
    }
    setCampos({});
    setErro('');
    lancar.mutate(r.data);
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        if (!o) {
          reiniciar();
          aoFechar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar movimentação</DialogTitle>
          <DialogDescription>{produto.nome}. Baixa não apaga nada: fica no histórico.</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} onKeyDown={enterNaoEnviaFormulario} noValidate>
          <FieldGroup>
            <Campo id="mov-tipo" rotulo="O que aconteceu">
              <Seletor id="mov-tipo" valor={tipo} opcoes={OPCOES} aoMudar={(v) => setTipo(v)} />
            </Campo>
            <Campo id="mov-qtd" rotulo="Quantidade" erro={campos.quantidade} dica={limite === 0 ? `${dica} Nada a lançar.` : dica}>
              <Input
                id="mov-qtd"
                type="number"
                min={1}
                inputMode="numeric"
                className="max-w-32 tabular-nums"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                aria-invalid={!!campos.quantidade}
              />
            </Campo>
            <Campo id="mov-obs" rotulo="Observações (opcional)" erro={campos.observacoes}>
              <Input id="mov-obs" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
            </Campo>
            {erro && !campos.quantidade && <FieldError role="alert">{erro}</FieldError>}
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => { reiniciar(); aoFechar(); }}>
              Cancelar
            </Button>
            <Button type="submit" disabled={lancar.isPending}>
              {lancar.isPending && <Loader2 className="animate-spin" />}
              Registrar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
