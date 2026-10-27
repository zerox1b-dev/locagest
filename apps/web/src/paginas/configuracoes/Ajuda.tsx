import {
  CAMPOS_MODELO,
  GRUPOS_CAMPOS,
  ID_SECAO_CAMPOS,
  indiceManual,
  MANUAL_EDITOR,
  NOME_ARQUIVO_MANUAL_EDITOR,
  type AvisoManual,
  type SecaoManual,
} from '@locagest/shared';
import { Check, Copy, Download, Lightbulb, Search, TriangleAlert } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const INDICE = indiceManual(MANUAL_EDITOR);
const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Texto corrido em que `{{campo}}` aparece como código. */
function Texto({ children }: { children: string }) {
  return (
    <>
      {children.split(/(\{\{[^{}]*\}\})/g).map((parte, i) =>
        parte.startsWith('{{') ? (
          <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.8125rem] text-primary">
            {parte}
          </code>
        ) : (
          <Fragment key={i}>{parte}</Fragment>
        ),
      )}
    </>
  );
}

function Aviso({ a }: { a: AvisoManual }) {
  const atencao = a.tipo === 'atencao';
  const Icone = atencao ? TriangleAlert : Lightbulb;
  return (
    <div
      role="note"
      className={cn('flex gap-3 rounded-md border px-3.5 py-3 text-sm', atencao ? 'border-warning/40 bg-warning-soft' : 'border-primary/30 bg-primary/5')}
    >
      <Icone className={cn('mt-0.5 size-4 shrink-0', atencao ? 'text-warning' : 'text-primary')} aria-hidden />
      <p>
        <strong className="font-semibold">{atencao ? 'Atenção. ' : 'Dica. '}</strong>
        <Texto>{a.texto}</Texto>
      </p>
    </div>
  );
}

function Codigo({ legenda, codigo }: { legenda: string; codigo: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e use Ctrl+C.');
    }
  }
  return (
    <figure className="overflow-hidden rounded-md border">
      <figcaption className="flex items-center justify-between gap-2 border-b bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground">
        {legenda}
        <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 px-2 text-xs" onClick={() => void copiar()}>
          {copiado ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copiado ? 'Copiado' : 'Copiar'}
        </Button>
      </figcaption>
      <pre className="overflow-x-auto bg-muted/30 px-3 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap">{codigo}</pre>
    </figure>
  );
}

function Cabecalho({ id, numero, titulo }: { id: string; numero: number; titulo: string }) {
  return (
    <h3 id={id} className="flex scroll-mt-6 items-baseline gap-3 border-b pb-2 text-lg font-semibold">
      <span className="font-mono text-sm font-medium text-primary tabular-nums">{String(numero).padStart(2, '0')}</span>
      {titulo}
    </h3>
  );
}

function SecaoTexto({ s, numero }: { s: SecaoManual; numero: number }) {
  return (
    <section aria-label={s.titulo} className="space-y-3">
      <Cabecalho id={s.id} numero={numero} titulo={s.titulo} />
      {s.paragrafos?.map((p) => (
        <p key={p} className="text-sm leading-relaxed">
          <Texto>{p}</Texto>
        </p>
      ))}
      {s.itens && (
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-muted-foreground">
          {s.itens.map((i) => (
            <li key={i}>
              <Texto>{i}</Texto>
            </li>
          ))}
        </ul>
      )}
      {s.exemplos?.map((e) => <Codigo key={e.legenda} legenda={e.legenda} codigo={e.codigo} />)}
      {s.avisos?.map((a) => <Aviso key={a.texto} a={a} />)}
    </section>
  );
}

function textoDaSecao(s: SecaoManual): string {
  return [s.titulo, ...(s.paragrafos ?? []), ...(s.itens ?? []), ...(s.exemplos ?? []).flatMap((e) => [e.legenda, e.codigo]), ...(s.avisos ?? []).map((a) => a.texto)].join(' ');
}

/** Configurações > Ajuda: o manual do editor de modelos em estilo de documentação (índice, busca, exemplos para copiar) e o mesmo texto em PDF. */
export function Ajuda() {
  const [busca, setBusca] = useState('');
  const [ativa, setAtiva] = useState(INDICE[0]?.id ?? '');
  const termo = normalizar(busca.trim());

  const visiveis = useMemo(() => {
    const ok = (texto: string) => !termo || normalizar(texto).includes(termo);
    const camposFiltrados = CAMPOS_MODELO.filter((c) => ok(`${c.chave} ${c.rotulo} ${c.exemplo} ${c.grupo}`));
    return {
      antes: MANUAL_EDITOR.antes.filter((s) => ok(textoDaSecao(s))),
      campos: camposFiltrados,
      depois: MANUAL_EDITOR.depois.filter((s) => ok(textoDaSecao(s))),
    };
  }, [termo]);

  const numeroDe = (id: string) => INDICE.find((e) => e.id === id)?.numero ?? 0;
  const total = visiveis.antes.length + (visiveis.campos.length > 0 ? 1 : 0) + visiveis.depois.length;
  const idsVisiveis = useMemo(
    () => [...visiveis.antes.map((s) => s.id), ...(visiveis.campos.length > 0 ? [ID_SECAO_CAMPOS] : []), ...visiveis.depois.map((s) => s.id)],
    [visiveis],
  );

  // Destaca no índice a seção que está na tela.
  useEffect(() => {
    const alvos = idsVisiveis.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => e !== null);
    if (alvos.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entradas) => {
        const primeira = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (primeira) setAtiva(primeira.target.id);
      },
      { rootMargin: '0px 0px -70% 0px' },
    );
    alvos.forEach((a) => obs.observe(a));
    return () => obs.disconnect();
  }, [idsVisiveis]);

  function irPara(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setAtiva(id);
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card px-5 py-4">
        <div className="max-w-2xl space-y-1">
          <h3 className="text-lg font-semibold">{MANUAL_EDITOR.titulo}</h3>
          <p className="text-sm text-muted-foreground">{MANUAL_EDITOR.introducao}</p>
        </div>
        <Button variant="outline" render={<a href="/api/ajuda/manual-editor.pdf" download={NOME_ARQUIVO_MANUAL_EDITOR} />} nativeButton={false}>
          <Download />
          Baixar PDF
        </Button>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Neste manual" className="space-y-3 lg:sticky lg:top-0">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" aria-label="Buscar no manual" placeholder="Buscar no manual" className="pl-8" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <ol className="hidden space-y-0.5 text-sm lg:block">
            {INDICE.filter((e) => idsVisiveis.includes(e.id)).map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => irPara(e.id)}
                  aria-current={ativa === e.id ? 'location' : undefined}
                  className={cn(
                    'flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent',
                    ativa === e.id && 'bg-accent font-medium text-primary',
                  )}
                >
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">{String(e.numero).padStart(2, '0')}</span>
                  {e.titulo}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 space-y-9">
          {total === 0 && (
            <p role="status" className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              Nada encontrado para “{busca}”. Tente outra palavra, como campo, caução ou assinatura.
            </p>
          )}

          {visiveis.antes.map((s) => (
            <SecaoTexto key={s.id} s={s} numero={numeroDe(s.id)} />
          ))}

          {visiveis.campos.length > 0 && (
            <section aria-label="Lista de campos" className="space-y-4">
              <Cabecalho id={ID_SECAO_CAMPOS} numero={numeroDe(ID_SECAO_CAMPOS)} titulo="Lista de campos" />
              <p className="text-sm">Estes são os campos que o editor reconhece. Escreva o nome exatamente como aparece.</p>
              {GRUPOS_CAMPOS.map((grupo) => {
                const campos = visiveis.campos.filter((c) => c.grupo === grupo);
                if (campos.length === 0) return null;
                return (
                  <div key={grupo}>
                    <h4 className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">{grupo}</h4>
                    <div className="overflow-x-auto rounded-md border">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                            <th className="px-3 py-2 font-medium">Campo</th>
                            <th className="px-3 py-2 font-medium">O que é</th>
                            <th className="px-3 py-2 font-medium">Exemplo</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {campos.map((c) => (
                            <tr key={c.chave}>
                              <td className="px-3 py-2 align-top font-mono text-xs whitespace-nowrap text-primary">{`{{${c.chave}}}`}</td>
                              <td className="px-3 py-2 align-top">{c.rotulo}</td>
                              <td className="px-3 py-2 align-top text-muted-foreground">{c.bloco ? 'Bloco pronto' : c.exemplo}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {visiveis.depois.map((s) => (
            <SecaoTexto key={s.id} s={s} numero={numeroDe(s.id)} />
          ))}
        </div>
      </div>
    </div>
  );
}
