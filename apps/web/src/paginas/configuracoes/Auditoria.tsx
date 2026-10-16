import {
  ENTIDADES_AUDITORIA,
  ROTULO_ENTIDADE_AUDITORIA,
  type AuditoriaDto,
  type Pagina,
} from '@locagest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { History, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { api } from '@/lib/api';
import { formatarDataHora } from '@/lib/formatar';
import { useAtraso } from '@/lib/hooks';

const OPCOES_POR_PAGINA = [10, 50, 100];
const POR_PAGINA_PADRAO = 10;
const TODAS = 'todas';
const OPCOES: OpcaoSeletor<string>[] = [{ value: TODAS, label: 'Tudo' }, ...ENTIDADES_AUDITORIA.map((e) => ({ value: e, label: ROTULO_ENTIDADE_AUDITORIA[e] }))];

/** Para onde levar a pessoa ao clicar no registro (só onde há uma tela do documento). */
function destino(e: AuditoriaDto): string | null {
  if (e.entidadeId === null) return null;
  if (e.entidade === 'orcamento' && e.acao !== 'excluiu') return `/orcamentos/${e.entidadeId}`;
  if (e.entidade === 'contrato' && e.acao !== 'excluiu') return `/contratos/${e.entidadeId}`;
  return null;
}

/** Quem criou ou alterou o quê, e quando: orçamentos, contratos, usuários, modelos, empresa e configurações. */
export function Auditoria() {
  const [params, setParams] = useSearchParams();
  const entidade = params.get('tipo') ?? TODAS;
  const pagina = Math.max(1, Number(params.get('pagina')) || 1);
  const pedido = Number(params.get('porPagina'));
  const porPagina = OPCOES_POR_PAGINA.includes(pedido) ? pedido : POR_PAGINA_PADRAO;
  const [textoBusca, setTextoBusca] = useState('');
  const busca = useAtraso(textoBusca);

  function atualizar(mudancas: Record<string, string | null>) {
    setParams(
      (atuais) => {
        const novos = new URLSearchParams(atuais);
        for (const [k, v] of Object.entries(mudancas)) {
          if (v === null || v === '') novos.delete(k);
          else novos.set(k, v);
        }
        return novos;
      },
      { replace: true },
    );
  }

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(porPagina) });
  if (entidade !== TODAS) consulta.set('entidade', entidade);
  if (busca) consulta.set('busca', busca);
  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['auditoria', consulta.toString()],
    queryFn: () => api<Pagina<AuditoriaDto>>(`/auditoria?${consulta}`),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_14rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar na auditoria"
            placeholder="Buscar por texto ou por quem fez"
            className="pl-8"
            value={textoBusca}
            onChange={(e) => {
              setTextoBusca(e.target.value);
              atualizar({ pagina: null });
            }}
          />
        </div>
        <div>
          <Seletor valor={entidade} opcoes={OPCOES} aoMudar={(v) => atualizar({ tipo: v === TODAS ? null : v, pagina: null })} />
        </div>
      </div>

      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : data.total === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-14 text-center">
          <History className="mb-3 size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">{busca || entidade !== TODAS ? 'Nenhum registro encontrado' : 'Nenhum registro ainda'}</p>
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <Paginacao
            posicao="topo" pagina={data.pagina} porPagina={data.porPagina} total={data.total} aoMudar={(n) => atualizar({ pagina: n === 1 ? null : String(n) })}
            opcoesPorPagina={OPCOES_POR_PAGINA}
            aoMudarPorPagina={(n) => atualizar({ porPagina: n === POR_PAGINA_PADRAO ? null : String(n), pagina: null })}
          />
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Quem</TableHead>
                  <TableHead>O que aconteceu</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.itens.map((e) => {
                  const para = destino(e);
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{formatarDataHora(e.em)}</TableCell>
                      <TableCell className="whitespace-nowrap">{e.usuario || <span className="text-muted-foreground">—</span>}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{ROTULO_ENTIDADE_AUDITORIA[e.entidade]}</Badge>
                          {para ? (
                            <Link to={para} className="hover:underline">
                              {e.resumo}
                            </Link>
                          ) : (
                            <span>{e.resumo}</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
