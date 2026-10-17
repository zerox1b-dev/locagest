import {
  analisarModelo,
  campoDoModelo,
  salvarModeloSchema,
  type ModeloContratoDto,
  type PreviaModeloDto,
} from '@locagest/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bold, CircleCheck, Copy, Eye, EyeOff, FileDown, Heading1, Heading2, List, Loader2, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { MenuCampos, type ModoInsercao } from '@/componentes/modelos-contrato/MenuCampos';
import { MenuContextoEditor } from '@/componentes/modelos-contrato/MenuContextoEditor';
import { api, ApiError } from '@/lib/api';
import {
  alternarPrefixoDeLinha,
  envolverSelecao,
  inserirBloco,
  inserirNoCursor,
  limitesDaLinha,
  type Edicao,
} from '@/lib/editor-modelo';
import { teclasDoFormulario } from '@/lib/formulario';
import { plural } from '@/lib/formatar';
import { useAtraso } from '@/lib/hooks';
import { cn } from '@/lib/utils';

const CHAVE_PREVIA = 'locagest.modelo-previa-oculta';

/** A escolha (ocultar a pré-visualização) fica neste navegador; sem armazenamento, ela aparece. */
function lerPreviaVisivel(): boolean {
  try {
    return localStorage.getItem(CHAVE_PREVIA) !== '1';
  } catch {
    return true;
  }
}

export function EditorModelo() {
  const { id } = useParams();
  const { data, isPending, error } = useQuery({
    queryKey: ['modelo-contrato', id],
    queryFn: () => api<ModeloContratoDto>(`/modelos-contrato/${id}`),
    enabled: id !== undefined,
  });

  if (id === undefined) return <Editor />;
  if (isPending) return <Carregando />;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <Editor key={data.id} modelo={data} />;
}

function Editor({ modelo }: { modelo?: ModeloContratoDto }) {
  const editando = modelo !== undefined;
  // Último estado salvo: o que a tela compara para saber se há alteração e qual versão mostrar.
  const [base, setBase] = useState(modelo);
  const navegar = useNavigate();
  const qc = useQueryClient();

  const [nome, setNome] = useState(modelo?.nome ?? '');
  const [corpo, setCorpo] = useState(modelo?.corpo ?? '');
  const [ativo, setAtivo] = useState(modelo?.ativo ?? true);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [confirmarExclusao, setConfirmarExclusao] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [mostrarPrevia, setMostrarPrevia] = useState(lerPreviaVisivel);

  function alternarPrevia() {
    const novo = !mostrarPrevia;
    setMostrarPrevia(novo);
    try {
      localStorage.setItem(CHAVE_PREVIA, novo ? '0' : '1');
    } catch {
      // Sem armazenamento: vale só até recarregar a página.
    }
  }

  const area = useRef<HTMLTextAreaElement>(null);
  const [menuContexto, setMenuContexto] = useState<{ x: number; y: number } | null>(null);
  const selecaoPendente = useRef<[number, number] | null>(null);
  // Posição de rolagem da caixa de texto e da página antes da edição, para a inserção não tirar o usuário do lugar.
  const rolagemPendente = useRef<{ caixa: number; pagina: number } | null>(null);

  // Restaura a seleção depois que o React atualiza o texto (e depois que o menu devolve o foco ao botão).
  useLayoutEffect(() => {
    const pendente = selecaoPendente.current;
    if (!pendente || !area.current) return;
    selecaoPendente.current = null;
    const rolagem = rolagemPendente.current;
    rolagemPendente.current = null;
    const el = area.current;
    const restaurar = () => {
      el.focus({ preventScroll: true });
      el.setSelectionRange(pendente[0], pendente[1]);
      if (rolagem) {
        el.scrollTop = rolagem.caixa;
        window.scrollTo({ top: rolagem.pagina });
      }
    };
    restaurar();
    const temporizador = setTimeout(restaurar, 60);
    return () => clearTimeout(temporizador);
  }, [corpo]);

  const problemas = useMemo(() => analisarModelo(corpo).problemas, [corpo]);
  const alterado = !base ? nome !== '' || corpo !== '' : nome !== base.nome || corpo !== base.corpo || ativo !== base.ativo;

  useEffect(() => {
    if (!alterado) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [alterado]);

  // A prévia é o documento completo que o servidor monta (o mesmo que vira PDF).
  const corpoAtrasado = useAtraso(corpo, 600);
  const previa = useQuery({
    queryKey: ['previa-modelo', corpoAtrasado],
    queryFn: () => api<PreviaModeloDto>('/modelos-contrato/previa', { corpo: { corpo: corpoAtrasado } }),
    // Oculta, a prévia nem é pedida ao servidor.
    enabled: mostrarPrevia && corpoAtrasado.trim() !== '',
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });

  function aplicar(e: Edicao) {
    selecaoPendente.current = [e.inicio, e.fim];
    rolagemPendente.current = { caixa: area.current?.scrollTop ?? 0, pagina: window.scrollY };
    setCorpo(e.texto);
  }
  const selecao = (): [number, number] => {
    const el = area.current;
    return el ? [el.selectionStart, el.selectionEnd] : [corpo.length, corpo.length];
  };

  function inserirCampo(chave: string, modo: ModoInsercao) {
    const [ini, fim] = selecao();
    if (campoDoModelo(chave)?.bloco) return aplicar(inserirBloco(corpo, ini, fim, `{{${chave}}}`));
    if (modo === 'condicional') {
      return aplicar(inserirBloco(corpo, ini, fim, `{{#se ${chave}}}\nTexto que só aparece se houver valor: {{${chave}}}\n{{/se}}`));
    }
    aplicar(inserirNoCursor(corpo, ini, fim, `{{${chave}}}`));
  }

  async function editarTexto(acao: 'cortar' | 'copiar' | 'colar') {
    const [ini, fim] = selecao();
    try {
      if (acao === 'colar') {
        const texto = await navigator.clipboard.readText();
        if (texto) aplicar(inserirNoCursor(corpo, ini, fim, texto));
        return;
      }
      if (ini === fim) return;
      await navigator.clipboard.writeText(corpo.slice(ini, fim));
      if (acao === 'cortar') aplicar(inserirNoCursor(corpo, ini, fim, ''));
    } catch {
      toast.error('Não foi possível usar a área de transferência. Use Ctrl+C, Ctrl+X ou Ctrl+V.');
    }
  }

  function irParaLinha(linha: number) {
    const [ini, fim] = limitesDaLinha(corpo, linha);
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(ini, fim);
    // A caixa de texto não rola sozinha até a seleção: leva a linha para perto do topo.
    const alturaLinha = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.scrollTop = Math.max(0, (linha - 3) * alturaLinha);
  }

  const salvar = useMutation({
    mutationFn: (entrada: { nome: string; corpo: string; ativo: boolean }) =>
      editando
        ? api<ModeloContratoDto>(`/modelos-contrato/${modelo.id}`, { metodo: 'PUT', corpo: entrada })
        : api<ModeloContratoDto>('/modelos-contrato', { corpo: entrada }),
    onSuccess: (salvo) => {
      void qc.invalidateQueries({ queryKey: ['modelos-contrato'] });
      qc.setQueryData(['modelo-contrato', String(salvo.id)], salvo);
      toast.success(editando ? 'Modelo salvo.' : 'Modelo criado.');
      if (salvo.avisos > 0) {
        toast.warning(`O texto tem ${plural(salvo.avisos, 'aviso', 'avisos')}. Corrija antes de usar o modelo em um contrato.`);
      }
      if (editando) {
        setNome(salvo.nome);
        setCorpo(salvo.corpo);
        setAtivo(salvo.ativo);
        setBase(salvo);
      } else {
        void navegar(`/modelos-contrato/${salvo.id}`, { replace: true });
      }
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : '');
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const r = salvarModeloSchema.safeParse({ nome, corpo, ativo });
    if (!r.success) {
      const achados: Record<string, string> = {};
      for (const i of r.error.issues) achados[i.path.join('.')] ??= i.message;
      setCampos(achados);
      setErro('Confira os campos destacados.');
      return;
    }
    setCampos({});
    salvar.mutate(r.data);
  }

  const duplicar = useMutation({
    mutationFn: () => api<ModeloContratoDto>(`/modelos-contrato/${modelo!.id}/duplicar`, { metodo: 'POST', corpo: {} }),
    onSuccess: (copia) => {
      void qc.invalidateQueries({ queryKey: ['modelos-contrato'] });
      toast.success('Cópia criada. Você está editando a cópia.');
      void navegar(`/modelos-contrato/${copia.id}`);
    },
    onError: (e) => toast.error(e.message),
  });

  const excluir = useMutation({
    mutationFn: () => api(`/modelos-contrato/${modelo!.id}`, { metodo: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['modelos-contrato'] });
      toast.success('Modelo excluído.');
      void navegar('/modelos-contrato');
    },
    onError: (e) => {
      setConfirmarExclusao(false);
      toast.error(e.message);
    },
  });

  async function gerarPdfDeTeste() {
    setGerandoPdf(true);
    try {
      const res = await fetch('/api/modelos-contrato/previa-pdf', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ corpo }),
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const dados = (await res.json().catch(() => null)) as { erro?: string } | null;
        throw new Error(dados?.erro ?? 'Não foi possível gerar o PDF de teste.');
      }
      const url = URL.createObjectURL(await res.blob());
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar o PDF de teste.');
    } finally {
      setGerandoPdf(false);
    }
  }

  const formatar = (f: () => Edicao) => aplicar(f());

  return (
    <div>
      <Link to="/modelos-contrato" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Modelos de contrato
      </Link>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[1.75rem] leading-tight font-semibold">{editando ? 'Editar modelo' : 'Novo modelo'}</h1>
          {base?.padrao && <Badge variant="outline">Padrão</Badge>}
          {base && <Badge variant="outline" className="tabular-nums">Versão {base.versao}</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={gerandoPdf || corpo.trim() === ''} onClick={() => void gerarPdfDeTeste()}>
            {gerandoPdf ? <Loader2 className="animate-spin" /> : <FileDown />}
            PDF de teste
          </Button>
          {editando && (
            <Button type="button" variant="outline" disabled={duplicar.isPending || alterado} title={alterado ? 'Salve as alterações antes de duplicar.' : undefined} onClick={() => duplicar.mutate()}>
              {duplicar.isPending ? <Loader2 className="animate-spin" /> : <Copy />}
              Duplicar
            </Button>
          )}
          {editando && !base?.padrao && (
            <Button type="button" variant="destructive" onClick={() => setConfirmarExclusao(true)}>
              <Trash2 />
              Excluir
            </Button>
          )}
        </div>
      </div>

      <form
        onSubmit={enviar}
        onKeyDown={(e) => teclasDoFormulario(e, !salvar.isPending && (!editando || alterado))}
        noValidate
        className="space-y-5"
      >
        <div className={cn('grid items-start gap-5', mostrarPrevia && 'xl:grid-cols-2')}>
          <Card className="overflow-visible">
            <CardHeader>
              <CardTitle>Texto do modelo</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
                  <Campo id="nome" rotulo="Nome do modelo" erro={campos.nome}>
                    <Input id="nome" autoFocus={!editando} value={nome} onChange={(e) => setNome(e.target.value)} aria-invalid={!!campos.nome} />
                  </Campo>
                  <div className="flex h-8 items-center gap-2">
                    <Switch id="ativo" checked={ativo} onCheckedChange={setAtivo} />
                    <Label htmlFor="ativo" className="text-sm font-medium">
                      Ativo
                    </Label>
                  </div>
                </div>

                <div>
                  <div className="sticky top-0 z-10 mb-2 flex flex-wrap items-center gap-1.5 bg-card py-1.5" role="toolbar" aria-label="Formatação do texto">
                    <MenuCampos aoEscolher={inserirCampo} />
                    <span className="mx-1 h-5 w-px bg-border" aria-hidden />
                    <Button type="button" variant="ghost" size="icon" aria-label="Título do documento" title="Título do documento" onClick={() => formatar(() => alternarPrefixoDeLinha(corpo, ...selecao(), '# '))}>
                      <Heading1 />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="Título de cláusula" title="Título de cláusula" onClick={() => formatar(() => alternarPrefixoDeLinha(corpo, ...selecao(), '## '))}>
                      <Heading2 />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="Lista" title="Lista" onClick={() => formatar(() => alternarPrefixoDeLinha(corpo, ...selecao(), '- '))}>
                      <List />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label="Negrito" title="Negrito" onClick={() => formatar(() => envolverSelecao(corpo, ...selecao(), '**', 'texto'))}>
                      <Bold />
                    </Button>
                    {!mostrarPrevia && (
                      <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={alternarPrevia}>
                        <Eye />
                        Mostrar pré-visualização
                      </Button>
                    )}
                  </div>
                  <Textarea
                    ref={area}
                    id="corpo"
                    aria-label="Texto do modelo"
                    aria-invalid={!!campos.corpo}
                    rows={26}
                    spellCheck
                    className="min-h-[28rem] resize-y font-mono text-[13px] leading-relaxed"
                    value={corpo}
                    onChange={(e) => setCorpo(e.target.value)}
                    onContextMenu={(e) => {
                      // Shift + botão direito mantém o menu normal do navegador.
                      if (e.shiftKey) return;
                      e.preventDefault();
                      setMenuContexto({ x: e.clientX, y: e.clientY });
                    }}
                  />
                  {menuContexto && (
                    <MenuContextoEditor
                      x={menuContexto.x}
                      y={menuContexto.y}
                      aoEscolherCampo={inserirCampo}
                      aoEditar={(acao) => void editarTexto(acao)}
                      aoFechar={() => setMenuContexto(null)}
                    />
                  )}
                  {campos.corpo && <FieldError>{campos.corpo}</FieldError>}
                </div>

                <div aria-live="polite">
                  {problemas.length === 0 ? (
                    <p className="flex items-center gap-1.5 text-sm text-success">
                      <CircleCheck className="size-4" aria-hidden />
                      Nenhum problema encontrado no texto.
                    </p>
                  ) : (
                    <div className="rounded-md border border-warning/40 bg-warning-soft p-3">
                      <p className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-warning">
                        <TriangleAlert className="size-4" aria-hidden />
                        {plural(problemas.length, 'aviso', 'avisos')} no texto
                      </p>
                      <ul className="space-y-1 text-sm">
                        {problemas.map((p, i) => (
                          <li key={`${p.linha}-${i}`}>
                            <button type="button" className="text-left hover:underline focus-visible:underline focus-visible:outline-none" onClick={() => irParaLinha(p.linha)}>
                              <span className="font-medium tabular-nums">Linha {p.linha}:</span> {p.mensagem}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <details className="rounded-md border px-3 py-2 text-sm">
                  <summary className="cursor-pointer font-medium">Como escrever o modelo</summary>
                  <ul className="mt-2 space-y-1 text-muted-foreground">
                    <li>
                      <code className="font-mono"># Título</code> no início de uma linha: título do documento, centralizado.
                    </li>
                    <li>
                      <code className="font-mono">## Cláusula 1ª</code>: título de cláusula.
                    </li>
                    <li>
                      <code className="font-mono">- item</code>: lista. <code className="font-mono">**texto**</code>: negrito.
                    </li>
                    <li>Uma linha em branco separa os parágrafos.</li>
                    <li>
                      Use o botão <strong>Inserir campo</strong> (ou clique com o botão direito no texto, perto de onde quer o campo) para colocar dados do cliente, da empresa e do contrato. Os blocos prontos (tabela de equipamentos e assinaturas) ficam sozinhos em uma linha.
                    </li>
                    <li>
                      <code className="font-mono">{'{{#se contrato.caucao}}'} ... {'{{/se}}'}</code>: o trecho só aparece quando o campo tem valor.
                    </li>
                  </ul>
                </details>
              </FieldGroup>
            </CardContent>
          </Card>

          {mostrarPrevia && (
            <Card className="xl:sticky xl:top-4">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  <span className="flex items-baseline gap-2">
                    Pré-visualização
                    <span className="text-xs font-normal text-muted-foreground">Dados fictícios</span>
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={alternarPrevia}>
                    <EyeOff />
                    Ocultar
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {corpo.trim() === '' ? (
                  <p className="py-16 text-center text-sm text-muted-foreground">Escreva o texto do modelo para ver como o contrato fica.</p>
                ) : previa.isPending ? (
                  <Carregando />
                ) : previa.error ? (
                  <p role="alert" className="text-sm text-destructive">{previa.error.message}</p>
                ) : (
                  <iframe
                    title="Pré-visualização do contrato"
                    sandbox=""
                    srcDoc={previa.data.html}
                    className="h-[70vh] w-full rounded-md border bg-muted"
                  />
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <BarraSalvar erro={erro} alterado={alterado}>
          <Button type="button" variant="outline" render={<Link to="/modelos-contrato" />} nativeButton={false}>
            {alterado ? 'Descartar e sair' : 'Voltar'}
          </Button>
          <Button type="submit" disabled={salvar.isPending || (editando && !alterado)}>
            {salvar.isPending && <Loader2 className="animate-spin" />}
            {editando ? 'Salvar alterações' : 'Criar modelo'}
          </Button>
        </BarraSalvar>
      </form>

      <Confirmar
        aberto={confirmarExclusao}
        titulo="Excluir este modelo?"
        descricao={`O modelo "${base?.nome ?? ''}" será excluído de vez. Contratos já gerados não mudam. Se só quiser parar de usá-lo, desative em vez de excluir.`}
        rotuloConfirmar="Excluir modelo"
        enviando={excluir.isPending}
        aoConfirmar={() => excluir.mutate()}
        aoFechar={() => setConfirmarExclusao(false)}
      />
    </div>
  );
}
