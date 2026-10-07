import type { ModeloContratoResumoDto, Pagina } from '@locagest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileSignature, Plus, Search, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { api } from '@/lib/api';
import { formatarData, plural } from '@/lib/formatar';
import { useAtraso } from '@/lib/hooks';

const POR_PAGINA = 20;

type Situacao = 'todos' | 'ativos' | 'inativos';
const OPCOES_SITUACAO: OpcaoSeletor<Situacao>[] = [
  { value: 'todos', label: 'Todos os modelos' },
  { value: 'ativos', label: 'Só os ativos' },
  { value: 'inativos', label: 'Só os inativos' },
];

export function ListaModelos() {
  const [params, setParams] = useSearchParams();
  const navegar = useNavigate();

  const situacao = (OPCOES_SITUACAO.some((o) => o.value === params.get('situacao')) ? params.get('situacao') : 'todos') as Situacao;
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);

  const [textoBusca, setTextoBusca] = useState('');
  const busca = useAtraso(textoBusca);

  function atualizar(mudancas: Record<string, string | null>, voltarParaPrimeira = true) {
    setParams(
      (atuais) => {
        const novos = new URLSearchParams(atuais);
        for (const [k, v] of Object.entries(mudancas)) {
          if (v === null || v === '') novos.delete(k);
          else novos.set(k, v);
        }
        if (voltarParaPrimeira) novos.delete('pagina');
        return novos;
      },
      { replace: true },
    );
  }

  useEffect(() => {
    setParams(
      (atuais) => {
        if (!atuais.has('pagina')) return atuais;
        const novos = new URLSearchParams(atuais);
        novos.delete('pagina');
        return novos;
      },
      { replace: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA), situacao });
  if (busca) consulta.set('busca', busca);

  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['modelos-contrato', consulta.toString()],
    queryFn: () => api<Pagina<ModeloContratoResumoDto>>(`/modelos-contrato?${consulta}`),
    placeholderData: keepPreviousData,
  });

  const filtrando = busca !== '' || situacao !== 'todos';

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Modelos de contrato</h1>
          <p className="mt-1 text-sm text-muted-foreground">O modelo é escolhido na hora de gerar o contrato. Editar um modelo não altera contratos já gerados.</p>
        </div>
        <Button render={<Link to="/modelos-contrato/novo" />} nativeButton={false}>
          <Plus />
          Novo modelo
        </Button>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_14rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar modelos"
            placeholder="Buscar pelo nome do modelo"
            className="pl-8"
            value={textoBusca}
            onChange={(e) => setTextoBusca(e.target.value)}
          />
        </div>
        <Seletor valor={situacao} opcoes={OPCOES_SITUACAO} aoMudar={(v) => atualizar({ situacao: v === 'todos' ? null : v })} />
      </div>

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : data.total === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-14 text-center">
          <FileSignature className="mb-3 size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">{filtrando ? 'Nenhum modelo encontrado' : 'Nenhum modelo ainda'}</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {filtrando ? 'Tente outra busca ou limpe o filtro.' : 'Crie um modelo do zero ou duplique um existente.'}
          </p>
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Modelo</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead className="hidden sm:table-cell">Versão</TableHead>
                  <TableHead className="hidden md:table-cell">Atualizado em</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((m) => (
                  <TableRow
                    key={m.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      if (!(e.target as HTMLElement).closest('a')) void navegar(`/modelos-contrato/${m.id}`);
                    }}
                  >
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/modelos-contrato/${m.id}`} className="font-medium hover:underline focus-visible:underline focus-visible:outline-none">
                          {m.nome}
                        </Link>
                        {m.padrao && <Badge variant="outline">Padrão</Badge>}
                        {m.avisos > 0 && (
                          <Badge variant="outline" className="border-warning/40 bg-warning-soft text-warning">
                            <TriangleAlert aria-hidden />
                            {plural(m.avisos, 'aviso', 'avisos')}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {m.ativo ? (
                        <Badge variant="outline" className="border-success/30 bg-success-soft text-success">
                          Ativo
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-border bg-muted text-muted-foreground">
                          Inativo
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">{m.versao}</TableCell>
                    <TableCell className="hidden text-muted-foreground tabular-nums md:table-cell">{formatarData(m.atualizadoEm)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Paginacao
            pagina={data.pagina}
            porPagina={data.porPagina}
            total={data.total}
            aoMudar={(n) => atualizar({ pagina: n === 1 ? null : String(n) }, false)}
          />
        </div>
      )}
    </div>
  );
}
