import { COLUNAS_INICIO, ROTULO_BLOCO_INICIO, TAMANHO_MINIMO_INICIO, type BlocoInicio, type ItemLayoutInicio } from '@locagest/shared';
import { EyeOff } from 'lucide-react';
import ReactGridLayout, { useContainerWidth, type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { Button } from '@/components/ui/button';
import { CONTEUDO_DOS_BLOCOS } from '@/componentes/inicio/blocos';
import { cn } from '@/lib/utils';

/** Altura de uma linha da grade e espaço entre blocos, em px. Precisam bater com o que o servidor valida (tamanhos em linhas). */
export const ALTURA_DA_LINHA = 48;
export const ESPACO_ENTRE_BLOCOS = 16;
/** Abaixo desta largura os blocos empilham em uma coluna e a personalização some. */
export const LARGURA_MINIMA_DA_GRADE = 640;

const ordenar = (itens: ItemLayoutInicio[]) => [...itens].sort((a, b) => a.y - b.y || a.x - b.x);
const chave = (itens: ItemLayoutInicio[]) => JSON.stringify(ordenar(itens).map((i) => [i.k, i.x, i.y, i.w, i.h]));

function doLayout(layout: Layout): ItemLayoutInicio[] {
  return layout.map((l) => ({ k: l.i as BlocoInicio, x: l.x, y: l.y, w: l.w, h: l.h }));
}

/** Animação de entrada em cascata, só quando a pessoa não pediu menos movimento (o CSS de `motion-safe` cuida disso). */
const entrada = (indice: number) => ({ animationDelay: `${indice * 45}ms` });

export function GradeInicio({
  itens,
  editando,
  aoMudar,
  aoOcultar,
}: {
  itens: ItemLayoutInicio[];
  editando: boolean;
  aoMudar: (itens: ItemLayoutInicio[]) => void;
  aoOcultar: (k: BlocoInicio) => void;
}) {
  const { width, containerRef, mounted } = useContainerWidth();
  const estreito = mounted && width < LARGURA_MINIMA_DA_GRADE;

  // Estreito: uma coluna, do topo para baixo e da esquerda para a direita, cada bloco com altura própria.
  if (estreito) {
    return (
      <div ref={containerRef} className="flex flex-col gap-4">
        {ordenar(itens).map((it, i) => (
          <div key={it.k} className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-backwards motion-safe:duration-500" style={{ ...entrada(i), height: Math.max(it.h, TAMANHO_MINIMO_INICIO[it.k].h) * ALTURA_DA_LINHA + 80 }}>
            {CONTEUDO_DOS_BLOCOS[it.k]()}
          </div>
        ))}
      </div>
    );
  }

  const layout: Layout = itens.map((i) => ({ i: i.k, x: i.x, y: i.y, w: i.w, h: i.h, minW: TAMANHO_MINIMO_INICIO[i.k].w, minH: TAMANHO_MINIMO_INICIO[i.k].h }));
  return (
    <div ref={containerRef} className={cn('grade-inicio', editando && 'grade-inicio-editando')}>
      {mounted && (
        <ReactGridLayout
          className="grade-inicio-layout"
          layout={layout}
          width={width}
          gridConfig={{ cols: COLUNAS_INICIO, rowHeight: ALTURA_DA_LINHA, margin: [ESPACO_ENTRE_BLOCOS, ESPACO_ENTRE_BLOCOS], containerPadding: [0, 0] }}
          dragConfig={{ enabled: editando, cancel: '.sem-arrastar' }}
          resizeConfig={{ enabled: editando, handles: ['se'] }}
          onLayoutChange={(novo) => {
            const proximo = doLayout(novo);
            if (editando && chave(proximo) !== chave(itens)) aoMudar(proximo);
          }}
        >
          {itens.map((it, i) => (
            <div key={it.k} className="relative">
              {/* O bloco entra com um leve fade e subida; a posição do layout fica na caixa de fora (transform da grade). */}
              <div className="h-full motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:fill-mode-backwards motion-safe:duration-500" style={entrada(i)}>
                {CONTEUDO_DOS_BLOCOS[it.k]()}
              </div>
              {editando && (
                <>
                  {/* Cobre o bloco para que arrastar não clique em links e botões lá dentro. */}
                  <div className="absolute inset-0 z-10 cursor-grab rounded-2xl border-2 border-dashed border-primary/50 bg-primary/5 active:cursor-grabbing" aria-hidden />
                  <Button
                    variant="secondary"
                    size="icon-sm"
                    className="sem-arrastar absolute top-2 right-2 z-20"
                    aria-label={`Ocultar ${ROTULO_BLOCO_INICIO[it.k]}`}
                    title="Ocultar bloco"
                    onClick={() => aoOcultar(it.k)}
                  >
                    <EyeOff />
                  </Button>
                </>
              )}
            </div>
          ))}
        </ReactGridLayout>
      )}
    </div>
  );
}
