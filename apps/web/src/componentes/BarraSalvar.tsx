import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { FieldError } from '@/components/ui/field';
import { cn } from '@/lib/utils';

interface Props {
  /** Mensagem de erro do envio; tem prioridade sobre o resto do texto da esquerda. */
  erro?: string;
  /** Há alterações não salvas: mostra o aviso. Deixe de fora nos formulários que não acompanham isso. */
  alterado?: boolean;
  /** Texto da esquerda quando não há erro nem alteração (por exemplo, o total do orçamento). */
  resumo?: ReactNode;
  className?: string;
  /** Os botões (cancelar, salvar...), alinhados à direita. */
  children: ReactNode;
}

/**
 * Barra de ações fixa no rodapé da janela: o botão de salvar nunca fica lá no fim de uma página
 * longa. Vai dentro do container da página; as margens negativas casam com o espaçamento do `main`.
 * Em página curta, empurra a barra para o fim da área de conteúdo, junto do rodapé, em vez de deixá-la solta no meio.
 */
export function BarraSalvar({ erro, alterado, resumo, className, children }: Props) {
  const barra = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = barra.current;
    const main = el?.closest('main');
    if (!el || !main) return;
    const ajustar = () => {
      // Mede com a barra fora do modo "fixa", para pegar o lugar natural dela no fluxo da página.
      el.style.position = 'static';
      el.style.marginTop = '0px';
      // A margem negativa de baixo da barra já cancela o espaçamento do main: ela encosta no fim dele, junto do rodapé.
      const fimDoConteudo = main.getBoundingClientRect().bottom;
      // 2 px a menos: sobra um fio invisível entre a barra e o rodapé em vez de uma rolagem inútil por arredondamento.
      const folga = Math.max(0, Math.floor(fimDoConteudo - el.getBoundingClientRect().bottom) - 2);
      el.style.position = '';
      // A margem de cima se funde com a de baixo do elemento anterior (o espaço entre os blocos do formulário): soma as duas.
      const espacoAnterior = el.previousElementSibling ? parseFloat(getComputedStyle(el.previousElementSibling).marginBottom) || 0 : 0;
      el.style.marginTop = folga > 0 ? `${folga + espacoAnterior}px` : '';
    };
    let espera: ReturnType<typeof setTimeout> | undefined;
    const agendar = () => {
      clearTimeout(espera);
      espera = setTimeout(ajustar, 16);
    };
    ajustar();
    // O rodapé e o resto da página terminam de carregar depois: confere de novo (e a cada redimensionamento da janela).
    const conferencias = [100, 500].map((ms) => setTimeout(ajustar, ms));
    window.addEventListener('resize', agendar);
    // A fonte do sistema muda a altura dos textos quando termina de carregar.
    void document.fonts?.ready.then(agendar);
    const observador = new ResizeObserver(agendar);
    observador.observe(main);
    if (el.parentElement) observador.observe(el.parentElement);
    return () => {
      clearTimeout(espera);
      conferencias.forEach(clearTimeout);
      window.removeEventListener('resize', agendar);
      observador.disconnect();
    };
  }, []);

  return (
    <div
      ref={barra}
      className={cn(
        'sticky bottom-0 z-10 -mx-4 -mb-6 md:-mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-card/95 px-4 py-3 shadow-[0_-10px_16px_-12px_rgb(0_0_0/0.25)] backdrop-blur md:-mx-8 md:px-8',
        className,
      )}
    >
      <div className="min-w-0 text-sm" aria-live="polite">
        {erro ? (
          <FieldError role="alert">{erro}</FieldError>
        ) : alterado ? (
          <p className="flex items-center gap-2 text-muted-foreground">
            <span className="size-2 rounded-full bg-warning" aria-hidden />
            Alterações não salvas
            <span className="hidden text-xs sm:inline">(Ctrl+S salva)</span>
          </p>
        ) : (
          resumo
        )}
      </div>
      <div className="ml-auto flex gap-2">{children}</div>
    </div>
  );
}
