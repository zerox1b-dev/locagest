import { useSessao } from '@/lib/sessao';

export function Inicio() {
  const { usuario } = useSessao();
  const primeiroNome = usuario?.nome.split(' ')[0];

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-semibold tracking-tight">Olá, {primeiroNome}</h1>
      <p className="mt-2 text-muted-foreground">
        O sistema está pronto para o primeiro uso. Produtos, clientes, orçamentos e contratos
        aparecem aqui conforme forem ficando disponíveis.
      </p>
    </div>
  );
}
