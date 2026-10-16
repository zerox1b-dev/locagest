import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ponteDesktop } from '@/lib/desktop';
import { gruposVisiveis } from './secoes';

/** Entrada das Configurações: as seções agrupadas por assunto, cada uma com uma linha dizendo o que tem dentro. */
export function ListaConfiguracoes() {
  const grupos = gruposVisiveis(ponteDesktop() !== undefined);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
      <div className="mt-8 grid gap-x-12 gap-y-9 lg:grid-cols-2">
        {grupos.map((grupo) => (
          <section key={grupo.titulo} aria-labelledby={`grupo-${grupo.titulo}`}>
            <h2 id={`grupo-${grupo.titulo}`} className="mb-2 px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {grupo.titulo}
            </h2>
            <ul>
              {grupo.secoes.map(({ para, rotulo, descricao, icone: Icone }) => (
                <li key={para}>
                  <Link
                    to={para}
                    className="group flex items-center gap-3.5 rounded-lg px-3 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                      <Icone className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{rotulo}</span>
                      <span className="block text-sm text-muted-foreground">{descricao}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
