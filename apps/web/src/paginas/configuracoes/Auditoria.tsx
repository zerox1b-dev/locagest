import {
  ENTIDADES_AUDITORIA,
  ROTULO_ENTIDADE_AUDITORIA,
  type AuditoriaDto,
  type Pagina,
} from '@locagest/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Carregando } from '@/componentes/Carregando';
import { Paginacao } from '@/componentes/Paginacao';
import { Seletor, type OpcaoSeletor } from '@/componentes/Seletor';
import { api } from '@/lib/api';
import { formatarDataHora } from '@/lib/formatar';

const POR_PAGINA = 25;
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

  const consulta = new URLSearchParams({ pagina: String(pagina), porPagina: String(POR_PAGINA) });
  if (entidade !== TODAS) consulta.set('entidade', entidade);
  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['auditoria', consulta.toString()],
    queryFn: () => api<Pagina<AuditoriaDto>>(`/auditoria?${consulta}`),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">Registro de quem criou ou alterou orçamentos, contratos, usuários, modelos, dados da empresa e configurações. Não guarda senhas nem dados pessoais de clientes.</p>
        <div className="w-56">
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
          <p className="font-medium">Nenhum registro ainda</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Conforme o sistema for usado, cada criação e alteração aparece aqui.</p>
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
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
          <Paginacao pagina={data.pagina} porPagina={data.porPagina} total={data.total} aoMudar={(n) => atualizar({ pagina: n === 1 ? null : String(n) })} />
        </div>
      )}
    </div>
  );
}
