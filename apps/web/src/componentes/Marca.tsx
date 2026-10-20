import { cn } from '@/lib/utils';

/**
 * Marca do LocaGest: o texto com um galpão dentro do "o". Usa a cor do texto (currentColor) e sempre a fonte Inter,
 * para a marca não mudar com a fonte escolhida em Configurações > Aparência.
 * O mesmo desenho (medidas em unidades de 220 px de fonte) está na tela de abertura do desktop: apps/desktop/src/abertura/abertura.html.
 */
export function Marca({ className }: { className?: string }) {
  return (
    <svg viewBox="-6 70 1000 200" role="img" aria-label="LocaGest" className={cn('h-6 w-auto', className)} fill="currentColor">
      <g
        fontFamily="'Inter Variable', ui-sans-serif, system-ui, sans-serif"
        fontWeight={650}
        fontSize={220}
        stroke="currentColor"
        strokeWidth={3}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        <text x="0" y="250">L</text>
        <text x="244.8" y="250">c</text>
        <text x="373.7" y="250">a</text>
        <text x="498.7" y="250">G</text>
        <text x="661.7" y="250">e</text>
        <text x="790.3" y="250">s</text>
        <text x="910.3" y="250">t</text>
      </g>
      <circle cx="178.6" cy="192.9" r="52" fill="none" stroke="currentColor" strokeWidth="26" />
      <g transform="translate(178.6 192.9)">
        <path fillRule="evenodd" d="M0 -23 L27 -1 V27 H-27 V-1 Z M-9 27 V9 H9 V27 Z" />
        <rect x="-6" y="12" width="12" height="3" rx="1" />
        <rect x="-6" y="17.5" width="12" height="3" rx="1" />
        <rect x="-6" y="23" width="12" height="3" rx="1" />
      </g>
    </svg>
  );
}

/** Ícone do app (anel aberto com a casinha): o mesmo de build/icone.png, mas na cor de destaque escolhida em Configurações. */
export function IconeApp({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden className={cn('size-7', className)}>
      <rect width="512" height="512" rx="116" className="fill-primary" />
      <path d="M158 285 A118 118 0 1 1 354 285" fill="none" strokeWidth="38" className="stroke-primary-foreground" />
      <path fillRule="evenodd" className="fill-primary-foreground" d="M256 214 L330 278 V352 H182 V278 Z M232 352 V294 H280 V352 Z" />
      <g className="fill-primary">
        <rect x="238" y="304" width="36" height="6" rx="1.5" />
        <rect x="238" y="319" width="36" height="6" rx="1.5" />
        <rect x="238" y="334" width="36" height="6" rx="1.5" />
      </g>
    </svg>
  );
}
