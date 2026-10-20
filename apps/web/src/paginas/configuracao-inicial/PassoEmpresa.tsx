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
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Loader2, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { FieldError, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Campo } from '@/componentes/Campo';
import { CampoMascarado } from '@/componentes/CampoMascarado';
import { EstadoDaConsulta, type EstadoConsulta } from '@/componentes/clientes/EstadoDaConsulta';
import { api, ApiError } from '@/lib/api';
import { enderecoEmLinha } from '@/lib/formatar';
import type { PreviaEmpresa } from './Previa';

const TIPOS_LOGOTIPO = ['image/jpeg', 'image/png', 'image/webp'];
const LOGOTIPO_MAXIMO = 5 * 1024 * 1024;

interface Props {
  empresa: EmpresaDto;
  aoMudarPrevia(p: PreviaEmpresa): void;
  /** Salvou (ou não havia nada a salvar): segue para o próximo passo. */
  aoContinuar(): void;
  /** Nada preenchido: a pessoa quer pular (o pai pede a confirmação). */
  aoPular(): void;
}

/** Primeiro passo: dados da empresa e logotipo. Tudo é opcional, mas o assistente sugere preencher (saem nos PDFs). */
export function PassoEmpresa({ empresa, aoMudarPrevia, aoContinuar, aoPular }: Props) {
  const qc = useQueryClient();
  const entradaLogotipo = useRef<HTMLInputElement>(null);

  const [temLogotipo, setTemLogotipo] = useState(empresa.temLogotipo);
  const [versaoDoLogotipo, setVersaoDoLogotipo] = useState(empresa.atualizadoEm ?? '');
  const [razaoSocial, setRazaoSocial] = useState(empresa.razaoSocial ?? '');
  const [cnpj, setCnpj] = useState(empresa.cnpj ? mascararDocumentoDigitado('PJ', empresa.cnpj) : '');
  const [telefone, setTelefone] = useState(empresa.telefone ? mascararTelefoneDigitado(empresa.telefone) : '');
  const [email, setEmail] = useState(empresa.email ?? '');
  const [endereco, setEndereco] = useState(empresa.endereco ?? '');
  const [marcaDagua, setMarcaDagua] = useState(empresa.logotipoMarcaDagua);
  // Ramo da empresa (CNAE do CNPJ): vem da consulta e escolhe a imagem do login. Mudar o CNPJ sem consultar apaga o ramo antigo.
  const [cnaeDivisao, setCnaeDivisao] = useState<string | null>(empresa.cnaeDivisao);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');

  const [consulta, setConsulta] = useState<EstadoConsulta>({ situacao: 'parado' });
  const docNormalizado = normalizarDocumento(cnpj);
  const cnpjValido = docNormalizado.length === 14 && validarCnpj(docNormalizado);
  const ultimoConsultado = useRef(empresa.cnpj ?? '');

  // A prévia acompanha o que a pessoa digita, antes de salvar.
  useEffect(() => {
    aoMudarPrevia({ razaoSocial, cnpj, endereco, telefone, email, temLogotipo, versaoDoLogotipo });
  }, [razaoSocial, cnpj, endereco, telefone, email, temLogotipo, versaoDoLogotipo, aoMudarPrevia]);

  /** Preenche com os dados da Receita; o que ela não informa fica como está. Nada é salvo até continuar. */
  async function consultarReceita() {
    setConsulta({ situacao: 'consultando' });
    try {
      const d = await api<ConsultaCnpjDto>(`/clientes/consulta-cnpj/${docNormalizado}`);
      setRazaoSocial(d.nome);
      setCnaeDivisao(divisaoDoCnae(d.cnae));
      if (d.telefone) setTelefone(mascararTelefoneDigitado(d.telefone));
      if (d.email) setEmail(d.email);
      const emUmaLinha = enderecoEmLinha(d.endereco);
      if (emUmaLinha) setEndereco(emUmaLinha);
      setConsulta({ situacao: 'ok', em: new Date().toISOString() });
    } catch (e) {
      setConsulta({ situacao: 'erro', mensagem: e instanceof ApiError ? e.message : 'Não foi possível consultar agora. Preencha os dados manualmente.' });
    }
  }

  useEffect(() => {
    if (!cnpjValido) {
      setConsulta((c) => (c.situacao === 'parado' ? c : { situacao: 'parado' }));
      if (docNormalizado !== (empresa.cnpj ?? '')) setCnaeDivisao(null);
      return;
    }
    if (docNormalizado === ultimoConsultado.current) return;
    ultimoConsultado.current = docNormalizado;
    void consultarReceita();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cnpjValido, docNormalizado]);

  const salvar = useMutation({
    mutationFn: () =>
      api<EmpresaDto>('/empresa', {
        metodo: 'PUT',
        // O rodapé dos orçamentos não é deste passo: segue como está.
        corpo: { razaoSocial, cnpj, telefone, email, endereco, rodape: empresa.rodape ?? '', cnaeDivisao, logotipoMarcaDagua: marcaDagua },
      }),
    onSuccess: (salva) => {
      qc.setQueryData(['empresa'], salva);
      aoContinuar();
    },
    onError: (e) => {
      if (e instanceof ApiError) {
        setCampos(e.campos);
        setErro(Object.keys(e.campos).length === 0 ? e.message : 'Confira os campos destacados.');
      } else setErro('Não foi possível salvar. Tente novamente.');
    },
  });

  const logotipo = useMutation({
    mutationFn: async (arquivo: File | null) => {
      if (arquivo === null) return api<EmpresaDto>('/empresa/logotipo', { metodo: 'DELETE' });
      const res = await fetch('/api/empresa/logotipo', { method: 'PUT', headers: { 'content-type': arquivo.type }, body: arquivo, credentials: 'same-origin' });
      const dados = (await res.json().catch(() => null)) as (EmpresaDto & { erro?: string }) | null;
      if (!res.ok) throw new Error(dados?.erro ?? 'Não foi possível enviar o logotipo.');
      return dados as EmpresaDto;
    },
    onSuccess: (salva) => {
      qc.setQueryData(['empresa'], salva);
      setTemLogotipo(salva.temLogotipo);
      setVersaoDoLogotipo(salva.atualizadoEm ?? String(Date.now()));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível concluir.'),
  });

  function escolherLogotipo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!TIPOS_LOGOTIPO.includes(arquivo.type)) return void toast.error('Use uma imagem JPG, PNG ou WebP.');
    if (arquivo.size > LOGOTIPO_MAXIMO) return void toast.error('A imagem passa de 5 MB.');
    logotipo.mutate(arquivo);
  }

  const semNada = !razaoSocial.trim() && !docNormalizado && !telefone && !email.trim() && !endereco.trim() && !temLogotipo;

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    // Nada preenchido equivale a pular: o pai pergunta antes.
    if (semNada) return aoPular();
    const r = salvarEmpresaSchema.safeParse({ razaoSocial, cnpj, telefone, email, endereco, rodape: empresa.rodape ?? '', cnaeDivisao, logotipoMarcaDagua: marcaDagua });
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

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] leading-tight font-semibold">Dados da sua empresa</h1>
        <p className="text-sm text-muted-foreground">Aparecem no cabeçalho dos orçamentos e contratos em PDF. Digite o CNPJ e o sistema preenche o resto.</p>
      </header>

      <FieldGroup>
        <Campo id="cnpj" rotulo="CNPJ" erro={campos.cnpj}>
          <div className="flex gap-2">
            <CampoMascarado
              id="cnpj"
              autoFocus
              autoComplete="off"
              className="font-mono tabular-nums"
              placeholder="00.000.000/0000-00"
              valor={cnpj}
              mascara={(t) => mascararDocumentoDigitado('PJ', t)}
              aoMudar={setCnpj}
              aria-invalid={!!campos.cnpj}
            />
            <Button type="button" variant="outline" disabled={!cnpjValido || consulta.situacao === 'consultando'} onClick={() => void consultarReceita()}>
              {consulta.situacao === 'consultando' ? <Loader2 className="animate-spin" /> : <Search />}
              Consultar
            </Button>
          </div>
        </Campo>
        <EstadoDaConsulta estado={consulta} />
        <Campo id="razao" rotulo="Razão social" erro={campos.razaoSocial}>
          <Input id="razao" placeholder="Ex.: Locadora Modelo Ltda" value={razaoSocial} onChange={(e) => setRazaoSocial(e.target.value)} aria-invalid={!!campos.razaoSocial} />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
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
          <Campo id="email" rotulo="E-mail" erro={campos.email}>
            <Input id="email" type="email" autoComplete="off" placeholder="contato@suaempresa.com.br" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!campos.email} />
          </Campo>
        </div>
        <Campo id="endereco" rotulo="Endereço" erro={campos.endereco}>
          <Textarea id="endereco" rows={2} placeholder="Ex.: Av. Principal, 500 - Industrial - Curitiba/PR" value={endereco} onChange={(e) => setEndereco(e.target.value)} aria-invalid={!!campos.endereco} />
        </Campo>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Logotipo</p>
          <div className="flex items-center gap-3">
            <div className="flex size-16 shrink-0 items-center justify-center rounded-md border border-dashed bg-muted/30 p-1.5">
              {temLogotipo ? (
                <img src={`/api/empresa/logotipo?v=${encodeURIComponent(versaoDoLogotipo)}`} alt="Logotipo da empresa" className="max-h-full max-w-full object-contain" />
              ) : (
                <ImagePlus className="size-5 text-muted-foreground" aria-hidden />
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
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={logotipo.isPending} onClick={() => entradaLogotipo.current?.click()}>
                {logotipo.isPending ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                {temLogotipo ? 'Trocar' : 'Escolher imagem'}
              </Button>
              {temLogotipo && (
                <Button type="button" variant="ghost" size="sm" disabled={logotipo.isPending} onClick={() => logotipo.mutate(null)}>
                  <Trash2 />
                  Remover
                </Button>
              )}
            </div>
          </div>
          {temLogotipo && (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="marca-dagua" className="font-normal">
                Usar como marca d'água nos contratos
              </Label>
              <Switch id="marca-dagua" checked={marcaDagua} onCheckedChange={setMarcaDagua} />
            </div>
          )}
        </div>
        {erro && <FieldError role="alert">{erro}</FieldError>}
      </FieldGroup>

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="ghost" onClick={aoPular}>
          Pular este passo
        </Button>
        <Button type="submit" disabled={salvar.isPending}>
          {salvar.isPending && <Loader2 className="animate-spin" />}
          Continuar
        </Button>
      </div>
    </form>
  );
}
