import { mascararTelefoneDigitado } from '@locagest/shared';
import { Bell, DatabaseBackup, FileText, Folder, LayoutDashboard, Package, ScrollText, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

/** O que a prévia mostra da empresa, em tempo real (vem dos campos do passo, antes mesmo de salvar). */
export interface PreviaEmpresa {
  razaoSocial: string;
  cnpj: string;
  endereco: string;
  telefone: string;
  email: string;
  temLogotipo: boolean;
  versaoDoLogotipo: string;
}

/** Padrões como a pessoa digita (texto), para a prévia mostrar na hora. */
export interface PreviaPadroes {
  validade: string;
  reserva: string;
  multa: string;
  juros: string;
  caucao: string;
}

/** O backup automático como a pessoa configura (antes de salvar). */
export interface PreviaBackup {
  pasta: string;
  agenda: string;
  manter: number;
}

export type EtapaDaPrevia = 'backup' | 'empresa' | 'aparencia' | 'padroes' | 'fim';

/**
 * Prévia ao vivo do assistente. Usa só os tokens do tema, então já muda sozinha com a cor, o arredondamento e o modo escolhidos.
 * Cada passo mostra o que ele afeta: o papel dos orçamentos (empresa), o sistema (aparência) e as condições (padrões).
 */
export function Previa({ etapa, empresa, padroes, backup }: { etapa: EtapaDaPrevia; empresa: PreviaEmpresa; padroes: PreviaPadroes; backup: PreviaBackup }) {
  return (
    <div className="flex w-full max-w-md flex-col gap-4" aria-hidden>
      {(etapa === 'empresa' || etapa === 'fim') && <PapelDoOrcamento empresa={empresa} />}
      {(etapa === 'aparencia' || etapa === 'fim') && <SistemaEmMiniatura empresa={empresa} />}
      {etapa === 'padroes' && <CondicoesEmMiniatura padroes={padroes} />}
      {etapa === 'backup' && <BackupEmMiniatura backup={backup} />}
    </div>
  );
}

const traco = (largura: string, forte = false) => <span className={cn('block h-1.5 rounded-full', forte ? 'bg-foreground/25' : 'bg-foreground/10')} style={{ width: largura }} />;

function PapelDoOrcamento({ empresa }: { empresa: PreviaEmpresa }) {
  const nome = empresa.razaoSocial.trim();
  const linhas = [empresa.cnpj && `CNPJ ${empresa.cnpj}`, empresa.endereco.trim(), empresa.telefone && mascararTelefoneDigitado(empresa.telefone), empresa.email.trim()].filter(Boolean);
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b-2 border-primary pb-3">
        <div className="flex min-w-0 items-center gap-3">
          {empresa.temLogotipo && (
            <img src={`/api/empresa/logotipo?v=${encodeURIComponent(empresa.versaoDoLogotipo)}`} alt="" className="max-h-10 max-w-24 shrink-0 object-contain" />
          )}
          <div className="min-w-0">
            {nome ? <p className="truncate text-sm font-semibold">{nome}</p> : <span className="block h-2.5 w-32 rounded-full bg-foreground/15" />}
            {linhas.length > 0 ? (
              <p className="mt-0.5 text-[0.6875rem] leading-snug text-muted-foreground">{linhas.join(' · ')}</p>
            ) : (
              <span className="mt-1.5 block h-1.5 w-40 rounded-full bg-foreground/10" />
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold text-primary">ORÇAMENTO</p>
          <p className="text-[0.6875rem] text-muted-foreground">ORC-2026-0001</p>
        </div>
      </div>
      <div className="mt-4 space-y-2.5">
        {traco('70%', true)}
        {traco('55%')}
        <div className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 pt-2">
          {traco('100%')}
          {traco('2.5rem')}
          {traco('85%')}
          {traco('2.5rem')}
          {traco('92%')}
          {traco('2.5rem')}
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <span className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Total R$ 4.350,00</span>
      </div>
    </div>
  );
}

function SistemaEmMiniatura({ empresa }: { empresa: PreviaEmpresa }) {
  const itens = [
    { icone: LayoutDashboard, ativo: true },
    { icone: FileText },
    { icone: ScrollText },
    { icone: Users },
    { icone: Package },
  ];
  return (
    <div className="overflow-hidden rounded-lg border bg-background shadow-sm">
      <div className="grid grid-cols-[7rem_1fr]">
        <div className="flex flex-col gap-1.5 bg-sidebar p-3">
          <div className="mb-2 flex items-center gap-2">
            {empresa.temLogotipo ? (
              <img src={`/api/empresa/logotipo?v=${encodeURIComponent(empresa.versaoDoLogotipo)}`} alt="" className="size-5 object-contain" />
            ) : (
              <span className="size-5 rounded-md bg-primary" />
            )}
            <span className="block h-1.5 w-12 rounded-full bg-foreground/20" />
          </div>
          {itens.map(({ icone: Icone, ativo }, i) => (
            <div key={i} className={cn('flex items-center gap-2 rounded-md px-2 py-1.5', ativo ? 'bg-sidebar-accent' : '')}>
              <Icone className={cn('size-3.5', ativo ? 'text-primary' : 'text-muted-foreground')} />
              <span className={cn('block h-1.5 rounded-full', ativo ? 'w-10 bg-foreground/30' : 'w-9 bg-foreground/10')} />
            </div>
          ))}
        </div>
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <span className="block h-2.5 w-24 rounded-full bg-foreground/25" />
            <Bell className="size-3.5 text-muted-foreground" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5 rounded-md border bg-card p-2.5">
              {traco('50%', true)}
              <span className="block text-sm font-semibold text-primary">12</span>
            </div>
            <div className="space-y-1.5 rounded-md border bg-card p-2.5">
              {traco('60%', true)}
              <span className="block text-sm font-semibold">3</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Novo orçamento</span>
            <span className="rounded-md border px-3 py-1.5 text-xs">Filtrar</span>
          </div>
          <div className="space-y-2 rounded-md border bg-card p-2.5">
            {traco('90%')}
            {traco('75%')}
            {traco('82%')}
          </div>
        </div>
      </div>
    </div>
  );
}

function CondicoesEmMiniatura({ padroes }: { padroes: PreviaPadroes }) {
  const valor = (texto: string, unidade: string) => (texto.trim() ? `${texto.trim()} ${unidade}` : '—');
  const linhas = [
    ['Validade do orçamento', valor(padroes.validade, 'dias')],
    ['Reserva depois de aprovar', valor(padroes.reserva, 'dias')],
    ['Multa por atraso', valor(padroes.multa, '%')],
    ['Juros de mora ao mês', valor(padroes.juros, '%')],
    ['Caução', valor(padroes.caucao, '% do contrato')],
  ];
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <p className="mb-3 text-sm font-semibold">Já vem assim ao criar um orçamento ou contrato</p>
      <dl className="divide-y text-sm">
        {linhas.map(([rotulo, valorDaLinha]) => (
          <div key={rotulo} className="flex items-center justify-between gap-4 py-2">
            <dt className="text-muted-foreground">{rotulo}</dt>
            <dd className="font-medium tabular-nums">{valorDaLinha}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function BackupEmMiniatura({ backup }: { backup: PreviaBackup }) {
  const ligado = backup.pasta.trim().length > 0;
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-3">
        <span className={cn('grid size-10 place-items-center rounded-lg', ligado ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
          <DatabaseBackup className="size-5" />
        </span>
        <div>
          <p className="text-sm font-semibold">Backup automático</p>
          <p className="text-xs text-muted-foreground">{ligado ? 'Ligado' : 'Desligado: escolha uma pasta'}</p>
        </div>
      </div>
      <dl className="divide-y text-sm">
        <div className="flex items-start justify-between gap-4 py-2">
          <dt className="flex items-center gap-1.5 text-muted-foreground">
            <Folder className="size-3.5" /> Pasta
          </dt>
          <dd className="min-w-0 truncate font-mono text-xs font-medium" title={backup.pasta || undefined}>
            {ligado ? backup.pasta : '—'}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4 py-2">
          <dt className="text-muted-foreground">Quando</dt>
          <dd className="font-medium">{ligado ? backup.agenda : '—'}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 py-2">
          <dt className="text-muted-foreground">Cópias guardadas</dt>
          <dd className="font-medium tabular-nums">{ligado && backup.manter > 0 ? backup.manter : '—'}</dd>
        </div>
      </dl>
    </div>
  );
}

export const EMPRESA_VAZIA: PreviaEmpresa = { razaoSocial: '', cnpj: '', endereco: '', telefone: '', email: '', temLogotipo: false, versaoDoLogotipo: '' };
