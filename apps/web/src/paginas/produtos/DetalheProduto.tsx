import { PERIODOS, ROTULO_PERIODO, formatarReais, type ProdutoDto } from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { FotoProduto } from '@/componentes/produtos/FotoProduto';
import { api, ApiError } from '@/lib/api';
import { MovimentosEstoque } from './MovimentosEstoque';
import { UnidadesProduto } from './UnidadesProduto';

export function DetalheProduto() {
  const { id } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [excluindo, setExcluindo] = useState(false);

  const { data: p, isPending, error } = useQuery({
    queryKey: ['produto', id],
    queryFn: () => api<ProdutoDto>(`/produtos/${id}`),
  });

  const excluir = useMutation({
    mutationFn: () => api(`/produtos/${id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['produtos'] });
      void qc.invalidateQueries({ queryKey: ['categorias'] });
      toast.success('Produto excluído.');
      void navegar('/produtos', { replace: true });
    },
    onError: (e) => {
      setExcluindo(false);
      toast.error(e instanceof ApiError ? e.message : 'Não foi possível excluir. Tente novamente.');
    },
  });

  if (isPending) return <Carregando />;
  if (error || !p) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          {error?.message ?? 'Produto não encontrado.'}
        </p>
        <Link to="/produtos" className="mt-3 inline-block text-sm underline">
          Voltar para os produtos
        </Link>
      </div>
    );
  }

  const numeros = [
    { rotulo: p.controle === 'unidade' ? 'Unidades' : 'Total', valor: p.estoque.total },
    { rotulo: 'Disponíveis', valor: p.estoque.ativas },
    { rotulo: 'Em manutenção', valor: p.estoque.manutencao },
    { rotulo: 'Baixa', valor: p.estoque.baixa },
  ];
  const temPreco = PERIODOS.some((x) => p.precos[x] !== null);

  return (
    <div className="max-w-4xl">
      <Link to="/produtos" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Produtos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <FotoProduto produto={p} className="size-16" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{p.nome}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="font-mono">{p.prefixo}</span>
              <span aria-hidden>·</span>
              <span>{p.categoriaNome ?? 'Sem categoria'}</span>
              <span aria-hidden>·</span>
              <span>{p.controle === 'unidade' ? 'Por unidade' : 'Por quantidade'}</span>
              {p.patrimoniado && <Badge variant="outline">Patrimoniado</Badge>}
              {!p.ativo && <Badge variant="secondary">Inativo</Badge>}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link to={`/produtos/${p.id}/editar`} />} nativeButton={false}>
            <Pencil />
            Editar
          </Button>
          <Button variant="outline" onClick={() => setExcluindo(true)}>
            <Trash2 />
            Excluir
          </Button>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {numeros.map((n) => (
          <div key={n.rotulo} className="rounded-lg border bg-card px-4 py-3">
            <dt className="text-xs text-muted-foreground">{n.rotulo}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{n.valor}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        Disponíveis é o que está no estoque; as reservas de orçamentos aprovados e os contratos entram nessa conta nas próximas etapas.
      </p>

      {(temPreco || p.descricao || p.observacoes) && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {temPreco && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Preços base</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-1.5 text-sm">
                  {PERIODOS.filter((x) => p.precos[x] !== null).map((x) => (
                    <div key={x} className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">{ROTULO_PERIODO[x]}</dt>
                      <dd className="font-medium tabular-nums">{formatarReais(p.precos[x]!)}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          )}
          {(p.descricao || p.observacoes) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Detalhes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {p.descricao && (
                  <div>
                    <p className="text-xs text-muted-foreground">Descrição</p>
                    <p className="whitespace-pre-line">{p.descricao}</p>
                  </div>
                )}
                {p.observacoes && (
                  <div>
                    <p className="text-xs text-muted-foreground">Observações internas</p>
                    <p className="whitespace-pre-line">{p.observacoes}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {p.controle === 'unidade' ? <UnidadesProduto produto={p} /> : <MovimentosEstoque produto={p} />}

      <Confirmar
        aberto={excluindo}
        titulo={`Excluir ${p.nome}?`}
        descricao="O produto, as unidades e os preços são apagados. Se ele já esteve em orçamento ou contrato, o sistema não deixa excluir: nesse caso, dê baixa ou desative o produto."
        rotuloConfirmar="Excluir produto"
        enviando={excluir.isPending}
        aoConfirmar={() => excluir.mutate()}
        aoFechar={() => setExcluindo(false)}
      />
    </div>
  );
}
