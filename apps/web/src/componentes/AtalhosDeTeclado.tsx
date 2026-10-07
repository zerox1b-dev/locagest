import { Keyboard } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

function Tecla({ children }: { children: string }) {
  return <kbd className="inline-flex min-w-7 items-center justify-center rounded-md border bg-muted px-1.5 py-0.5 font-sans text-xs font-medium">{children}</kbd>;
}

export interface AtalhoDaLista {
  descricao: string;
  teclas: string[];
}

/** Janela de ajuda com os atalhos de teclado; abre com F1 ou "?". */
export function AjudaDeAtalhos({ aberta, aoMudar, atalhos }: { aberta: boolean; aoMudar: (aberta: boolean) => void; atalhos: AtalhoDaLista[] }) {
  return (
    <Dialog open={aberta} onOpenChange={aoMudar}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-4" aria-hidden />
            Atalhos de teclado
          </DialogTitle>
          <DialogDescription>Os atalhos de uma tecla só funcionam quando você não está digitando em um campo.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2">
          {atalhos.map((a) => (
            <li key={a.descricao} className="flex items-center justify-between gap-4">
              <span>{a.descricao}</span>
              <span className="flex items-center gap-1">
                {a.teclas.map((t, i) => (
                  <span key={t} className="flex items-center gap-1">
                    {i > 0 && <span className="text-muted-foreground">+</span>}
                    <Tecla>{t}</Tecla>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
