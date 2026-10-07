import {
  criarClienteSchema,
  editarClienteSchema,
  formatarDocumento,
  mascararCepDigitado,
  mascararDocumentoDigitado,
  mascararTelefoneDigitado,
  normalizarDocumento,
  ROTULO_DOCUMENTO,
  ROTULO_TIPO_CLIENTE,
  TIPOS_CLIENTE,
  UFS,
  validarDocumento,
  type ClienteDto,
  type ClienteResumoDto,
  type ConsultaCnpjDto,
  type ConsultaCnpjInput,
  type TipoCliente,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Building2, CheckCircle2, Loader2, Plus, RefreshCw, Trash2, User } from 'lucide-react';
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
import { Campo } from '@/componentes/Campo';
import { CampoMascarado } from '@/componentes/CampoMascarado';
import { Carregando } from '@/componentes/Carregando';
import { Seletor } from '@/componentes/Seletor';
import { api, ApiError } from '@/lib/api';
import { useBuscaCep } from '@/lib/cep';
import { formatarDataHora } from '@/lib/formatar';

const SEM_UF = 'sem';

interface ContatoForm {
  chave: number;
  nome: string;
  cargo: string;
  telefone: string;
  email: string;
}

interface EnderecoForm {
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

const ENDERECO_EM_BRANCO: EnderecoForm = { cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

type EstadoConsulta =
  | { situacao: 'parado' }
  | { situacao: 'consultando' }
  | { situacao: 'ok'; em: string }
  | { situacao: 'erro'; mensagem: string };

export function FormCliente() {
  const { id } = useParams();
  const { data, isPending, error } = useQuery({
    queryKey: ['cliente', id],
    queryFn: () => api<ClienteDto>(`/clientes/${id}`),
    enabled: id !== undefined,
  });

  if (id === undefined) return <Formulario />;
  if (isPending) return <Carregando />;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <Formulario key={data.id} cliente={data} />;
}

function Formulario({ cliente }: { cliente?: ClienteDto }) {
  const editando = cliente !== undefined;
  const navegar = useNavigate();
  const qc = useQueryClient();
  const proximaChave = useRef(1);

  const [tipo, setTipo] = useState<TipoCliente>(cliente?.tipo ?? 'PF');
  const [documento, setDocumento] = useState(cliente ? formatarDocumento(cliente.documento) : '');
  const [nome, setNome] = useState(cliente?.nome ?? '');
  const [nomeFantasia, setNomeFantasia] = useState(cliente?.nomeFantasia ?? '');
  const [rg, setRg] = useState(cliente?.rg ?? '');
  const [email, setEmail] = useState(cliente?.email ?? '');
  const [telefone, setTelefone] = useState(cliente?.telefone ? mascararTelefoneDigitado(cliente.telefone) : '');
  const [endereco, setEndereco] = useState<EnderecoForm>(
    cliente
      ? {
          cep: cliente.endereco.cep ? mascararCepDigitado(cliente.endereco.cep) : '',
          logradouro: cliente.endereco.logradouro ?? '',
          numero: cliente.endereco.numero ?? '',
          complemento: cliente.endereco.complemento ?? '',
          bairro: cliente.endereco.bairro ?? '',
          cidade: cliente.endereco.cidade ?? '',
          uf: cliente.endereco.uf ?? '',
        }
      : ENDERECO_EM_BRANCO,
  );
  const [contatos, setContatos] = useState<ContatoForm[]>(
    (cliente?.contatos ?? []).map((c) => ({
      chave: proximaChave.current++,
      nome: c.nome,
      cargo: c.cargo ?? '',
      telefone: c.telefone ? mascararTelefoneDigitado(c.telefone) : '',
      email: c.email ?? '',
    })),
  );
  const [observacoes, setObservacoes] = useState(cliente?.observacoes ?? '');
  const [ativo, setAtivo] = useState(cliente?.ativo ?? true);
  // Dados da Receita trazidos agora; ficam só até salvar. Os já salvos aparecem no detalhe.
  const [consulta, setConsulta] = useState<ConsultaCnpjInput | null>(null);
  const [estadoConsulta, setEstadoConsulta] = useState<EstadoConsulta>({ situacao: 'parado' });
  const [existente, setExistente] = useState<ClienteResumoDto | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const docNormalizado = normalizarDocumento(documento);
  const docCompleto = docNormalizado.length === (tipo === 'PF' ? 11 : 14);
  const docValido = docCompleto && validarDocumento(tipo, docNormalizado);

  function trocarTipo(novo: TipoCliente) {
    setTipo(novo);
    setDocumento('');
    setExistente(null);
    setConsulta(null);
    setEstadoConsulta({ situacao: 'parado' });
    setCampos({});
    if (novo === 'PJ') setRg('');
  }

  // Documento completo e válido: avisa se já existe cadastro com ele.
  useEffect(() => {
    if (!docValido) return setExistente(null);
    if (editando && docNormalizado === cliente.documento) return setExistente(null);
    let cancelado = false;
    api<ClienteResumoDto>(`/clientes/documento/${docNormalizado}`)
      .then((c) => !cancelado && setExistente(c))
      .catch(() => !cancelado && setExistente(null));
    return () => {
      cancelado = true;
    };
  }, [docValido, docNormalizado, editando, cliente?.documento]);

  async function consultarReceita(preencherSempre: boolean) {
    setEstadoConsulta({ situacao: 'consultando' });
    try {
      const d = await api<ConsultaCnpjDto>(`/clientes/consulta-cnpj/${docNormalizado}`);
      if (d.clienteExistenteId !== null && d.clienteExistenteId !== cliente?.id) {
        setEstadoConsulta({ situacao: 'parado' });
        return;
      }
      if (preencherSempre || nome.trim() === '') {
        setNome(d.nome);
        setNomeFantasia(d.nomeFantasia ?? '');
        setEmail(d.email ?? '');
        setTelefone(d.telefone ? mascararTelefoneDigitado(d.telefone) : '');
        setEndereco({
          cep: d.endereco.cep ? mascararCepDigitado(d.endereco.cep) : '',
          logradouro: d.endereco.logradouro ?? '',
          numero: d.endereco.numero ?? '',
          complemento: d.endereco.complemento ?? '',
          bairro: d.endereco.bairro ?? '',
          cidade: d.endereco.cidade ?? '',
          uf: d.endereco.uf ?? '',
        });
      }
      setConsulta({
        situacaoCadastral: d.situacaoCadastral,
        cnae: d.cnae,
        naturezaJuridica: d.naturezaJuridica,
        porte: d.porte,
        abertura: d.abertura,
        socios: d.socios,
      });
      setEstadoConsulta({ situacao: 'ok', em: new Date().toISOString() });
    } catch (e) {
      setEstadoConsulta({
        situacao: 'erro',
        mensagem: e instanceof ApiError ? e.message : 'Não foi possível consultar agora. Preencha os dados manualmente.',
      });
    }
  }

  // Cliente novo: ao completar um CNPJ válido, os dados da empresa vêm sozinhos.
  const consultaAutomatica = useRef<string | null>(null);
  useEffect(() => {
    if (editando || tipo !== 'PJ' || !docValido || existente) return;
    if (consultaAutomatica.current === docNormalizado) return;
    consultaAutomatica.current = docNormalizado;
    void consultarReceita(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docValido, docNormalizado, tipo, editando, existente]);

  const montarCorpo = () => ({
    tipo,
    documento,
    nome,
    nomeFantasia,
    rg: tipo === 'PF' ? rg : '',
    email,
    telefone,
    endereco,
    contatos: contatos.map(({ chave: _chave, ...c }) => c),
    observacoes,
    ativo,
    consultaCnpj: tipo === 'PJ' ? consulta : null,
  });

  const salvar = useMutation({
    mutationFn: (corpo: unknown) =>
      editando ? api<ClienteDto>(`/clientes/${cliente.id}`, { metodo: 'PUT', corpo }) : api<ClienteDto>('/clientes', { corpo }),
    onSuccess: (salvo) => {
      void qc.invalidateQueries({ queryKey: ['clientes'] });
      void qc.invalidateQueries({ queryKey: ['cliente', String(salvo.id)] });
      toast.success(editando ? 'Cliente atualizado.' : 'Cliente cadastrado.');
      void navegar(`/clientes/${salvo.id}`);
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : mensagemGeral(e.campos));
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    const rascunho = montarCorpo();
    const r = editando ? editarClienteSchema.safeParse(rascunho) : criarClienteSchema.safeParse(rascunho);
    const problemas: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) problemas[i.path.join('.')] ??= i.message;
    if (editando && !validarDocumento(tipo, docNormalizado)) {
      problemas.documento = tipo === 'PF' ? 'CPF inválido. Confira os dígitos.' : 'CNPJ inválido. Confira os dígitos.';
    }
    if (existente) problemas.documento = `Esse ${ROTULO_DOCUMENTO[tipo]} já está cadastrado.`;
    if (Object.keys(problemas).length > 0) {
      setCampos(problemas);
      setErro(mensagemGeral(problemas));
      return;
    }
    setCampos({});
    salvar.mutate(rascunho);
  }

  const mudarEndereco = (campo: keyof EnderecoForm, valor: string) => setEndereco((e) => ({ ...e, [campo]: valor }));

  // Digitou o CEP: o endereço vem sozinho e o cursor vai para o número (ou para a rua, se o CEP não traz).
  const buscaCep = useBuscaCep((e) => {
    setEndereco((atual) => ({
      ...atual,
      logradouro: e.logradouro ?? '',
      bairro: e.bairro ?? '',
      cidade: e.cidade ?? '',
      uf: e.uf ?? '',
    }));
    setCampos((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !k.startsWith('endereco.'))));
    requestAnimationFrame(() => document.getElementById(e.logradouro ? 'numero' : 'logradouro')?.focus());
  });
  const mudarContato = (chave: number, campo: keyof Omit<ContatoForm, 'chave'>, valor: string) =>
    setContatos((lista) => lista.map((c) => (c.chave === chave ? { ...c, [campo]: valor } : c)));
  const rotuloDoc = ROTULO_DOCUMENTO[tipo];
  const erroDoc = campos.documento ?? (docCompleto && !docValido ? `${rotuloDoc} inválido. Confira os dígitos.` : undefined);

  return (
    <div>
      <Link
        to={editando ? `/clientes/${cliente.id}` : '/clientes'}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {editando ? cliente.nome : 'Clientes'}
      </Link>
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">{editando ? 'Editar cliente' : 'Novo cliente'}</h1>

      <form onSubmit={enviar} noValidate className="space-y-5">
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Identificação</CardTitle>
                {!editando && (
                  <CardDescription>
                    {tipo === 'PJ'
                      ? 'Digite o CNPJ: nome, endereço e demais dados da empresa vêm da Receita Federal.'
                      : 'Digite o CPF. Não há consulta pública para pessoa física, então o resto é preenchido aqui.'}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <RadioGroup
                    value={tipo}
                    onValueChange={(v) => trocarTipo(v as TipoCliente)}
                    disabled={editando}
                    className="grid gap-3 sm:grid-cols-2"
                    aria-label="Tipo de cliente"
                  >
                    {TIPOS_CLIENTE.map((t) => {
                      const Icone = t === 'PJ' ? Building2 : User;
                      return (
                        <Label
                          key={t}
                          htmlFor={`tipo-${t}`}
                          className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-[[data-checked]]:border-primary has-[[data-checked]]:bg-accent has-[[data-disabled]]:cursor-default"
                        >
                          <RadioGroupItem id={`tipo-${t}`} value={t} />
                          <Icone className="size-4 text-muted-foreground" aria-hidden />
                          <span className="text-sm font-medium">{ROTULO_TIPO_CLIENTE[t]}</span>
                        </Label>
                      );
                    })}
                  </RadioGroup>

                  <Campo
                    id="documento"
                    rotulo={rotuloDoc}
                    erro={erroDoc}
                    dica={editando ? 'Dá para corrigir o número, se foi digitado errado.' : undefined}
                  >
                    <div className="flex gap-2">
                      <CampoMascarado
                        id="documento"
                        autoFocus={!editando}
                        autoComplete="off"
                        inputMode={tipo === 'PF' ? 'numeric' : 'text'}
                        className="font-mono tabular-nums"
                        valor={documento}
                        mascara={(t) => mascararDocumentoDigitado(tipo, t)}
                        aoMudar={setDocumento}
                        aria-invalid={!!erroDoc}
                        placeholder={tipo === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'}
                      />
                      {tipo === 'PJ' && editando && (
                        <Button
                          type="button"
                          variant="outline"
                          disabled={!docValido || estadoConsulta.situacao === 'consultando'}
                          onClick={() => void consultarReceita(true)}
                          title="Busca de novo os dados na Receita Federal e preenche os campos"
                        >
                          <RefreshCw />
                          Atualizar pela Receita
                        </Button>
                      )}
                    </div>
                  </Campo>

                  {existente && (
                    <div role="alert" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                      <p>
                        Esse {rotuloDoc} já está cadastrado como <strong>{existente.nome}</strong>.{' '}
                        <Link to={`/clientes/${existente.id}`} className="font-medium underline">
                          Abrir o cadastro
                        </Link>
                      </p>
                    </div>
                  )}
                  {tipo === 'PJ' && <EstadoDaConsulta estado={estadoConsulta} />}

                  <Campo id="nome" rotulo={tipo === 'PJ' ? 'Razão social' : 'Nome completo'} erro={campos.nome}>
                    <Input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} aria-invalid={!!campos.nome} />
                  </Campo>
                  {tipo === 'PJ' ? (
                    <Campo id="fantasia" rotulo="Nome fantasia" erro={campos.nomeFantasia}>
                      <Input id="fantasia" value={nomeFantasia} onChange={(e) => setNomeFantasia(e.target.value)} />
                    </Campo>
                  ) : (
                    <Campo id="rg" rotulo="RG (opcional)" erro={campos.rg}>
                      <Input id="rg" className="max-w-60" value={rg} onChange={(e) => setRg(e.target.value)} />
                    </Campo>
                  )}
                </FieldGroup>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Contato</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo id="email" rotulo="E-mail" erro={campos.email}>
                    <Input id="email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!campos.email} />
                  </Campo>
                  <Campo id="telefone" rotulo="Telefone" erro={campos.telefone}>
                    <CampoMascarado
                      id="telefone"
                      type="tel"
                      autoComplete="off"
                      className="tabular-nums"
                      valor={telefone}
                      mascara={mascararTelefoneDigitado}
                      aoMudar={setTelefone}
                      placeholder="(00) 00000-0000"
                      aria-invalid={!!campos.telefone}
                    />
                  </Campo>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Endereço</CardTitle>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <div className="grid gap-4 sm:grid-cols-[10rem_1fr_7rem]">
                    <Campo
                      id="cep"
                      rotulo="CEP"
                      erro={campos['endereco.cep'] ?? (buscaCep.estado.situacao === 'erro' ? buscaCep.estado.mensagem : undefined)}
                      dica={
                        buscaCep.estado.situacao === 'buscando' ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="size-3 animate-spin" aria-hidden />
                            Buscando endereço...
                          </span>
                        ) : buscaCep.estado.situacao === 'ok' ? (
                          'Endereço preenchido pelo CEP. Informe o número.'
                        ) : (
                          'Digite o CEP e o endereço vem sozinho.'
                        )
                      }
                    >
                      <CampoMascarado
                        id="cep"
                        inputMode="numeric"
                        className="tabular-nums"
                        valor={endereco.cep}
                        mascara={mascararCepDigitado}
                        aoMudar={(v) => {
                          mudarEndereco('cep', v);
                          buscaCep.aoDigitar(v);
                        }}
                        placeholder="00000-000"
                        aria-invalid={!!campos['endereco.cep']}
                      />
                    </Campo>
                    <Campo id="logradouro" rotulo="Logradouro" erro={campos['endereco.logradouro']}>
                      <Input id="logradouro" value={endereco.logradouro} onChange={(e) => mudarEndereco('logradouro', e.target.value)} />
                    </Campo>
                    <Campo id="numero" rotulo="Número" erro={campos['endereco.numero']}>
                      <Input id="numero" value={endereco.numero} onChange={(e) => mudarEndereco('numero', e.target.value)} />
                    </Campo>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo id="complemento" rotulo="Complemento" erro={campos['endereco.complemento']}>
                      <Input id="complemento" value={endereco.complemento} onChange={(e) => mudarEndereco('complemento', e.target.value)} />
                    </Campo>
                    <Campo id="bairro" rotulo="Bairro" erro={campos['endereco.bairro']}>
                      <Input id="bairro" value={endereco.bairro} onChange={(e) => mudarEndereco('bairro', e.target.value)} />
                    </Campo>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
                    <Campo id="cidade" rotulo="Cidade" erro={campos['endereco.cidade']}>
                      <Input id="cidade" value={endereco.cidade} onChange={(e) => mudarEndereco('cidade', e.target.value)} />
                    </Campo>
                    <Campo id="uf" rotulo="UF" erro={campos['endereco.uf']}>
                      <Seletor
                        id="uf"
                        valor={endereco.uf || SEM_UF}
                        opcoes={[{ value: SEM_UF, label: '—' }, ...UFS.map((u) => ({ value: u as string, label: u as string }))]}
                        aoMudar={(v) => mudarEndereco('uf', v === SEM_UF ? '' : v)}
                      />
                    </Campo>
                  </div>
                </FieldGroup>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Contatos adicionais</CardTitle>
                <CardDescription>Outras pessoas para falar sobre as locações (comprador, financeiro, responsável da obra).</CardDescription>
              </CardHeader>
              <CardContent>
                {contatos.length === 0 && <p className="mb-3 text-sm text-muted-foreground">Nenhum contato adicional.</p>}
                <div className="space-y-4">
                  {contatos.map((c, i) => (
                    <fieldset key={c.chave} className="rounded-lg border p-3">
                      <legend className="px-1 text-xs font-medium text-muted-foreground">Contato {i + 1}</legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Campo id={`c-nome-${c.chave}`} rotulo="Nome" erro={campos[`contatos.${i}.nome`]}>
                          <Input id={`c-nome-${c.chave}`} value={c.nome} onChange={(e) => mudarContato(c.chave, 'nome', e.target.value)} aria-invalid={!!campos[`contatos.${i}.nome`]} />
                        </Campo>
                        <Campo id={`c-cargo-${c.chave}`} rotulo="Cargo" erro={campos[`contatos.${i}.cargo`]}>
                          <Input id={`c-cargo-${c.chave}`} value={c.cargo} onChange={(e) => mudarContato(c.chave, 'cargo', e.target.value)} />
                        </Campo>
                        <Campo id={`c-tel-${c.chave}`} rotulo="Telefone" erro={campos[`contatos.${i}.telefone`]}>
                          <CampoMascarado
                            id={`c-tel-${c.chave}`}
                            type="tel"
                            className="tabular-nums"
                            valor={c.telefone}
                            mascara={mascararTelefoneDigitado}
                            aoMudar={(v) => mudarContato(c.chave, 'telefone', v)}
                            aria-invalid={!!campos[`contatos.${i}.telefone`]}
                          />
                        </Campo>
                        <Campo id={`c-email-${c.chave}`} rotulo="E-mail" erro={campos[`contatos.${i}.email`]}>
                          <Input id={`c-email-${c.chave}`} type="email" value={c.email} onChange={(e) => mudarContato(c.chave, 'email', e.target.value)} aria-invalid={!!campos[`contatos.${i}.email`]} />
                        </Campo>
                      </div>
                      <div className="mt-3 flex justify-end">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setContatos((l) => l.filter((x) => x.chave !== c.chave))}>
                          <Trash2 />
                          Remover contato
                        </Button>
                      </div>
                    </fieldset>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  disabled={contatos.length >= 20}
                  onClick={() =>
                    setContatos((l) => [...l, { chave: proximaChave.current++, nome: '', cargo: '', telefone: '', email: '' }])
                  }
                >
                  <Plus />
                  Adicionar contato
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Observações</CardTitle>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <Campo id="observacoes" rotulo="Anotações internas" erro={campos.observacoes} dica="Não aparecem no orçamento nem no contrato.">
                    <Textarea id="observacoes" rows={4} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} />
                  </Campo>
                  <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
                    <div>
                      <Label htmlFor="ativo" className="text-sm font-medium">
                        Cliente ativo
                      </Label>
                      <p className="text-xs text-muted-foreground">Inativo sai das listas, mas o histórico fica guardado.</p>
                    </div>
                    <Switch id="ativo" checked={ativo} onCheckedChange={setAtivo} />
                  </div>
                </FieldGroup>
              </CardContent>
            </Card>
          </div>
        </div>

        {erro && <FieldError role="alert">{erro}</FieldError>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" render={<Link to={editando ? `/clientes/${cliente.id}` : '/clientes'} />} nativeButton={false}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvar.isPending}>
            {salvar.isPending && <Loader2 className="animate-spin" />}
            {editando ? 'Salvar alterações' : 'Cadastrar cliente'}
          </Button>
        </div>
      </form>
    </div>
  );
}

const CAMPOS_NA_TELA = /^(documento|nome|nomeFantasia|rg|email|telefone|observacoes|endereco.|contatos.)/;

/** Erro de um campo que não aparece na tela (ex.: dados da Receita) vira mensagem geral. */
function mensagemGeral(problemas: Record<string, string>): string {
  const oculto = Object.entries(problemas).find(([chave]) => !CAMPOS_NA_TELA.test(chave));
  return oculto ? oculto[1] : 'Confira os campos destacados.';
}

function EstadoDaConsulta({ estado }: { estado: EstadoConsulta }) {
  if (estado.situacao === 'parado') return null;
  if (estado.situacao === 'consultando') {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Consultando a Receita Federal...
      </p>
    );
  }
  if (estado.situacao === 'ok') {
    return (
      <p role="status" className="flex items-start gap-2 rounded-md border border-success/30 bg-success-soft px-3 py-2.5 text-sm">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
        <span>
          Dados da Receita Federal carregados às {formatarDataHora(estado.em).slice(-5)}. Confira e ajuste o que precisar antes de salvar.
        </span>
      </p>
    );
  }
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2.5 text-sm">
      <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span>{estado.mensagem}</span>
    </p>
  );
}
