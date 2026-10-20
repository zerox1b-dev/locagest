import { PERIODOS, ROTULO_PERIODO, formatarReais, type ProdutoDto } from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { FotoProduto } from '@/componentes/produtos/FotoProduto';
import { api, ApiError } from '@/lib/api';
import { formatarData } from '@/lib/formatar';
import { MovimentosEstoque } from './MovimentosEstoque';
import { usePode } from '@/lib/permissoes';
import { UnidadesProduto } from './UnidadesProduto';

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm first:pt-0 last:pb-0">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

export function DetalheProduto() {
  const { id } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [excluindo, setExcluindo] = useState(false);

  const { data: p, isPending, error } = useQuery({
    queryKey: ['produto', id],
    queryFn: () => api<ProdutoDto>(`/produtos/${id}`),
  });

  const podeEditar = usePode('produtos.editar');
  const podeExcluir = usePode('produtos.excluir');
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
    { rotulo: p.controle === 'unidade' ? 'Unidades' : 'Total', valor: p.estoque.total, cor: '' },
    { rotulo: 'Disponíveis', valor: p.estoque.ativas, cor: 'text-success' },
    { rotulo: 'Em manutenção', valor: p.estoque.manutencao, cor: p.estoque.manutencao > 0 ? 'text-warning' : '' },
    { rotulo: 'Baixa', valor: p.estoque.baixa, cor: '' },
  ];
  const precosDefinidos = PERIODOS.filter((x) => p.precos[x] !== null);

  return (
    <div>
      <Link to="/produtos" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Produtos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <FotoProduto produto={p} className="size-16" />
          <div>
            <h1 className="text-[1.75rem] leading-tight font-semibold">{p.nome}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="font-mono">{p.prefixo}</span>
              <span aria-hidden>·</span>
              <span>{p.categoriaNome ?? 'Sem categoria'}</span>
              {p.marca && (
                <>
                  <span aria-hidden>·</span>
                  <span>{p.marca}</span>
                </>
              )}
              {p.patrimoniado && <Badge variant="outline">Patrimoniado</Badge>}
              {!p.ativo && <Badge variant="secondary">Inativo</Badge>}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {podeExcluir && (
            <Button variant="danger" onClick={() => setExcluindo(true)}>
              <Trash2 />
              Excluir
            </Button>
          )}
          {podeEditar && (
            <Button render={<Link to={`/produtos/${p.id}/editar`} />} nativeButton={false}>
              <Pencil />
              Editar produto
            </Button>
          )}
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {numeros.map((n) => (
          <div key={n.rotulo} className="rounded-lg border bg-card px-4 py-3">
            <dt className="text-xs text-muted-foreground">{n.rotulo}</dt>
            <dd className={`mt-1 text-2xl font-semibold tabular-nums ${n.cor}`}>{n.valor}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">{p.controle === 'unidade' ? <UnidadesProduto produto={p} /> : <MovimentosEstoque produto={p} />}</div>

        <aside className="space-y-4" aria-label="Informações do produto">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Informações</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <Linha rotulo="Prefixo">
                  <span className="font-mono">{p.prefixo}</span>
                </Linha>
                <Linha rotulo="Categoria">{p.categoriaNome ?? '—'}</Linha>
                <Linha rotulo="Controle">{p.controle === 'unidade' ? 'Por unidade' : 'Por quantidade'}</Linha>
                {p.controle === 'unidade' && <Linha rotulo="Patrimônio">{p.patrimoniado ? 'Obrigatório' : 'Opcional'}</Linha>}
                <Linha rotulo="Situação">{p.ativo ? 'Ativo' : 'Inativo'}</Linha>
                <Linha rotulo="Cadastrado em">{formatarData(p.criadoEm)}</Linha>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Preços base</CardTitle>
            </CardHeader>
            <CardContent>
              {precosDefinidos.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum preço definido.</p>
              ) : (
                <dl className="divide-y">
                  {precosDefinidos.map((x) => (
                    <Linha key={x} rotulo={ROTULO_PERIODO[x]}>
                      <span className="tabular-nums">{formatarReais(p.precos[x]!)}</span>
                    </Linha>
                  ))}
                </dl>
              )}
            </CardContent>
          </Card>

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
        </aside>
      </div>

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
