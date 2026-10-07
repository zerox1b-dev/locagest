import { ROTULO_STATUS_CONTRATO, type StatusContrato } from '@locagest/shared';
import { Badge } from '@/components/ui/badge';

const ESTILO: Record<StatusContrato, string> = {
  rascunho: 'border-border bg-muted text-muted-foreground',
  gerado: 'border-primary/30 bg-accent text-accent-foreground',
  ativo: 'border-success/30 bg-success-soft text-success',
  encerrado: 'border-border bg-muted text-muted-foreground',
  cancelado: 'border-danger/30 bg-danger-soft text-danger',
};

export function BadgeStatusContrato({ status }: { status: StatusContrato }) {
  return (
    <Badge variant="outline" className={ESTILO[status]}>
      {ROTULO_STATUS_CONTRATO[status]}
    </Badge>
  );
}
