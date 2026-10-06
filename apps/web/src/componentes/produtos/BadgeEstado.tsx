import { ROTULO_ESTADO, type EstadoUnidade } from '@locagest/shared';
import { Badge } from '@/components/ui/badge';

const ESTILO: Record<EstadoUnidade, string> = {
  ativo: 'border-success/30 bg-success-soft text-success',
  manutencao: 'border-warning/40 bg-warning-soft text-warning',
  baixa: 'border-border bg-muted text-muted-foreground',
};

export function BadgeEstado({ estado }: { estado: EstadoUnidade }) {
  return (
    <Badge variant="outline" className={ESTILO[estado]}>
      {ROTULO_ESTADO[estado]}
    </Badge>
  );
}
