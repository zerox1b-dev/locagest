import { ROTULO_STATUS_ORCAMENTO, type StatusOrcamento } from '@locagest/shared';
import { Badge } from '@/components/ui/badge';

const ESTILO: Record<StatusOrcamento, string> = {
  rascunho: 'border-border bg-muted text-muted-foreground',
  gerado: 'border-primary/30 bg-accent text-accent-foreground',
  aprovado: 'border-success/30 bg-success-soft text-success',
  recusado: 'border-danger/30 bg-danger-soft text-danger',
  expirado: 'border-warning/40 bg-warning-soft text-warning',
};

export function BadgeStatus({ status }: { status: StatusOrcamento }) {
  return (
    <Badge variant="outline" className={ESTILO[status]}>
      {ROTULO_STATUS_ORCAMENTO[status]}
    </Badge>
  );
}
