import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';

interface Props extends Omit<ComponentProps<typeof Input>, 'onChange' | 'value'> {
  valor: string;
  /** Aplica a máscara ao texto digitado ("11999998888" vira "(11) 99999-8888"). */
  mascara(texto: string): string;
  aoMudar(valor: string): void;
}

/** Campo de texto que formata enquanto a pessoa digita (CPF, CNPJ, telefone, CEP). */
export function CampoMascarado({ valor, mascara, aoMudar, ...resto }: Props) {
  return <Input {...resto} value={valor} onChange={(e) => aoMudar(mascara(e.target.value))} />;
}
