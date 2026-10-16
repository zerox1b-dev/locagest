import { CAMPOS_MODELO, GRUPOS_CAMPOS, normalizarBusca } from '@locagest/shared';
import { Braces, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type ModoInsercao = 'campo' | 'condicional';

interface Props {
  aoEscolher(chave: string, modo: ModoInsercao): void;
}

const MODOS: { valor: ModoInsercao; rotulo: string; dica: string }[] = [
  { valor: 'campo', rotulo: 'Campo', dica: 'Entra o valor do campo.' },
  { valor: 'condicional', rotulo: 'Só se preenchido', dica: 'O trecho some quando o campo estiver vazio.' },
];

/** Busca, modo de inserção e lista de campos: o miolo compartilhado pelo botão da barra e pelo menu do botão direito. */
export function ListaCampos({ aoEscolher }: Props) {
  const [busca, setBusca] = useState('');
  const [modo, setModo] = useState<ModoInsercao>('campo');

  const termo = normalizarBusca(busca);
  const filtrados = CAMPOS_MODELO.filter(
    (c) => termo === '' || normalizarBusca(`${c.rotulo} ${c.chave} ${c.grupo}`).includes(termo),
  );

  return (
    <>
      <div className="space-y-2 border-b p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar campo"
            placeholder="Buscar campo"
            className="pl-8"
            autoFocus
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div role="radiogroup" aria-label="Como inserir" className="grid grid-cols-2 gap-1 rounded-md bg-muted p-0.5">
          {MODOS.map((m) => (
            <button
              key={m.valor}
              type="button"
              role="radio"
              aria-checked={modo === m.valor}
              title={m.dica}
              onClick={() => setModo(m.valor)}
              className={cn(
                'rounded px-2 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                modo === m.valor ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m.rotulo}
            </button>
          ))}
        </div>
      </div>

      <div className="max-h-80 overflow-y-auto p-1">
        {filtrados.length === 0 && <p className="px-2 py-6 text-center text-sm text-muted-foreground">Nenhum campo encontrado.</p>}
        {GRUPOS_CAMPOS.map((grupo) => {
          const campos = filtrados.filter((c) => c.grupo === grupo);
          if (campos.length === 0) return null;
          return (
            <div key={grupo} className="py-1">
              <p className="px-2 py-1 text-xs font-medium text-muted-foreground">{grupo}</p>
              {campos.map((c) => {
                // Blocos prontos ocupam uma linha inteira e não têm "só se preenchido".
                const desabilitado = modo === 'condicional' && c.bloco;
                return (
                  <button
                    key={c.chave}
                    type="button"
                    disabled={desabilitado}
                    onClick={() => {
                      aoEscolher(c.chave, c.bloco ? 'campo' : modo);
                      setBusca('');
                    }}
                    className="flex w-full flex-col items-start rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
                  >
                    <span className="font-medium">{c.rotulo}</span>
                    <span className="font-mono text-xs text-muted-foreground">{`{{${c.chave}}}`}</span>
                    {!c.bloco && <span className="line-clamp-1 text-xs text-muted-foreground">Ex.: {c.exemplo}</span>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Menu para inserir campos no texto do modelo, sem ninguém precisar decorar a sintaxe. */
export function MenuCampos({ aoEscolher }: Props) {
  const [aberto, setAberto] = useState(false);

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger render={<Button type="button" variant="outline" size="sm" />}>
        <Braces />
        Inserir campo
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(26rem,calc(100vw-2rem))] gap-0 p-0">
        <ListaCampos
          aoEscolher={(chave, modo) => {
            aoEscolher(chave, modo);
            setAberto(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
