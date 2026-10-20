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
        <path fillRule="evenodd" d="M0 -22 L34 2 V27 H-34 V2 Z M-11 27 V8 H11 V27 Z" />
        <rect x="-7" y="11" width="14" height="3" rx="1" />
        <rect x="-7" y="17" width="14" height="3" rx="1" />
        <rect x="-7" y="23" width="14" height="3" rx="1" />
      </g>
    </svg>
  );
}
