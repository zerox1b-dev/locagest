import {
  divisaoDoCnae,
  mascararDocumentoDigitado,
  mascararTelefoneDigitado,
  normalizarDocumento,
  salvarEmpresaSchema,
  validarCnpj,
  type ConsultaCnpjDto,
  type EmpresaDto,
} from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Loader2, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { BarraSalvar } from '@/componentes/BarraSalvar';
import { Campo } from '@/componentes/Campo';
import { CampoMascarado } from '@/componentes/CampoMascarado';
import { Carregando } from '@/componentes/Carregando';
import { EstadoDaConsulta, type EstadoConsulta } from '@/componentes/clientes/EstadoDaConsulta';
import { api, ApiError } from '@/lib/api';
import { enderecoEmLinha } from '@/lib/formatar';
import { teclasDoFormulario } from '@/lib/formulario';

const TIPOS_LOGOTIPO = ['image/jpeg', 'image/png', 'image/webp'];
const LOGOTIPO_MAXIMO = 5 * 1024 * 1024;

export function Empresa() {
  const { data, isPending, error } = useQuery({ queryKey: ['empresa'], queryFn: () => api<EmpresaDto>('/empresa') });
  if (isPending) return <Carregando />;
  if (error) return <p role="alert" className="text-sm text-destructive">{error.message}</p>;
  return <Formulario empresa={data} />;
}

function Formulario({ empresa }: { empresa: EmpresaDto }) {
  const qc = useQueryClient();
  const entradaLogotipo = useRef<HTMLInputElement>(null);

  const [base, setBase] = useState(empresa);
  const [razaoSocial, setRazaoSocial] = useState(empresa.razaoSocial ?? '');
  const [cnpj, setCnpj] = useState(empresa.cnpj ? mascararDocumentoDigitado('PJ', empresa.cnpj) : '');
  const [telefone, setTelefone] = useState(empresa.telefone ? mascararTelefoneDigitado(empresa.telefone) : '');
  const [email, setEmail] = useState(empresa.email ?? '');
  const [endereco, setEndereco] = useState(empresa.endereco ?? '');
  const [rodape, setRodape] = useState(empresa.rodape ?? '');
  const [marcaDagua, setMarcaDagua] = useState(empresa.logotipoMarcaDagua);
  // Ramo da empresa (CNAE do CNPJ): vem da consulta e escolhe a imagem do login. Mudar o CNPJ sem consultar apaga o ramo antigo.
  const [cnaeDivisao, setCnaeDivisao] = useState<string | null>(empresa.cnaeDivisao);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [versaoDoLogotipo, setVersaoDoLogotipo] = useState(empresa.atualizadoEm ?? '');

  const [consulta, setConsulta] = useState<EstadoConsulta>({ situacao: 'parado' });
  const docNormalizado = normalizarDocumento(cnpj);
  const cnpjValido = docNormalizado.length === 14 && validarCnpj(docNormalizado);
  // O CNPJ que já veio salvo não é consultado sozinho ao abrir a tela; só um número digitado agora.
  const ultimoConsultado = useRef(base.cnpj ?? '');

  /** Preenche com os dados da Receita (o que ela não informa, como e-mail em branco, fica como está). Nada é salvo até clicar em Salvar. */
  async function consultarReceita() {
    setConsulta({ situacao: 'consultando' });
    try {
      const d = await api<ConsultaCnpjDto>(`/clientes/consulta-cnpj/${docNormalizado}`);
      setRazaoSocial(d.nome);
      setCnaeDivisao(divisaoDoCnae(d.cnae));
      if (d.telefone) setTelefone(mascararTelefoneDigitado(d.telefone));
      if (d.email) setEmail(d.email);
      const enderecoEmUmaLinha = enderecoEmLinha(d.endereco);
      if (enderecoEmUmaLinha) setEndereco(enderecoEmUmaLinha);
      setConsulta({ situacao: 'ok', em: new Date().toISOString() });
    } catch (e) {
      setConsulta({
        situacao: 'erro',
        mensagem: e instanceof ApiError ? e.message : 'Não foi possível consultar agora. Preencha os dados manualmente.',
      });
    }
  }

  useEffect(() => {
    if (!cnpjValido) {
      setConsulta((c) => (c.situacao === 'parado' ? c : { situacao: 'parado' }));
      if (docNormalizado !== (base.cnpj ?? '')) setCnaeDivisao(null);
      return;
    }
    if (docNormalizado === ultimoConsultado.current) return;
    ultimoConsultado.current = docNormalizado;
    void consultarReceita();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cnpjValido, docNormalizado]);

  const corpo = () => ({ razaoSocial, cnpj, telefone, email, endereco, rodape, cnaeDivisao, logotipoMarcaDagua: marcaDagua });
  const alterado =
    razaoSocial !== (base.razaoSocial ?? '') ||
    cnpj !== (base.cnpj ? mascararDocumentoDigitado('PJ', base.cnpj) : '') ||
    telefone !== (base.telefone ? mascararTelefoneDigitado(base.telefone) : '') ||
    email !== (base.email ?? '') ||
    endereco !== (base.endereco ?? '') ||
    rodape !== (base.rodape ?? '') ||
    cnaeDivisao !== base.cnaeDivisao ||
    marcaDagua !== base.logotipoMarcaDagua;

  const salvar = useMutation({
    mutationFn: () => api<EmpresaDto>('/empresa', { metodo: 'PUT', corpo: corpo() }),
    onSuccess: (salva) => {
      qc.setQueryData(['empresa'], salva);
      setBase(salva);
      setCampos({});
      setErro('');
      toast.success('Dados da empresa salvos.');
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : '');
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const r = salvarEmpresaSchema.safeParse(corpo());
    if (!r.success) {
      const problemas: Record<string, string> = {};
      for (const i of r.error.issues) problemas[i.path.join('.')] ??= i.message;
      setCampos(problemas);
      setErro('Confira os campos destacados.');
      return;
    }
    setCampos({});
    setErro('');
    salvar.mutate();
  }

  const logotipo = useMutation({
    mutationFn: async (arquivo: File | null) => {
      if (arquivo === null) return api<EmpresaDto>('/empresa/logotipo', { metodo: 'DELETE' });
      const res = await fetch('/api/empresa/logotipo', { method: 'PUT', headers: { 'content-type': arquivo.type }, body: arquivo, credentials: 'same-origin' });
      const dados = (await res.json().catch(() => null)) as (EmpresaDto & { erro?: string }) | null;
      if (!res.ok) throw new Error(dados?.erro ?? 'Não foi possível enviar o logotipo.');
      return dados as EmpresaDto;
    },
    onSuccess: (salva, arquivo) => {
      qc.setQueryData(['empresa'], salva);
      setBase((b) => ({ ...b, temLogotipo: salva.temLogotipo }));
      setVersaoDoLogotipo(salva.atualizadoEm ?? String(Date.now()));
      toast.success(arquivo ? 'Logotipo enviado.' : 'Logotipo removido.');
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível concluir.'),
  });

  function escolherLogotipo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!TIPOS_LOGOTIPO.includes(arquivo.type)) return void toast.error('Use uma imagem JPG, PNG ou WebP.');
    if (arquivo.size > LOGOTIPO_MAXIMO) return void toast.error('A imagem passa de 5 MB.');
    logotipo.mutate(arquivo);
  }

  return (
    <form onSubmit={enviar} onKeyDown={(e) => teclasDoFormulario(e, !salvar.isPending && alterado)} noValidate className="space-y-5">

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <CardHeader>
            <CardTitle>Dados da empresa</CardTitle>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Campo id="razao" rotulo="Razão social" erro={campos.razaoSocial}>
                <Input id="razao" autoFocus placeholder="Ex.: Locadora Modelo Ltda" value={razaoSocial} onChange={(e) => setRazaoSocial(e.target.value)} aria-invalid={!!campos.razaoSocial} />
              </Campo>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo id="cnpj" rotulo="CNPJ" erro={campos.cnpj}>
                  <div className="flex gap-2">
                    <CampoMascarado
                      id="cnpj"
                      autoComplete="off"
                      className="font-mono tabular-nums"
                      placeholder="00.000.000/0000-00"
                      valor={cnpj}
                      mascara={(t) => mascararDocumentoDigitado('PJ', t)}
                      aoMudar={setCnpj}
                      aria-invalid={!!campos.cnpj}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!cnpjValido || consulta.situacao === 'consultando'}
                      onClick={() => void consultarReceita()}
                      title="Busca os dados na Receita Federal e preenche os campos"
                    >
                      {consulta.situacao === 'consultando' ? <Loader2 className="animate-spin" /> : <Search />}
                      Consultar
                    </Button>
                  </div>
                </Campo>
                <Campo id="telefone" rotulo="Telefone" erro={campos.telefone}>
                  <CampoMascarado
                    id="telefone"
                    type="tel"
                    autoComplete="off"
                    className="tabular-nums"
                    placeholder="(00) 00000-0000"
                    valor={telefone}
                    mascara={mascararTelefoneDigitado}
                    aoMudar={setTelefone}
                    aria-invalid={!!campos.telefone}
                  />
                </Campo>
              </div>
              <EstadoDaConsulta estado={consulta} />
              <Campo id="email" rotulo="E-mail" erro={campos.email}>
                <Input id="email" type="email" autoComplete="off" placeholder="contato@suaempresa.com.br" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!campos.email} />
              </Campo>
              <Campo id="endereco" rotulo="Endereço" erro={campos.endereco}>
                <Textarea id="endereco" rows={2} placeholder="Ex.: Av. Principal, 500 - Industrial - Curitiba/PR" value={endereco} onChange={(e) => setEndereco(e.target.value)} aria-invalid={!!campos.endereco} />
              </Campo>
              <Campo id="rodape" rotulo="Rodapé dos orçamentos" erro={campos.rodape}>
                <Input id="rodape" placeholder="Ex.: Obrigado pela preferência" value={rodape} onChange={(e) => setRodape(e.target.value)} aria-invalid={!!campos.rodape} />
              </Campo>
            </FieldGroup>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Logotipo</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex h-32 items-center justify-center rounded-md border border-dashed bg-muted/30 p-3">
              {base.temLogotipo ? (
                <img src={`/api/empresa/logotipo?v=${encodeURIComponent(versaoDoLogotipo)}`} alt="Logotipo da empresa" className="max-h-full max-w-full object-contain" />
              ) : (
                <p className="text-center text-sm text-muted-foreground">Sem logotipo.</p>
              )}
            </div>
            <input
              ref={entradaLogotipo}
              type="file"
              accept={TIPOS_LOGOTIPO.join(',')}
              className="sr-only"
              tabIndex={-1}
              aria-label="Escolher o logotipo"
              onChange={(e) => {
                escolherLogotipo(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {base.temLogotipo && (
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="marca-dagua" className="font-normal">
                  Usar como marca d'água nos contratos
                </Label>
                <Switch id="marca-dagua" checked={marcaDagua} onCheckedChange={setMarcaDagua} />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={logotipo.isPending} onClick={() => entradaLogotipo.current?.click()}>
                {logotipo.isPending ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                {base.temLogotipo ? 'Trocar logotipo' : 'Escolher logotipo'}
              </Button>
              {base.temLogotipo && (
                <Button type="button" variant="ghost" size="sm" disabled={logotipo.isPending} onClick={() => logotipo.mutate(null)}>
                  <Trash2 />
                  Remover
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <BarraSalvar erro={erro} alterado={alterado}>
        <Button type="submit" disabled={salvar.isPending || !alterado}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Salvar alterações
        </Button>
      </BarraSalvar>
    </form>
  );
}
