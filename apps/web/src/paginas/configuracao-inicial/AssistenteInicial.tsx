import { bpParaCampo, type Aparencia, type ConfiguracoesDto, type EmpresaDto, type EstadoAgendamentoBackup } from '@locagest/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CircleCheck, Loader2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Carregando } from '@/componentes/Carregando';
import { Confirmar } from '@/componentes/Confirmar';
import { Marca } from '@/componentes/Marca';
import { api, ApiError } from '@/lib/api';
import { ponteDesktop } from '@/lib/desktop';
import { cn } from '@/lib/utils';
import { PassoAparencia } from './PassoAparencia';
import { PassoBackup } from './PassoBackup';
import { PassoEmpresa } from './PassoEmpresa';
import { PassoPadroes } from './PassoPadroes';
import { EMPRESA_VAZIA, Previa, type PreviaBackup, type PreviaEmpresa, type PreviaPadroes } from './Previa';

const TODAS_AS_ETAPAS = [
  { chave: 'backup', rotulo: 'Backup' },
  { chave: 'empresa', rotulo: 'Empresa' },
  { chave: 'aparencia', rotulo: 'Aparência' },
  { chave: 'padroes', rotulo: 'Padrões' },
  { chave: 'fim', rotulo: 'Pronto' },
] as const;
type Etapa = (typeof TODAS_AS_ETAPAS)[number]['chave'];
type ItemDeEtapa = { chave: Etapa; rotulo: string };

/** O que fica para depois quando um passo é pulado, dito na confirmação. */
const AVISO_DE_PULO: Record<Exclude<Etapa, 'fim'>, { titulo: string; texto: string }> = {
  backup: {
    titulo: 'Pular o backup automático?',
    texto:
      'Sem ele, uma falha do computador pode fazer você perder todos os dados (clientes, orçamentos e contratos). Você ativa depois em Configurações > Dados e backup; é melhor deixar pronto antes de começar a usar o sistema.',
  },
  empresa: {
    titulo: 'Pular os dados da empresa?',
    texto:
      'Eles aparecem no cabeçalho dos orçamentos e contratos em PDF. Sem eles, os documentos saem sem os dados da empresa. Você preenche depois em Configurações > Empresa; é melhor deixar pronto antes de gerar o primeiro orçamento.',
  },
  aparencia: {
    titulo: 'Pular a aparência?',
    texto: 'O sistema continua com a cor e os cantos padrão. Você muda quando quiser em Configurações > Aparência.',
  },
  padroes: {
    titulo: 'Pular os padrões?',
    texto:
      'Valem os valores de instalação (validade de 15 dias, reserva de 7 dias, multa, juros e caução sugeridos). Ajuste depois em Configurações > Padrões para o uso do sistema ficar melhor.',
  },
};

/**
 * Assistente de configuração inicial: empresa, aparência e padrões, com prévia ao vivo ao lado.
 * Cada passo salva ao continuar (dá para sair no meio e voltar). Pular um passo pede confirmação e deixa a configuração como "dispensada";
 * só quando nenhum passo foi pulado ela fica "concluída".
 */
export function AssistenteInicial() {
  const empresa = useQuery({ queryKey: ['empresa'], queryFn: () => api<EmpresaDto>('/empresa') });
  const configuracoes = useQuery({ queryKey: ['configuracoes'], queryFn: () => api<ConfiguracoesDto>('/configuracoes') });
  const aparencia = useQuery({ queryKey: ['aparencia'], queryFn: () => api<Aparencia>('/aparencia') });
  // O backup automático grava numa pasta escolhida numa janela do Windows: só existe no aplicativo desktop.
  const comBackup = ponteDesktop() !== undefined;
  const backup = useQuery({ queryKey: ['backup-agendamento'], queryFn: () => api<EstadoAgendamentoBackup>('/backup/agendamento'), enabled: comBackup });

  if (empresa.isPending || configuracoes.isPending || aparencia.isPending || (comBackup && backup.isPending)) return <Carregando tela />;
  const falha = empresa.error ?? configuracoes.error ?? aparencia.error ?? backup.error;
  if (falha || !empresa.data || !configuracoes.data || !aparencia.data || (comBackup && !backup.data)) {
    return (
      <p role="alert" className="p-8 text-sm text-destructive">
        {falha?.message ?? 'Não foi possível abrir a configuração inicial.'}
      </p>
    );
  }
  return <Casca empresa={empresa.data} configuracoes={configuracoes.data} aparencia={aparencia.data} backup={comBackup ? backup.data : undefined} />;
}

function Casca({ empresa, configuracoes, aparencia, backup }: { empresa: EmpresaDto; configuracoes: ConfiguracoesDto; aparencia: Aparencia; backup?: EstadoAgendamentoBackup }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [indice, setIndice] = useState(0);
  const [pulados, setPulados] = useState<ReadonlySet<Etapa>>(new Set());
  const [confirmandoPulo, setConfirmandoPulo] = useState(false);
  // O passo do backup só aparece quando há como escolher a pasta (aplicativo desktop).
  const ETAPAS: readonly ItemDeEtapa[] = backup ? TODAS_AS_ETAPAS : TODAS_AS_ETAPAS.filter((e) => e.chave !== 'backup');
  const etapa: Etapa = ETAPAS[indice]?.chave ?? 'empresa';

  const [previaEmpresa, setPreviaEmpresa] = useState<PreviaEmpresa>({
    ...EMPRESA_VAZIA,
    razaoSocial: empresa.razaoSocial ?? '',
    cnpj: empresa.cnpj ?? '',
    endereco: empresa.endereco ?? '',
    telefone: empresa.telefone ?? '',
    email: empresa.email ?? '',
    temLogotipo: empresa.temLogotipo,
    versaoDoLogotipo: empresa.atualizadoEm ?? '',
  });
  const p = configuracoes.padroes;
  const [previaPadroes, setPreviaPadroes] = useState<PreviaPadroes>({
    validade: String(p.validadeOrcamentoDias),
    reserva: String(p.reservaDiasAposAprovar),
    multa: bpParaCampo(p.multaPercentualBp),
    juros: bpParaCampo(p.jurosMoraBp),
    caucao: bpParaCampo(p.caucaoPercentualBp),
  });
  const [previaBackup, setPreviaBackup] = useState<PreviaBackup>({ pasta: backup?.pasta ?? '', agenda: '', manter: backup?.manter ?? 10 });
  // Estáveis: os passos só os usam num efeito que reage aos próprios campos.
  const mudarPreviaEmpresa = useCallback((v: PreviaEmpresa) => setPreviaEmpresa(v), []);
  const mudarPreviaPadroes = useCallback((v: PreviaPadroes) => setPreviaPadroes(v), []);
  const mudarPreviaBackup = useCallback((v: PreviaBackup) => setPreviaBackup(v), []);

  const avancar = () => setIndice((i) => Math.min(i + 1, ETAPAS.length - 1));
  const pular = () => {
    setPulados((atual) => new Set(atual).add(etapa));
    setConfirmandoPulo(false);
    avancar();
  };

  const concluir = useMutation({
    mutationFn: () => api('/configuracoes/configuracao-inicial', { metodo: 'PUT', corpo: { estado: pulados.size > 0 ? 'dispensada' : 'concluida' } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['configuracoes'] });
      toast.success('Tudo pronto. Bom trabalho!');
      navigate('/', { replace: true });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Não foi possível concluir. Tente novamente.'),
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4 md:p-6">
      <section className="grid w-full max-w-[64rem] overflow-hidden rounded-xl border bg-card text-card-foreground md:min-h-[36rem] md:grid-cols-[minmax(0,28rem)_1fr]">
        <div className="flex flex-col gap-6 p-6 md:p-8">
          <div className="flex items-center justify-between gap-4">
            <Marca className="h-7" />
            <Passos etapas={ETAPAS} indice={indice} pulados={pulados} />
          </div>

          <div className="my-auto" key={etapa}>
            {etapa === 'backup' && backup && <PassoBackup estado={backup} aoMudarPrevia={mudarPreviaBackup} aoContinuar={avancar} aoPular={() => setConfirmandoPulo(true)} />}
            {etapa === 'empresa' && <PassoEmpresa empresa={empresa} aoMudarPrevia={mudarPreviaEmpresa} aoContinuar={avancar} aoPular={() => setConfirmandoPulo(true)} />}
            {etapa === 'aparencia' && <PassoAparencia salva={aparencia} aoContinuar={avancar} aoPular={() => setConfirmandoPulo(true)} />}
            {etapa === 'padroes' && <PassoPadroes padroes={p} aoMudarPrevia={mudarPreviaPadroes} aoContinuar={avancar} aoPular={() => setConfirmandoPulo(true)} />}
            {etapa === 'fim' && <Fim etapas={ETAPAS} pulados={pulados} enviando={concluir.isPending} aoConcluir={() => concluir.mutate()} />}
          </div>
        </div>

        <div className="hidden items-center justify-center bg-muted/50 p-8 md:flex">
          <Previa etapa={etapa} empresa={previaEmpresa} padroes={previaPadroes} backup={previaBackup} />
        </div>
      </section>

      {etapa !== 'fim' && (
        <Confirmar
          aberto={confirmandoPulo}
          titulo={AVISO_DE_PULO[etapa].titulo}
          descricao={AVISO_DE_PULO[etapa].texto}
          rotuloConfirmar="Pular e preencher depois"
          tom="normal"
          aoConfirmar={pular}
          aoFechar={() => setConfirmandoPulo(false)}
        />
      )}
    </main>
  );
}

function Passos({ etapas, indice, pulados }: { etapas: readonly ItemDeEtapa[]; indice: number; pulados: ReadonlySet<Etapa> }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label="Progresso">
      {etapas.map((e, i) => (
        <li key={e.chave} className="flex items-center gap-1.5" aria-current={i === indice ? 'step' : undefined}>
          <span
            title={e.rotulo}
            className={cn(
              'grid size-6 place-items-center rounded-full border text-xs font-semibold transition-colors',
              i < indice && !pulados.has(e.chave) && 'border-primary bg-primary text-primary-foreground',
              i < indice && pulados.has(e.chave) && 'border-input text-muted-foreground',
              i === indice && 'border-primary text-primary',
              i > indice && 'border-input text-muted-foreground',
            )}
          >
            {i < indice && !pulados.has(e.chave) ? <Check className="size-3.5" aria-hidden /> : i + 1}
          </span>
          {i < etapas.length - 1 && <span className={cn('h-0.5 w-4 rounded-full', i < indice ? 'bg-primary' : 'bg-border')} aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

function Fim({ etapas, pulados, enviando, aoConcluir }: { etapas: readonly ItemDeEtapa[]; pulados: ReadonlySet<Etapa>; enviando: boolean; aoConcluir(): void }) {
  const faltam = etapas.filter((e) => pulados.has(e.chave)).map((e) => e.rotulo.toLowerCase());
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <CircleCheck className="mb-2 size-10 text-primary" aria-hidden />
        <h1 className="text-[1.75rem] leading-tight font-semibold">Tudo pronto</h1>
        <p className="text-sm text-muted-foreground">
          {faltam.length === 0
            ? 'O LocaGest está configurado. Dá para mudar qualquer coisa depois, em Configurações.'
            : `Ficou para depois: ${faltam.join(', ')}. Preencha em Configurações quando puder, para aproveitar melhor o sistema.`}
        </p>
      </header>
      <div className="flex justify-end">
        <Button onClick={aoConcluir} disabled={enviando}>
          {enviando && <Loader2 className="animate-spin" />}
          Abrir o sistema
        </Button>
      </div>
    </div>
  );
}
