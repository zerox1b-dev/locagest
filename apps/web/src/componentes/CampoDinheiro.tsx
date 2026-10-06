import { centavosParaCampo, reaisParaCentavos } from '@locagest/shared';
import { useState } from 'react';
import { Input } from '@/components/ui/input';

interface Props {
  id: string;
  /** Valor em centavos; null = vazio; NaN = texto inválido digitado. */
  valor: number | null;
  aoMudar(centavos: number | null): void;
  invalido?: boolean;
}

/**
 * Campo de valor em reais. A pessoa digita "1.234,56" e o sistema guarda centavos;
 * texto inválido fica na tela até corrigir e o formulário não deixa salvar.
 */
export function CampoDinheiro({ id, valor, aoMudar, invalido }: Props) {
  const [texto, setTexto] = useState(valor === null ? '' : centavosParaCampo(valor));
  const [erroLocal, setErroLocal] = useState(false);

  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
        R$
      </span>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        className="pl-9 tabular-nums"
        value={texto}
        aria-invalid={invalido || erroLocal}
        onChange={(e) => {
          const t = e.target.value;
          setTexto(t);
          const c = t.trim() === '' ? null : reaisParaCentavos(t);
          const invalidoAgora = t.trim() !== '' && c === null;
          setErroLocal(invalidoAgora);
          // NaN marca texto inválido: a validação do formulário recusa em vez de salvar como vazio.
          aoMudar(invalidoAgora ? Number.NaN : c);
        }}
        onBlur={() => {
          const c = reaisParaCentavos(texto);
          if (c !== null) setTexto(centavosParaCampo(c));
        }}
      />
    </div>
  );
}
