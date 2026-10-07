import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { formatarDataHora } from '@/lib/formatar';

export type EstadoConsulta =
  | { situacao: 'parado' }
  | { situacao: 'consultando' }
  | { situacao: 'ok'; em: string }
  | { situacao: 'erro'; mensagem: string };

/** Aviso do andamento da consulta de CNPJ na Receita Federal (cadastro de cliente e dados da empresa). */
export function EstadoDaConsulta({ estado }: { estado: EstadoConsulta }) {
  if (estado.situacao === 'parado') return null;
  if (estado.situacao === 'consultando') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Consultando a Receita Federal...
      </p>
    );
  }
  if (estado.situacao === 'ok') {
    return (
      <p role="status" className="flex items-start gap-2 rounded-md border border-success/30 bg-success-soft px-3 py-2.5 text-sm">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        <span>
          Dados da Receita Federal carregados às {formatarDataHora(estado.em).slice(-5)}. Confira e ajuste o que precisar antes de salvar.
        </span>
      </p>
    );
  }
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm">
      <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span>{estado.mensagem}</span>
    </p>
  );
}
