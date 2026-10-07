import { formatarCpf, formatarDocumento, formatarTelefone, MAX_TESTEMUNHAS, ROTULO_DOCUMENTO, validarCpf, type ClienteDto, type ContratoDto } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Pencil, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { api } from '@/lib/api';
import { enderecoEmLinha } from '@/lib/formatar';

export interface TestemunhaForm {
  nome: string;
  cpf: string;
}

/** Sempre duas linhas na tela; as em branco são ignoradas ao salvar. */
export function testemunhasParaForm(c: Pick<ContratoDto, 'testemunhas'>): TestemunhaForm[] {
  return Array.from({ length: MAX_TESTEMUNHAS }, (_, i) => ({ nome: c.testemunhas[i]?.nome ?? '', cpf: c.testemunhas[i]?.cpf ? formatarCpf(c.testemunhas[i]!.cpf!) : '' }));
}

/** O que a API recebe (só as linhas preenchidas) e os erros por campo, no formato `{i}.nome` / `{i}.cpf`. */
export function formParaTestemunhas(linhas: TestemunhaForm[]): { testemunhas: { nome: string; cpf: string | null }[]; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  const testemunhas: { nome: string; cpf: string | null }[] = [];
  linhas.forEach((l, i) => {
    const nome = l.nome.trim();
    const cpf = l.cpf.trim();
    if (!nome && !cpf) return;
    if (nome.length < 3) erros[`${i}.nome`] = 'Informe o nome completo da testemunha.';
    if (cpf && !validarCpf(cpf)) erros[`${i}.cpf`] = 'CPF inválido.';
    testemunhas.push({ nome, cpf: cpf || null });
  });
  return { testemunhas, erros };
}

interface Props {
  contrato: ContratoDto;
  valor: TestemunhaForm[];
  aoMudar(valor: TestemunhaForm[]): void;
  erros: Record<string, string>;
  salvando: boolean;
  aoVoltar(): void;
  aoSalvar(): void;
}

/** Passo 4: confere os dados do cliente (que entram no contrato) e informa as testemunhas, que são opcionais. */
export function PassoTestemunhas({ contrato, valor, aoMudar, erros, salvando, aoVoltar, aoSalvar }: Props) {
  const cliente = useQuery({ queryKey: ['cliente', String(contrato.clienteId)], queryFn: () => api<ClienteDto>(`/clientes/${contrato.clienteId}`) });
  const mudar = (i: number, parte: Partial<TestemunhaForm>) => aoMudar(valor.map((l, j) => (j === i ? { ...l, ...parte } : l)));

  return (
    <div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-3">
              Dados do cliente
              <Button variant="outline" size="sm" nativeButton={false} render={<Link to={`/clientes/${contrato.clienteId}/editar`} />}>
                <Pencil />
                Editar cadastro
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {cliente.isPending ? (
              <Carregando className="py-6" />
            ) : cliente.error ? (
              <p role="alert" className="text-sm text-destructive">
                {cliente.error.message}
              </p>
            ) : (
              <DadosDoCliente c={cliente.data} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Testemunhas</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-muted-foreground">
              Opcional. Quem for informado sai com nome e CPF no local de assinaturas; as linhas em branco saem vazias para preencher à mão.
            </p>
            <FieldGroup>
              {valor.map((l, i) => (
                <div key={i} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <Campo id={`testemunha-${i}-nome`} rotulo={`Testemunha ${i + 1}`} erro={erros[`${i}.nome`]}>
                    <Input id={`testemunha-${i}-nome`} autoComplete="off" placeholder="Nome completo" value={l.nome} onChange={(e) => mudar(i, { nome: e.target.value })} aria-invalid={!!erros[`${i}.nome`]} />
                  </Campo>
                  <Campo id={`testemunha-${i}-cpf`} rotulo="CPF" erro={erros[`${i}.cpf`]}>
                    <Input id={`testemunha-${i}-cpf`} autoComplete="off" inputMode="numeric" placeholder="000.000.000-00" className="tabular-nums" value={l.cpf} onChange={(e) => mudar(i, { cpf: e.target.value })} aria-invalid={!!erros[`${i}.cpf`]} />
                  </Campo>
                </div>
              ))}
            </FieldGroup>
          </CardContent>
        </Card>
      </div>

      <BarraSalvar className="mt-5">
        <Button type="button" variant="outline" onClick={aoVoltar}>
          Voltar
        </Button>
        <Button type="button" disabled={salvando} onClick={aoSalvar}>
          {salvando && <Loader2 className="animate-spin" />}
          Salvar e continuar
        </Button>
      </BarraSalvar>
    </div>
  );
}

function DadosDoCliente({ c }: { c: ClienteDto }) {
  const endereco = enderecoEmLinha(c.endereco);
  const faltas = [!endereco && 'endereço', !c.telefone && 'telefone'].filter(Boolean) as string[];
  return (
    <div>
      <dl className="divide-y text-sm">
        <Linha rotulo="Nome">{c.nome}</Linha>
        <Linha rotulo={ROTULO_DOCUMENTO[c.tipo]}>{formatarDocumento(c.documento)}</Linha>
        <Linha rotulo="Endereço">{endereco || null}</Linha>
        <Linha rotulo="Telefone">{c.telefone ? formatarTelefone(c.telefone) : null}</Linha>
        <Linha rotulo="E-mail">{c.email}</Linha>
      </dl>
      {faltas.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>
            Cadastro sem {faltas.join(' e ')}. O contrato sai assim; se precisar, use "Editar cadastro" e volte para este passo.
          </span>
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Estes dados são lidos do cadastro do cliente e entram no contrato.</p>
    </div>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 text-right font-medium break-words">{children ?? <span className="font-normal text-muted-foreground">Não consta</span>}</dd>
    </div>
  );
}
