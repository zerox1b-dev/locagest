import { CAMPOS_MODELO, GRUPOS_CAMPOS, MANUAL_EDITOR, NOME_ARQUIVO_MANUAL_EDITOR, type SecaoManual } from '@locagest/shared';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

function Secao({ s }: { s: SecaoManual }) {
  return (
    <section aria-labelledby={`manual-${s.id}`} className="space-y-2">
      <h3 id={`manual-${s.id}`} className="text-base font-semibold">
        {s.titulo}
      </h3>
      {s.paragrafos?.map((p) => (
        <p key={p} className="text-sm">
          {p}
        </p>
      ))}
      {s.itens && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {s.itens.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}
      {s.exemplos?.map((e) => (
        <figure key={e.legenda}>
          <figcaption className="mb-1 text-xs text-muted-foreground">{e.legenda}</figcaption>
          <pre className="overflow-x-auto rounded-md border-l-2 border-primary bg-muted px-3 py-2 font-mono text-xs whitespace-pre-wrap">{e.codigo}</pre>
        </figure>
      ))}
    </section>
  );
}

/** Configurações > Ajuda: o manual do editor de modelos para ler na tela ou baixar em PDF (mesmo texto, de `MANUAL_EDITOR`). */
export function Ajuda() {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>{MANUAL_EDITOR.titulo}</CardTitle>
          <p className="text-sm text-muted-foreground">{MANUAL_EDITOR.introducao}</p>
        </div>
        <Button variant="outline" render={<a href={`/api/ajuda/manual-editor.pdf`} download={NOME_ARQUIVO_MANUAL_EDITOR} />} nativeButton={false}>
          <Download />
          Baixar PDF
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        {MANUAL_EDITOR.antes.map((s) => (
          <Secao key={s.id} s={s} />
        ))}

        <section aria-labelledby="manual-campos" className="space-y-3">
          <h3 id="manual-campos" className="text-base font-semibold">
            Lista de campos
          </h3>
          <p className="text-sm">Estes são todos os campos que o editor reconhece. Escreva o nome exatamente como aparece.</p>
          {GRUPOS_CAMPOS.map((grupo) => (
            <div key={grupo}>
              <h4 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{grupo}</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-1.5 pr-3 font-medium">Campo</th>
                      <th className="py-1.5 pr-3 font-medium">O que é</th>
                      <th className="py-1.5 font-medium">Exemplo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {CAMPOS_MODELO.filter((c) => c.grupo === grupo).map((c) => (
                      <tr key={c.chave}>
                        <td className="py-1.5 pr-3 align-top font-mono text-xs whitespace-nowrap text-primary">{`{{${c.chave}}}`}</td>
                        <td className="py-1.5 pr-3 align-top">{c.rotulo}</td>
                        <td className="py-1.5 align-top text-muted-foreground">{c.bloco ? 'Bloco pronto' : c.exemplo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </section>

        {MANUAL_EDITOR.depois.map((s) => (
          <Secao key={s.id} s={s} />
        ))}
      </CardContent>
    </Card>
  );
}
