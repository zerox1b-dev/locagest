import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface OpcaoSeletor<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  id?: string;
  valor: T;
  opcoes: OpcaoSeletor<T>[];
  aoMudar(valor: T): void;
  className?: string;
  invalido?: boolean;
  desabilitado?: boolean;
}

/** Lista de escolha simples (um valor entre poucos), mostrando o rótulo da opção marcada. */
export function Seletor<T extends string>({ id, valor, opcoes, aoMudar, className, invalido, desabilitado }: Props<T>) {
  return (
    <Select items={opcoes} value={valor} onValueChange={(v) => aoMudar(v as T)} disabled={desabilitado}>
      <SelectTrigger id={id} aria-invalid={invalido} className={cn('w-full', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opcoes.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
