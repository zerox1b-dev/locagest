import {
  APARENCIA_PADRAO,
  aparenciaSchema,
  contrasteComBranco,
  CORES_SUGERIDAS,
  CONTRASTE_MINIMO,
  FONTES,
  FUNDOS_LOGIN,
  problemaDaCor,
  RAIOS,
  type Aparencia as AparenciaDto,
  type AparenciaPublica,
  type ChaveFonte,
  type ChaveRaio,
  type EscolhaFundoLogin,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, RotateCcw, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { Seletor } from '@/componentes/Seletor';
import { api, ApiError } from '@/lib/api';
import { aplicarTema, guardarTema } from '@/lib/tema';
import { cn } from '@/lib/utils';

export function Aparencia() {
  const { data, isPending, error } = useQuery({ queryKey: ['aparencia'], queryFn: () => api<AparenciaPublica>('/aparencia') });
  if (isPending) return <Carregando />;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <Formulario salva={data} />;
}

const HEX_COMPLETO = /^#[0-9a-fA-F]{6}$/;
const razao = (hex: string) => contrasteComBranco(hex).toFixed(1).replace('.', ',');

function Formulario({ salva }: { salva: AparenciaDto }) {
  const qc = useQueryClient();
  const [base, setBase] = useState(salva);
  const [cor, setCor] = useState(salva.corDestaque);
  const [fonte, setFonte] = useState<ChaveFonte>(salva.fonte);
  const [arredondamento, setArredondamento] = useState<ChaveRaio>(salva.arredondamento);
  const [fundoLogin, setFundoLogin] = useState<EscolhaFundoLogin>(salva.fundoLogin);
  const [erro, setErro] = useState('');
  const salvaRef = useRef(base);
  salvaRef.current = base;

  const problemaDaCorEscolhida = problemaDaCor(cor);
  const alterado = cor.toUpperCase() !== base.corDestaque || fonte !== base.fonte || arredondamento !== base.arredondamento || fundoLogin !== base.fundoLogin;

  // Prévia ao vivo: a própria tela já muda enquanto a pessoa escolhe. Sair sem salvar devolve o que está salvo.
  useEffect(() => {
    aplicarTema({ corDestaque: problemaDaCorEscolhida === null ? cor.toUpperCase() : salvaRef.current.corDestaque, fonte, arredondamento });
  }, [cor, fonte, arredondamento, problemaDaCorEscolhida]);
  useEffect(() => () => aplicarTema(salvaRef.current), []);

  const salvar = useMutation({
    mutationFn: () => api<AparenciaDto>('/configuracoes/aparencia', { metodo: 'PUT', corpo: { corDestaque: cor, fonte, arredondamento, fundoLogin } }),
    onSuccess: (nova) => {
      qc.setQueryData(['aparencia'], nova);
      guardarTema(nova);
      setBase(nova);
      setCor(nova.corDestaque);
      setFundoLogin(nova.fundoLogin);
      setErro('');
      toast.success('Aparência salva para todos os usuários.');
    },
    onError: (e) => setErro(e instanceof ApiError ? e.message : 'Não foi possível salvar. Tente novamente.'),
  });

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const r = aparenciaSchema.safeParse({ corDestaque: cor, fonte, arredondamento, fundoLogin });
    if (!r.success) return setErro(r.error.issues[0]?.message ?? 'Confira a aparência.');
    setErro('');
    salvar.mutate();
  }

  function restaurar() {
    setCor(APARENCIA_PADRAO.corDestaque);
    setFonte(APARENCIA_PADRAO.fonte);
    setArredondamento(APARENCIA_PADRAO.arredondamento);
    setFundoLogin(APARENCIA_PADRAO.fundoLogin);
    setErro('');
  }
  const noPadrao =
    cor.toUpperCase() === APARENCIA_PADRAO.corDestaque &&
    fonte === APARENCIA_PADRAO.fonte &&
    arredondamento === APARENCIA_PADRAO.arredondamento &&
    fundoLogin === APARENCIA_PADRAO.fundoLogin;

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Cores, fonte e cantos</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Campo id="cor-hex" rotulo="Cor de destaque" erro={problemaDaCorEscolhida ?? undefined}>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    aria-label="Escolher a cor no seletor"
                    className="h-8 w-12 cursor-pointer rounded-md border bg-transparent p-0.5"
                    value={HEX_COMPLETO.test(cor) ? cor.toLowerCase() : '#000000'}
                    onChange={(e) => setCor(e.target.value.toUpperCase())}
                  />
                  <Input
                    id="cor-hex"
                    className="w-32 font-mono uppercase"
                    maxLength={7}
                    spellCheck={false}
                    autoComplete="off"
                    value={cor}
                    onChange={(e) => setCor(('#' + e.target.value.replace(/[^0-9a-fA-F]/g, '')).toUpperCase().slice(0, 7))}
                    aria-invalid={!!problemaDaCorEscolhida}
                  />
                  {HEX_COMPLETO.test(cor) && (
                    <span className={cn('text-xs tabular-nums', problemaDaCorEscolhida ? 'text-destructive' : 'text-muted-foreground')}>
                      contraste {razao(cor)}:1 (mínimo {String(CONTRASTE_MINIMO).replace('.', ',')}:1)
                    </span>
                  )}
                </div>
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Cores sugeridas">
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
              </Campo>

              <Campo id="fonte" rotulo="Fonte">
                <Seletor<ChaveFonte> id="fonte" valor={fonte} opcoes={FONTES.map((f) => ({ value: f.chave, label: f.rotulo }))} aoMudar={setFonte} className="max-w-xs" />
              </Campo>

              <div>
                <p className="mb-2 text-sm font-medium">Arredondamento dos cantos</p>
                <div role="radiogroup" aria-label="Arredondamento dos cantos" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {RAIOS.map((r) => (
                    <button
                      key={r.chave}
                      type="button"
                      role="radio"
                      aria-checked={arredondamento === r.chave}
                      onClick={() => setArredondamento(r.chave)}
                      className={cn(
                        'flex flex-col items-center gap-2 border bg-card px-3 py-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                        arredondamento === r.chave ? 'border-primary ring-1 ring-primary' : 'hover:bg-muted/50',
                      )}
                      style={{ borderRadius: r.valor }}
                    >
                      <span className="size-9 border-2 border-primary bg-accent" style={{ borderRadius: r.valor }} aria-hidden />
                      {r.rotulo}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1 text-sm font-medium">Imagem da tela de login</p>
                <p className="mb-2 text-xs text-muted-foreground">
                  No automático, a imagem segue o ramo da empresa (o CNAE que vem da consulta do CNPJ em Configurações &gt; Empresa).
                </p>
                <div role="radiogroup" aria-label="Imagem da tela de login" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={fundoLogin === 'automatico'}
                    onClick={() => setFundoLogin('automatico')}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 rounded-md border bg-card px-2 py-3 text-center text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                      fundoLogin === 'automatico' ? 'border-primary ring-1 ring-primary' : 'hover:bg-muted/50',
                    )}
                  >
                    <Wand2 className="size-5 text-primary" aria-hidden />
                    Automático
                    <span className="text-xs text-muted-foreground">pelo CNPJ da empresa</span>
                  </button>
                  {FUNDOS_LOGIN.map((f) => (
                    <button
                      key={f.chave}
                      type="button"
                      role="radio"
                      aria-checked={fundoLogin === f.chave}
                      title={f.descricao}
                      onClick={() => setFundoLogin(f.chave)}
                      className={cn(
                        'flex flex-col gap-1.5 overflow-hidden rounded-md border bg-card text-left text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
                        fundoLogin === f.chave ? 'border-primary ring-1 ring-primary' : 'hover:bg-muted/50',
                      )}
                    >
                      <img src={`/login/${f.chave}.jpg`} alt="" loading="lazy" className="aspect-video w-full object-cover" />
                      <span className="px-2 pb-2 text-xs font-medium">{f.rotulo}</span>
                    </button>
                  ))}
                </div>
              </div>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card className="xl:sticky xl:top-6">
          <CardHeader>
            <CardTitle className="text-base">Como fica</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button">Botão principal</Button>
              <Button type="button" variant="outline">
                Secundário
              </Button>
              <Badge>Selo</Badge>
            </div>
            <Input readOnly value="Campo de texto" aria-label="Exemplo de campo" />
            <div className="rounded-md border bg-accent px-3 py-2 text-sm text-accent-foreground">Item selecionado ou em destaque</div>
            <p className="text-sm">
              Texto de exemplo na fonte escolhida: <span className="font-medium">Locação de equipamentos</span>, 0123456789, R$ 1.234,56.
            </p>
            <p className="text-sm">
              Um <span className="font-medium text-primary underline underline-offset-2">link de exemplo</span> na cor de destaque.
            </p>
          </CardContent>
        </Card>
      </div>

      <BarraSalvar erro={erro} alterado={alterado}>
        <Button type="button" variant="outline" disabled={noPadrao} onClick={restaurar}>
          <RotateCcw />
          Restaurar o padrão
        </Button>
        <Button type="submit" disabled={salvar.isPending || !alterado || problemaDaCorEscolhida !== null}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Salvar aparência
        </Button>
      </BarraSalvar>
    </form>
  );
}
