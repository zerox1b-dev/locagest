import {
  aparenciaSchema,
  contrasteComBranco,
  CONTRASTE_MINIMO,
  CORES_SUGERIDAS,
  problemaDaCor,
  RAIOS,
  type Aparencia,
  type ChaveRaio,
} from '@locagest/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api, ApiError } from '@/lib/api';
import { escolherModo, useModo, type Modo } from '@/lib/modo';
import { aplicarTema, guardarTema } from '@/lib/tema';
import { cn } from '@/lib/utils';

const HEX_COMPLETO = /^#[0-9a-fA-F]{6}$/;
const razao = (hex: string) => contrasteComBranco(hex).toFixed(1).replace('.', ',');

interface Props {
  salva: Aparencia;
  aoContinuar(): void;
  aoPular(): void;
}

/** Segundo passo: cor de destaque, cantos e modo claro ou escuro. A tela inteira muda ao vivo enquanto a pessoa escolhe. */
export function PassoAparencia({ salva, aoContinuar, aoPular }: Props) {
  const qc = useQueryClient();
  const modo = useModo();
  const [cor, setCor] = useState(salva.corDestaque);
  const [arredondamento, setArredondamento] = useState<ChaveRaio>(salva.arredondamento);
  const [erro, setErro] = useState('');
  const salvaRef = useRef(salva);

  const problema = problemaDaCor(cor);

  // Prévia ao vivo: sair sem salvar devolve o que estava salvo.
  useEffect(() => {
    aplicarTema({ ...salvaRef.current, corDestaque: problema === null ? cor.toUpperCase() : salvaRef.current.corDestaque, arredondamento });
  }, [cor, arredondamento, problema]);
  useEffect(() => () => aplicarTema(salvaRef.current), []);

  const salvar = useMutation({
    mutationFn: () => api<Aparencia>('/configuracoes/aparencia', { metodo: 'PUT', corpo: { corDestaque: cor, fonte: salva.fonte, arredondamento, fundoLogin: salva.fundoLogin } }),
    onSuccess: (nova) => {
      salvaRef.current = nova;
      qc.setQueryData(['aparencia'], nova);
      guardarTema(nova);
      aoContinuar();
    },
    onError: (e) => setErro(e instanceof ApiError ? e.message : 'Não foi possível salvar. Tente novamente.'),
  });

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const r = aparenciaSchema.safeParse({ corDestaque: cor, fonte: salva.fonte, arredondamento, fundoLogin: salva.fundoLogin });
    if (!r.success) return setErro(r.error.issues[0]?.message ?? 'Confira a aparência.');
    setErro('');
    salvar.mutate();
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] leading-tight font-semibold">Deixe com a sua cara</h1>
        <p className="text-sm text-muted-foreground">Escolha a cor, os cantos e o tema. O sistema já muda enquanto você escolhe.</p>
      </header>

      <FieldGroup>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Cor de destaque</p>
          <ul className="flex flex-wrap gap-2" aria-label="Cores sugeridas">
            {CORES_SUGERIDAS.map((c) => (
              <li key={c.hex}>
                <button
                  type="button"
                  title={c.rotulo}
                  aria-label={`${c.rotulo} (${c.hex})`}
                  aria-pressed={cor.toUpperCase() === c.hex}
                  onClick={() => setCor(c.hex)}
                  className="flex size-8 items-center justify-center rounded-full border-2 border-transparent text-white outline-none ring-offset-2 transition-shadow focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground"
                  style={{ backgroundColor: c.hex }}
                >
                  {cor.toUpperCase() === c.hex && <Check className="size-4" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="color"
              aria-label="Escolher outra cor"
              className="h-8 w-12 cursor-pointer rounded-md border bg-transparent p-0.5"
              value={HEX_COMPLETO.test(cor) ? cor.toLowerCase() : '#000000'}
              onChange={(e) => setCor(e.target.value.toUpperCase())}
            />
            <Input
              aria-label="Cor em hexadecimal"
              className="w-28 font-mono uppercase"
              maxLength={7}
              spellCheck={false}
              autoComplete="off"
              value={cor}
              onChange={(e) => setCor(('#' + e.target.value.replace(/[^0-9a-fA-F]/g, '')).toUpperCase().slice(0, 7))}
              aria-invalid={!!problema}
            />
            {HEX_COMPLETO.test(cor) && (
              <span className={cn('text-xs tabular-nums', problema ? 'text-destructive' : 'text-muted-foreground')}>
                contraste {razao(cor)}:1 (mínimo {String(CONTRASTE_MINIMO).replace('.', ',')}:1)
              </span>
            )}
          </div>
          {problema && <FieldError>{problema}</FieldError>}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Cantos</p>
          <div role="radiogroup" aria-label="Arredondamento dos cantos" className="grid grid-cols-4 gap-2">
            {RAIOS.map((r) => (
              <button
                key={r.chave}
                type="button"
                role="radio"
                aria-checked={arredondamento === r.chave}
                onClick={() => setArredondamento(r.chave)}
                className={cn(
                  'flex flex-col items-center gap-1.5 border bg-card px-2 py-2.5 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                  arredondamento === r.chave ? 'border-primary ring-1 ring-primary' : 'hover:bg-muted/50',
                )}
                style={{ borderRadius: r.valor }}
              >
                <span className="size-7 border-2 border-primary bg-accent" style={{ borderRadius: r.valor }} aria-hidden />
                {r.rotulo}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Tema</p>
          <div role="radiogroup" aria-label="Tema" className="grid grid-cols-2 gap-2">
            {(
              [
                { valor: 'claro', rotulo: 'Claro', Icone: Sun },
                { valor: 'escuro', rotulo: 'Escuro', Icone: Moon },
              ] as { valor: Modo; rotulo: string; Icone: typeof Sun }[]
            ).map(({ valor, rotulo, Icone }) => (
              <button
                key={valor}
                type="button"
                role="radio"
                aria-checked={modo === valor}
                onClick={() => escolherModo(valor)}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg border bg-card px-3 py-2.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                  modo === valor ? 'border-primary ring-1 ring-primary' : 'hover:bg-muted/50',
                )}
              >
                <Icone className="size-4" aria-hidden />
                {rotulo}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">O tema vale só neste computador; cada pessoa escolhe o seu.</p>
        </div>
        {erro && <FieldError role="alert">{erro}</FieldError>}
      </FieldGroup>

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={aoPular}>
          Pular este passo
        </Button>
        <Button type="submit" disabled={salvar.isPending || problema !== null}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Continuar
        </Button>
      </div>
    </form>
  );
}
