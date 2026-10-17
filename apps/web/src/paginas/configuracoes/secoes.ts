import { Building2, Database, Download, History, KeyRound, Mail, Palette, SlidersHorizontal, type LucideIcon } from 'lucide-react';

export interface Secao {
  para: string;
  rotulo: string;
  descricao: string;
  icone: LucideIcon;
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
      { para: 'empresa', rotulo: 'Empresa', descricao: 'Razão social, endereço e logotipo dos documentos', icone: Building2 },
      { para: 'aparencia', rotulo: 'Aparência', descricao: 'Cor de destaque, fonte e cantos do sistema', icone: Palette },
    ],
  },
  {
    titulo: 'Regras do sistema',
    secoes: [
      { para: 'padroes', rotulo: 'Padrões do sistema', descricao: 'Validade do orçamento, reserva, multa, juros e avisos', icone: SlidersHorizontal },
      { para: 'email', rotulo: 'E-mail de recuperação', descricao: 'Endereço que recebe o código do "Esqueci a senha"', icone: Mail },
    ],
  },
  {
    titulo: 'Segurança',
    secoes: [{ para: 'auditoria', rotulo: 'Auditoria', descricao: 'Quem criou ou alterou o quê, e quando', icone: History }],
  },
  {
    titulo: 'Dados',
    secoes: [{ para: 'dados', rotulo: 'Dados e backup', descricao: 'Backup, restauração e local do banco de dados', icone: Database }],
  },
  {
    titulo: 'Aplicativo',
    secoes: [
      { para: 'licenca', rotulo: 'Licença', descricao: 'Chave de ativação e liberação deste computador', icone: KeyRound, soDesktop: true },
      { para: 'atualizacao', rotulo: 'Atualização', descricao: 'Versão instalada e busca por versão nova', icone: Download, soDesktop: true },
    ],
  },
];

/** Os grupos com o que existe neste ambiente (sem as seções só do desktop quando roda no navegador). */
export function gruposVisiveis(desktop: boolean): GrupoDeSecoes[] {
  return GRUPOS.map((g) => ({ ...g, secoes: g.secoes.filter((s) => !s.soDesktop || desktop) })).filter((g) => g.secoes.length > 0);
}

export const todasAsSecoes = (): Secao[] => GRUPOS.flatMap((g) => g.secoes);
