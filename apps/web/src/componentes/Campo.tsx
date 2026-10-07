import type { ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';

interface Props {
  id: string;
  rotulo: string;
  erro?: string;
  dica?: ReactNode;
  children: ReactNode;
}

/** Rótulo, controle, dica e mensagem de erro de um campo de formulário. */
export function Campo({ id, rotulo, erro, dica, children }: Props) {
  return (
    <Field data-invalid={erro ? true : undefined}>
      <FieldLabel htmlFor={id}>{rotulo}</FieldLabel>
      {children}
      {dica && !erro && <FieldDescription>{dica}</FieldDescription>}
      {erro && <FieldError>{erro}</FieldError>}
    </Field>
  );
}
