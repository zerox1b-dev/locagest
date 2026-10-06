import { Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

interface Props {
  aberto: boolean;
  titulo: string;
  descricao: string;
  rotuloConfirmar: string;
  enviando?: boolean;
  aoConfirmar(): void;
  aoFechar(): void;
}

/** Confirmação antes de uma ação que não dá para desfazer. */
export function Confirmar({ aberto, titulo, descricao, rotuloConfirmar, enviando, aoConfirmar, aoFechar }: Props) {
  return (
    <AlertDialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descricao}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button variant="destructive" disabled={enviando} onClick={aoConfirmar}>
            {enviando && <Loader2 className="animate-spin" />}
            {rotuloConfirmar}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
