import { Copy, Scissors, ClipboardPaste } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ListaCampos, type ModoInsercao } from './MenuCampos';

interface Props {
  /** Posição do clique (em pixels da janela) e a ação de cada item. */
  x: number;
  y: number;
  aoEscolherCampo(chave: string, modo: ModoInsercao): void;
  aoEditar(acao: 'cortar' | 'copiar' | 'colar'): void;
  aoFechar(): void;
}

const LARGURA = 416;
const ALTURA = 480;

/**
 * Menu do botão direito no texto do modelo: a lista de campos junto do cursor, para não ser preciso voltar à barra
 * de ferramentas no topo. Fecha com Esc, clique fora ou rolagem.
 */
export function MenuContextoEditor({ x, y, aoEscolherCampo, aoEditar, aoFechar }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const [posicao, setPosicao] = useState({ left: x, top: y });

  // Mantém o menu inteiro dentro da janela.
  useLayoutEffect(() => {
    const altura = raiz.current?.offsetHeight ?? ALTURA;
    setPosicao({
      left: Math.max(8, Math.min(x, window.innerWidth - LARGURA - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - altura - 8)),
    });
  }, [x, y]);

  useEffect(() => {
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) aoFechar();
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        aoFechar();
      }
    };
    document.addEventListener('pointerdown', fora, true);
    document.addEventListener('keydown', tecla, true);
    window.addEventListener('blur', aoFechar);
    window.addEventListener('resize', aoFechar);
    return () => {
      document.removeEventListener('pointerdown', fora, true);
      document.removeEventListener('keydown', tecla, true);
      window.removeEventListener('blur', aoFechar);
      window.removeEventListener('resize', aoFechar);
    };
  }, [aoFechar]);

  const edicao = [
    { acao: 'cortar' as const, rotulo: 'Cortar', icone: Scissors },
    { acao: 'copiar' as const, rotulo: 'Copiar', icone: Copy },
    { acao: 'colar' as const, rotulo: 'Colar', icone: ClipboardPaste },
  ];

  return createPortal(
    <div
      ref={raiz}
      role="menu"
      aria-label="Inserir campo"
      style={{ left: posicao.left, top: posicao.top, width: `min(${LARGURA}px, calc(100vw - 16px))` }}
      className="fixed z-50 overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      <div className="flex gap-1 border-b p-1">
        {edicao.map(({ acao, rotulo, icone: Icone }) => (
          <button
            key={acao}
            type="button"
            onClick={() => {
              aoEditar(acao);
              aoFechar();
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
          >
            <Icone className="size-3.5" aria-hidden />
            {rotulo}
          </button>
        ))}
      </div>
      <ListaCampos
        aoEscolher={(chave, modo) => {
          aoEscolherCampo(chave, modo);
          aoFechar();
        }}
      />
    </div>,
    document.body,
  );
}
