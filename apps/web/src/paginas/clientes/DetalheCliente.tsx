import {
  formatarDocumento,
  formatarTelefone,
  ROTULO_DOCUMENTO,
  type ClienteDto,
  type HistoricoItemDto,
  type Pagina,
} from '@locagest/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FilePlus2, FileSignature, FileText, FolderOpen, Paperclip, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { Paginacao } from '@/componentes/Paginacao';
import { TipoClienteTexto } from '@/componentes/clientes/BadgeTipoCliente';
import { api, ApiError } from '@/lib/api';
import { enderecoEmLinha, formatarData, formatarDataHora } from '@/lib/formatar';

const SOCIOS_VISIVEIS = 5;

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm first:pt-0 last:pb-0">
      <dt className="shrink-0 text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children}</dd>
    </div>
  );
}

export function DetalheCliente() {
  const { id } = useParams();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [excluindo, setExcluindo] = useState(false);
  const [todosSocios, setTodosSocios] = useState(false);

  const { data: c, isPending, error } = useQuery({
    queryKey: ['cliente', id],
    queryFn: () => api<ClienteDto>(`/clientes/${id}`),
  });

  const excluir = useMutation({
    mutationFn: () => api(`/clientes/${id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clientes'] });
      toast.success('Cliente excluído.');
      void navegar('/clientes', { replace: true });
    },
    onError: (e) => {
      setExcluindo(false);
      toast.error(e instanceof ApiError ? e.message : 'Não foi possível excluir. Tente novamente.');
    },
  });

  if (isPending) return <Carregando />;
  if (error || !c) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          {error?.message ?? 'Cliente não encontrado.'}
        </p>
        <Link to="/clientes" className="mt-3 inline-block text-sm underline">
          Voltar para os clientes
        </Link>
      </div>
    );
  }

  const endereco = enderecoEmLinha(c.endereco);
  const socios = c.consulta?.socios ?? [];
  const sociosMostrados = todosSocios ? socios : socios.slice(0, SOCIOS_VISIVEIS);

  return (
    <div>
      <Link to="/clientes" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Clientes
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{c.nome}</h1>
          {c.nomeFantasia && <p className="mt-0.5 text-sm text-muted-foreground">{c.nomeFantasia}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>
              {ROTULO_DOCUMENTO[c.tipo]} <span className="font-mono tabular-nums text-foreground">{formatarDocumento(c.documento)}</span>
            </span>
            <TipoClienteTexto tipo={c.tipo} />
            {!c.ativo && <Badge variant="secondary">Inativo</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link to={`/orcamentos/novo?clienteId=${c.id}`} />} nativeButton={false} disabled={!c.ativo} title={c.ativo ? undefined : 'Cliente inativo'}>
            <FilePlus2 />
            Novo orçamento
          </Button>
          <Button variant="outline" render={<Link to={`/contratos/novo?clienteId=${c.id}`} />} nativeButton={false} disabled={!c.ativo} title={c.ativo ? undefined : 'Cliente inativo'}>
            <FileSignature />
            Novo contrato
          </Button>
          <Button variant="danger" onClick={() => setExcluindo(true)}>
            <Trash2 />
            Excluir
          </Button>
          <Button render={<Link to={`/clientes/${c.id}/editar`} />} nativeButton={false}>
            <Pencil />
            Editar cliente
          </Button>
        </div>
      </div>

      <div className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <HistoricoDoCliente clienteId={c.id} />

        <aside className="space-y-4" aria-label="Dados do cliente">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contato</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <Linha rotulo="Telefone">{c.telefone ? <span className="tabular-nums">{formatarTelefone(c.telefone)}</span> : '—'}</Linha>
                <Linha rotulo="E-mail">{c.email ?? '—'}</Linha>
                {c.rg && <Linha rotulo="RG">{c.rg}</Linha>}
              </dl>
              <div className="mt-2 border-t pt-3 text-sm">
                <p className="text-muted-foreground">Endereço</p>
                <p className="mt-0.5 font-medium">{endereco || '—'}</p>
              </div>
            </CardContent>
          </Card>

          {c.contatos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Contatos adicionais</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {c.contatos.map((x) => (
                    <li key={x.id} className="py-2.5 text-sm first:pt-0 last:pb-0">
                      <p className="font-medium">
                        {x.nome}
                        {x.cargo && <span className="font-normal text-muted-foreground"> · {x.cargo}</span>}
                      </p>
                      {(x.telefone || x.email) && (
                        <p className="text-muted-foreground">
                          {[x.telefone ? formatarTelefone(x.telefone) : null, x.email].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {c.consulta && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Receita Federal</CardTitle>
                <p className="text-xs text-muted-foreground">Consultado em {formatarData(c.consulta.consultadoEm)}</p>
              </CardHeader>
              <CardContent>
                <dl className="divide-y">
                  {c.consulta.situacaoCadastral && <Linha rotulo="Situação">{c.consulta.situacaoCadastral}</Linha>}
                  {c.consulta.cnae && <Linha rotulo="Atividade (CNAE)">{c.consulta.cnae}</Linha>}
                  {c.consulta.naturezaJuridica && <Linha rotulo="Natureza jurídica">{c.consulta.naturezaJuridica}</Linha>}
                  {c.consulta.porte && <Linha rotulo="Porte">{c.consulta.porte}</Linha>}
                  {c.consulta.abertura && <Linha rotulo="Abertura">{formatarData(c.consulta.abertura)}</Linha>}
                </dl>
                {socios.length > 0 && (
                  <div className="mt-4 border-t pt-3">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Quadro societário</p>
                    <ul className="space-y-1.5 text-sm">
                      {sociosMostrados.map((s, i) => (
                        <li key={`${s.nome}-${i}`}>
                          {s.nome}
                          {s.qualificacao && <span className="text-muted-foreground"> · {s.qualificacao}</span>}
                        </li>
                      ))}
                    </ul>
                    {socios.length > SOCIOS_VISIVEIS && (
                      <Button variant="link" size="sm" className="mt-1 px-0" onClick={() => setTodosSocios((v) => !v)}>
                        {todosSocios ? 'Mostrar menos' : `Mostrar os outros ${socios.length - SOCIOS_VISIVEIS}`}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {c.observacoes && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Observações</CardTitle>
              </CardHeader>
              <CardContent className="text-sm whitespace-pre-line">{c.observacoes}</CardContent>
            </Card>
          )}
        </aside>
      </div>

      <Confirmar
        aberto={excluindo}
        titulo={`Excluir ${c.nome}?`}
        descricao="O cadastro e os contatos são apagados. Se o cliente já tem orçamento ou contrato, o sistema não deixa excluir: nesse caso, desative o cadastro."
        rotuloConfirmar="Excluir cliente"
        enviando={excluir.isPending}
        aoConfirmar={() => excluir.mutate()}
        aoFechar={() => setExcluindo(false)}
      />
    </div>
  );
}

const ICONE_HISTORICO: Record<HistoricoItemDto['tipo'], LucideIcon> = {
  orcamento: FileText,
  contrato: FileSignature,
  anexo: Paperclip,
};

/** Pasta do cliente: linha do tempo com orçamentos, contratos e anexos. */
function HistoricoDoCliente({ clienteId }: { clienteId: number }) {
  const [pagina, setPagina] = useState(1);
  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ['historico-cliente', clienteId, pagina],
    queryFn: () => api<Pagina<HistoricoItemDto>>(`/clientes/${clienteId}/historico?pagina=${pagina}&porPagina=20`),
    placeholderData: keepPreviousData,
  });

  return (
    <section aria-labelledby="titulo-historico" className="min-w-0">
      <h2 id="titulo-historico" className="mb-3 text-lg font-semibold tracking-tight">
        Pasta do cliente
      </h2>
      {isPending ? (
        <Carregando />
      ) : error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : data.total === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-12 text-center">
          <FolderOpen className="mb-3 size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">A pasta está vazia</p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Orçamentos, contratos e PDFs assinados deste cliente aparecem aqui, em ordem de data, com acesso ao arquivo de cada um. Use "Novo orçamento" para começar.
          </p>
        </div>
      ) : (
        <div className={isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <ol className="rounded-lg border bg-card">
            {data.itens.map((item, i) => {
              const Icone = ICONE_HISTORICO[item.tipo];
              return (
                <li key={`${item.em}-${i}`} className="flex items-start gap-3 border-b px-4 py-3 last:border-b-0">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Icone className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{item.titulo}</p>
                    {item.descricao && <p className="text-sm text-muted-foreground">{item.descricao}</p>}
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{formatarDataHora(item.em)}</p>
                  </div>
                  {item.arquivoUrl && (
                    <Button variant="outline" size="sm" render={<a href={item.arquivoUrl} target="_blank" rel="noreferrer" />} nativeButton={false}>
                      Abrir PDF
                    </Button>
                  )}
                </li>
              );
            })}
          </ol>
          <Paginacao pagina={data.pagina} porPagina={data.porPagina} total={data.total} aoMudar={setPagina} />
        </div>
      )}
    </section>
  );
}
