import { Building2, User } from 'lucide-react';
import type { TipoCliente } from '@locagest/shared';

/** PF ou PJ, com ícone, para bater o olho na lista. */
export function TipoClienteTexto({ tipo }: { tipo: TipoCliente }) {
  const Icone = tipo === 'PJ' ? Building2 : User;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <Icone className="size-3.5 text-muted-foreground" aria-hidden />
      {tipo === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física'}
    </span>
  );
}
