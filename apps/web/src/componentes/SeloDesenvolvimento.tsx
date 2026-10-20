/** Aviso fixo de que esta é uma execução de desenvolvimento (só entra quando o front roda pelo Vite). */
export function SeloDesenvolvimento() {
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-2 left-2 z-[100] rounded-md bg-foreground px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-background opacity-80"
    >
      Desenvolvimento
    </div>
  );
}
