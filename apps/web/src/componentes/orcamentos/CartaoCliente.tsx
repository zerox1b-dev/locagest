import { formatarDocumento, type ClienteResumoDto } from '@locagest/shared';
import { User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError } from '@/components/ui/field';

interface Props {
  cliente: ClienteResumoDto | null;
  erro?: string;
  aoEscolher(): void;
}

/** Cliente do orçamento ou do contrato: mostra o escolhido ou convida a escolher. */
export function CartaoCliente({ cliente, erro, aoEscolher }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cliente</CardTitle>
      </CardHeader>
      <CardContent>
        {cliente ? (
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <User className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{cliente.nome}</p>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">{formatarDocumento(cliente.documento)}</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={aoEscolher}>
              Trocar
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" className="w-full" onClick={aoEscolher}>
            <User />
            Escolher o cliente
          </Button>
        )}
        {erro && <FieldError className="mt-2">{erro}</FieldError>}
      </CardContent>
    </Card>
  );
}
