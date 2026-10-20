import type { AparenciaPublica } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Marca } from '@/componentes/Marca';
import { RodapeVersao } from '@/componentes/RodapeVersao';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

/**
 * Moldura das telas de acesso (entrar, recuperar a senha): um cartão em duas partes sobre uma cena em tela cheia.
 * À esquerda o formulário, na superfície do tema (claro ou escuro); à direita a cena aparece sem cobertura.
 * A imagem é uma das cenas de `public/login/` (`obra`, `industria`, `comercio`, `agro`, `servicos` ou `padrao`): a escolhida em Configurações > Aparência ou,
 * no automático, a do ramo da empresa (CNAE do CNPJ). Enquanto a aparência não chega, vale a padrão; o véu, a borda e a legenda vêm dos tokens `login-*` (styles/tokens.css).
 */
export function PainelAcesso({
  titulo,
  descricao,
  children,
  className,
}: {
  titulo: string;
  descricao?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { data } = useQuery({ queryKey: ['aparencia'], queryFn: () => api<AparenciaPublica>('/aparencia'), staleTime: 5 * 60_000, retry: false });
  const cena = data?.fundoLoginEfetivo ?? 'padrao';
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden p-4 md:p-8">
      <img
        key={cena}
        src={`/login/${cena}.jpg`}
        alt=""
        aria-hidden
        className="acesso-cena absolute inset-0 -z-20 size-full object-cover object-[72%_center]"
      />
      <div className="absolute inset-0 -z-10 bg-login-veu" aria-hidden />

      <section
        className={cn(
          'acesso-cartao grid w-full max-w-[62rem] overflow-hidden rounded-xl border border-login-borda md:min-h-[34rem] md:grid-cols-[minmax(0,27rem)_1fr]',
          className,
        )}
      >
        <div className="flex flex-col gap-8 bg-card p-6 text-card-foreground md:p-10">
          <Marca className="h-7 self-start" />

          <div className="my-auto flex flex-col gap-6">
            <header className="flex flex-col gap-1.5">
              <h1 className="text-[1.75rem] leading-tight font-semibold">{titulo}</h1>
              {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
            </header>
            {children}
          </div>

          <RodapeVersao />
        </div>

        <div className="relative hidden md:block" aria-hidden>
          <p className="absolute bottom-6 left-6 max-w-[16rem] rounded-md bg-login-veu px-3 py-2 text-sm text-login-legenda">
            Estoque, orçamentos e contratos num só lugar.
          </p>
        </div>
      </section>
    </main>
  );
}
