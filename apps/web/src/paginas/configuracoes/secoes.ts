import type { Permissao, UsuarioDto } from '@locagest/shared';
import { Building2, CircleHelp, Database, Download, History, KeyRound, Mail, Palette, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { pode } from '@/lib/permissoes';

export interface Secao {
  para: string;
  rotulo: string;
  descricao: string;
  icone: LucideIcon;
  /** Permissão do perfil de acesso que libera a seção (o administrador sempre vê). Sem ela, a seção é de todos os usuários. */
  permissao?: Permissao;
  /** Só aparece no aplicativo desktop instalado. */
  soDesktop?: boolean;
}

export interface GrupoDeSecoes {
  titulo: string;
  secoes: Secao[];
}

export const GRUPOS: GrupoDeSecoes[] = [
  {
    titulo: 'Empresa e aparência',
    secoes: [
      { para: 'empresa', rotulo: 'Empresa', descricao: 'Razão social, endereço e logotipo dos documentos', icone: Building2, permissao: 'admin.configuracoes' },
      { para: 'aparencia', rotulo: 'Aparência', descricao: 'Cor de destaque, fonte e cantos do sistema', icone: Palette, permissao: 'admin.configuracoes' },
    ],
  },
  {
    titulo: 'Regras do sistema',
    secoes: [
      { para: 'padroes', rotulo: 'Padrões do sistema', descricao: 'Validade do orçamento, reserva, multa, juros e avisos', icone: SlidersHorizontal, permissao: 'admin.configuracoes' },
      { para: 'email', rotulo: 'E-mail de recuperação', descricao: 'Endereço que recebe o código do "Esqueci a senha"', icone: Mail, permissao: 'admin.configuracoes' },
    ],
  },
  {
    titulo: 'Segurança',
    secoes: [{ para: 'auditoria', rotulo: 'Auditoria', descricao: 'Quem criou ou alterou o quê, e quando', icone: History, permissao: 'admin.auditoria' }],
  },
  {
    titulo: 'Dados',
    secoes: [{ para: 'dados', rotulo: 'Dados e backup', descricao: 'Backup, restauração e local do banco de dados', icone: Database, permissao: 'admin.dados' }],
  },
  {
    titulo: 'Aplicativo',
    secoes: [
      { para: 'licenca', rotulo: 'Licença', descricao: 'Chave de ativação e liberação deste computador', icone: KeyRound, permissao: 'admin.configuracoes', soDesktop: true },
      { para: 'atualizacao', rotulo: 'Atualização', descricao: 'Versão instalada e busca por versão nova', icone: Download, permissao: 'admin.configuracoes', soDesktop: true },
    ],
  },
  {
    titulo: 'Ajuda',
    secoes: [{ para: 'ajuda', rotulo: 'Ajuda', descricao: 'Manuais de uso do sistema, para ler aqui ou baixar em PDF', icone: CircleHelp }],
  },
];

/** Os grupos com o que existe neste ambiente e o que o perfil libera (sem as seções só do desktop quando roda no navegador). */
export function gruposVisiveis(desktop: boolean, usuario?: UsuarioDto | null): GrupoDeSecoes[] {
  return GRUPOS.map((g) => ({ ...g, secoes: g.secoes.filter((s) => (!s.soDesktop || desktop) && (!s.permissao || pode(usuario, s.permissao))) })).filter((g) => g.secoes.length > 0);
}

export const todasAsSecoes = (): Secao[] => GRUPOS.flatMap((g) => g.secoes);
