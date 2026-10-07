import {
  criarProdutoSchema,
  editarProdutoSchema,
  PERIODOS,
  ROTULO_PERIODO,
  type Controle,
  type Periodo,
  type ProdutoDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ImagePlus, Loader2, Tags, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { CampoDinheiro } from '@/componentes/CampoDinheiro';
import { Carregando } from '@/componentes/Carregando';
import { Seletor } from '@/componentes/Seletor';
import { GerenciarCategorias } from '@/componentes/produtos/Categorias';
import { api, ApiError } from '@/lib/api';
import { useCategorias } from '@/lib/categorias';
import { useAtraso } from '@/lib/hooks';
import { teclasDoFormulario } from '@/lib/formulario';

const SEM_CATEGORIA = 'nenhuma';
const FOTO_MAXIMO = 5 * 1024 * 1024;
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];

export function FormProduto() {
  const { id } = useParams();
  const { data, isPending, error } = useQuery({
    queryKey: ['produto', id],
    queryFn: () => api<ProdutoDto>(`/produtos/${id}`),
    enabled: id !== undefined,
  });

  if (id === undefined) return <Formulario />;
  if (isPending) return <Carregando />;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <Formulario key={data.id} produto={data} />;
}

function Formulario({ produto }: { produto?: ProdutoDto }) {
  const editando = produto !== undefined;
  const navegar = useNavigate();
  const qc = useQueryClient();
  const { data: categorias } = useCategorias();

  const [nome, setNome] = useState(produto?.nome ?? '');
  const [categoria, setCategoria] = useState(produto?.categoriaId ? String(produto.categoriaId) : SEM_CATEGORIA);
  const [descricao, setDescricao] = useState(produto?.descricao ?? '');
  const [observacoes, setObservacoes] = useState(produto?.observacoes ?? '');
  const [prefixo, setPrefixo] = useState(produto?.prefixo ?? '');
  const [prefixoManual, setPrefixoManual] = useState(editando);
  const [controle, setControle] = useState<Controle>(produto?.controle ?? 'unidade');
  const [patrimoniado, setPatrimoniado] = useState(produto?.patrimoniado ?? false);
  const [quantidade, setQuantidade] = useState(String(produto?.quantidadeTotal ?? 0));
  const [precos, setPrecos] = useState<Record<Periodo, number | null>>(
    produto?.precos ?? { diaria: null, semanal: null, mensal: null },
  );
  const [ativo, setAtivo] = useState(produto?.ativo ?? true);
  const [foto, setFoto] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [removerFoto, setRemoverFoto] = useState(false);
  const [erroFoto, setErroFoto] = useState('');
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [categoriasAbertas, setCategoriasAbertas] = useState(false);
  const entradaFoto = useRef<HTMLInputElement>(null);

  // Produto novo: o prefixo acompanha o nome até a pessoa mexer nele.
  const nomeAtrasado = useAtraso(nome, 400);
  useEffect(() => {
    if (editando || prefixoManual) return;
    if (nomeAtrasado.trim().length < 2) {
      setPrefixo('');
      return;
    }
    let cancelado = false;
    api<{ prefixo: string }>(`/produtos/sugerir-prefixo?${new URLSearchParams({ nome: nomeAtrasado })}`)
      .then((r) => !cancelado && setPrefixo(r.prefixo))
      .catch(() => undefined);
    return () => {
      cancelado = true;
    };
  }, [nomeAtrasado, editando, prefixoManual]);

  useEffect(() => {
    if (!foto) return setPrevia(null);
    const url = URL.createObjectURL(foto);
    setPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  const montarCorpo = () => ({
    nome,
    categoriaId: categoria === SEM_CATEGORIA ? null : Number(categoria),
    descricao,
    observacoes,
    prefixo,
    precos,
    ativo,
    patrimoniado: controle === 'unidade' && patrimoniado,
    quantidadeTotal: controle === 'quantidade' ? Number(quantidade || 0) : 0,
  });

  const salvar = useMutation({
    mutationFn: async () => {
      const base = montarCorpo();
      const salvo = editando
        ? await api<ProdutoDto>(`/produtos/${produto.id}`, { metodo: 'PUT', corpo: base })
        : await api<ProdutoDto>('/produtos', { corpo: { ...base, controle } });

      // A foto vai separada; se ela falhar, o produto já está salvo e a pessoa é avisada.
      try {
        if (foto) {
          const r = await fetch(`/api/produtos/${salvo.id}/foto`, {
            method: 'PUT',
            headers: { 'content-type': foto.type },
            body: foto,
            credentials: 'same-origin',
          });
          if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { erro?: string } | null)?.erro);
        } else if (removerFoto && produto?.temFoto) {
          await api(`/produtos/${salvo.id}/foto`, { metodo: 'DELETE' });
        }
      } catch (e) {
        toast.error(`Produto salvo, mas a foto não foi enviada${e instanceof Error && e.message ? `: ${e.message}` : '.'}`);
      }
      return salvo;
    },
    onSuccess: (salvo) => {
      void qc.invalidateQueries({ queryKey: ['produtos'] });
      void qc.invalidateQueries({ queryKey: ['produto', String(salvo.id)] });
      void qc.invalidateQueries({ queryKey: ['categorias'] });
      toast.success(editando ? 'Produto atualizado.' : 'Produto cadastrado.');
      void navegar(`/produtos/${salvo.id}`);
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
    const rascunho = montarCorpo();
    const r = editando ? editarProdutoSchema.safeParse(rascunho) : criarProdutoSchema.safeParse({ ...rascunho, controle });
    if (!r.success) {
      const problemas: Record<string, string> = {};
      for (const i of r.error.issues) problemas[i.path.join('.')] ??= i.message;
      setCampos(problemas);
      setErro('Confira os campos destacados.');
      return;
    }
    setCampos({});
    salvar.mutate();
  }

  function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!TIPOS_FOTO.includes(arquivo.type)) return setErroFoto('Use uma imagem JPG, PNG ou WebP.');
    if (arquivo.size > FOTO_MAXIMO) return setErroFoto('A imagem passa de 5 MB.');
    setErroFoto('');
    setRemoverFoto(false);
    setFoto(arquivo);
  }

  const fotoAtual =
    previa ??
    (editando && produto.temFoto && !removerFoto ? `/api/produtos/${produto.id}/foto?v=${encodeURIComponent(produto.atualizadoEm)}` : null);
  const prefixoTravado = editando && produto.prefixoTravado;
  const exemplo = `${prefixo || 'NOT'}01`;

  return (
    <div>
      <Link
        to={editando ? `/produtos/${produto.id}` : '/produtos'}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {editando ? produto.nome : 'Produtos'}
      </Link>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{editando ? 'Editar produto' : 'Novo produto'}</h1>

      <form onSubmit={enviar} onKeyDown={(e) => teclasDoFormulario(e, !salvar.isPending)} noValidate className="space-y-5">
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Identificação</CardTitle>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Campo id="nome" rotulo="Nome" erro={campos.nome}>
                    <Input id="nome" autoFocus={!editando} value={nome} onChange={(e) => setNome(e.target.value)} aria-invalid={!!campos.nome} />
                  </Campo>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo id="categoria" rotulo="Categoria" erro={campos.categoriaId}>
                      <div className="flex gap-2">
                        <Seletor
                          id="categoria"
                          valor={categoria}
                          aoMudar={setCategoria}
                          opcoes={[
                            { value: SEM_CATEGORIA, label: 'Sem categoria' },
                            ...(categorias ?? []).map((c) => ({ value: String(c.id), label: c.nome })),
                          ]}
                        />
                        <Button type="button" variant="outline" size="icon" aria-label="Gerenciar categorias" title="Gerenciar categorias" onClick={() => setCategoriasAbertas(true)}>
                          <Tags />
                        </Button>
                      </div>
                    </Campo>
                    <Campo
                      id="prefixo"
                      rotulo="Prefixo do código"
                      erro={campos.prefixo}
                      dica={
                        prefixoTravado
                          ? 'Não muda depois que existem unidades.'
                          : controle === 'unidade'
                            ? `Cada unidade vira ${exemplo}, ${prefixo || 'NOT'}02...`
                            : 'Código interno do produto, só para busca.'
                      }
                    >
                      <Input
                        id="prefixo"
                        className="font-mono uppercase"
                        maxLength={5}
                        value={prefixo}
                        disabled={prefixoTravado}
                        onChange={(e) => {
                          setPrefixo(e.target.value.toUpperCase());
                          setPrefixoManual(true);
                        }}
                        aria-invalid={!!campos.prefixo}
                      />
                    </Campo>
                  </div>
                  <Campo id="descricao" rotulo="Descrição" erro={campos.descricao}>
                    <Textarea id="descricao" rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} aria-invalid={!!campos.descricao} />
                  </Campo>
                </FieldGroup>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Controle do estoque</CardTitle>
                <CardDescription>
                  {editando ? 'O tipo de controle não muda depois do cadastro.' : 'Como o sistema acompanha este produto. Não muda depois do cadastro.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <RadioGroup
                    value={controle}
                    onValueChange={(v) => setControle(v as Controle)}
                    disabled={editando}
                    className="grid gap-3 sm:grid-cols-2"
                    aria-label="Tipo de controle"
                  >
                    {(
                      [
                        ['unidade', 'Por unidade', 'Cada item físico tem código próprio (NOT01, NOT02...) e estado: ativo, manutenção ou baixa.'],
                        ['quantidade', 'Por quantidade', 'Só a quantidade total em estoque, com lançamentos de manutenção e baixa.'],
                      ] as const
                    ).map(([valor, titulo, texto]) => (
                      <Label
                        key={valor}
                        htmlFor={`controle-${valor}`}
                        className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[[data-checked]]:border-primary has-[[data-checked]]:bg-accent has-[[data-disabled]]:cursor-default"
                      >
                        <RadioGroupItem id={`controle-${valor}`} value={valor} className="mt-0.5" />
                        <span className="block">
                          <span className="block text-sm font-medium">{titulo}</span>
                          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{texto}</span>
                        </span>
                      </Label>
                    ))}
                  </RadioGroup>

                  {controle === 'unidade' ? (
                    <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
                      <div>
                        <Label htmlFor="patrimoniado" className="text-sm font-medium">
                          Produto patrimoniado
                        </Label>
                        <p className="text-xs text-muted-foreground">
                          O número de patrimônio da empresa passa a ser obrigatório em cada unidade e vai para o contrato.
                        </p>
                        {campos.patrimoniado && <FieldError>{campos.patrimoniado}</FieldError>}
                      </div>
                      <Switch id="patrimoniado" checked={patrimoniado} onCheckedChange={setPatrimoniado} />
                    </div>
                  ) : (
                    <Campo id="quantidade" rotulo="Quantidade total em estoque" erro={campos.quantidadeTotal} dica="Quanto a empresa tem no total. Manutenção e baixa são lançadas depois.">
                      <Input
                        id="quantidade"
                        type="number"
                        min={0}
                        inputMode="numeric"
                        className="max-w-40 tabular-nums"
                        value={quantidade}
                        onChange={(e) => setQuantidade(e.target.value)}
                        aria-invalid={!!campos.quantidadeTotal}
                      />
                    </Campo>
                  )}
                </FieldGroup>
              </CardContent>
            </Card>

          </div>
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Preços</CardTitle>
                <CardDescription>
                  Opcionais. É a tabela base do produto: no orçamento e no contrato ela é copiada e pode ser ajustada só para aquele documento.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-3">
                  {PERIODOS.map((p) => (
                    <Campo key={p} id={`preco-${p}`} rotulo={ROTULO_PERIODO[p]} erro={campos[`precos.${p}`]}>
                      <CampoDinheiro
                        id={`preco-${p}`}
                        valor={precos[p]}
                        aoMudar={(v) => setPrecos((atual) => ({ ...atual, [p]: v }))}
                        invalido={!!campos[`precos.${p}`]}
                      />
                    </Campo>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Foto e observações</CardTitle>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <div className="flex items-center gap-4">
                    <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted text-muted-foreground">
                      {fotoAtual ? <img src={fotoAtual} alt="Foto do produto" className="size-full object-cover" /> : <ImagePlus className="size-6" aria-hidden />}
                    </div>
                    <div>
                      <input
                        ref={entradaFoto}
                        type="file"
                        accept={TIPOS_FOTO.join(',')}
                        className="sr-only"
                        aria-label="Escolher foto do produto"
                        onChange={(e) => {
                          escolherFoto(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => entradaFoto.current?.click()}>
                          <ImagePlus />
                          {fotoAtual ? 'Trocar foto' : 'Escolher foto'}
                        </Button>
                        {fotoAtual && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setFoto(null);
                              setRemoverFoto(true);
                            }}
                          >
                            <Trash2 />
                            Remover
                          </Button>
                        )}
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">JPG, PNG ou WebP, até 5 MB. Opcional.</p>
                      {erroFoto && <FieldError>{erroFoto}</FieldError>}
                    </div>
                  </div>
                  <Campo id="observacoes" rotulo="Observações" erro={campos.observacoes} dica="Anotações internas; não aparecem no orçamento nem no contrato.">
                    <Textarea id="observacoes" rows={3} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} aria-invalid={!!campos.observacoes} />
                  </Campo>
                  <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
                    <div>
                      <Label htmlFor="ativo" className="text-sm font-medium">
                        Produto ativo
                      </Label>
                      <p className="text-xs text-muted-foreground">Inativo não aparece em orçamento novo, mas mantém o histórico.</p>
                    </div>
                    <Switch id="ativo" checked={ativo} onCheckedChange={setAtivo} />
                  </div>
                </FieldGroup>
              </CardContent>
            </Card>

          </div>
        </div>
        <BarraSalvar erro={erro}>
          <Button type="button" variant="outline" render={<Link to={editando ? `/produtos/${produto.id}` : '/produtos'} />} nativeButton={false}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvar.isPending}>
            {salvar.isPending && <Loader2 className="animate-spin" />}
            {editando ? 'Salvar alterações' : 'Cadastrar produto'}
          </Button>
        </BarraSalvar>
      </form>

      <GerenciarCategorias aberto={categoriasAbertas} aoFechar={() => setCategoriasAbertas(false)} />
    </div>
  );
}
