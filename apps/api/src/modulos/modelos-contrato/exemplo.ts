import type { DadosEmpresaPdf } from '../../pdf/comum';
import type { DadosContrato } from './render';

/** Empresa fictícia para a pré-visualização quando o cliente ainda não preencheu os dados dele. */
export const EMPRESA_EXEMPLO: DadosEmpresaPdf = {
  razaoSocial: 'Locadora Modelo Ltda',
  cnpj: '44.555.666/0001-60',
  endereco: 'Av. Principal, 500 - Industrial - Curitiba/PR',
  telefone: '(41) 3222-0000',
  email: 'contato@locadoramodelo.com.br',
  logotipo: null,
  logotipoMarcaDagua: false,
  rodape: null,
};

/**
 * Contrato fictício usado só na pré-visualização do modelo. Nada aqui é dado real de cliente.
 * Os valores batem com os exemplos do menu de campos (R$ 4.800,00; caução de 30%).
 */
export function contratoDeExemplo(empresa: DadosEmpresaPdf | null, hoje: string): DadosContrato {
  return {
    numero: 'CTR-2026-0001',
    emitidoEm: hoje,
    inicio: '2026-11-01',
    fim: '2026-11-16',
    totalCentavos: 480_000,
    multaAtraso: '50% do valor do contrato',
    jurosMora: '2% ao mês',
    caucao: 'R$ 1.440,00 (mil quatrocentos e quarenta reais)',
    retiradaHora: '09:00',
    caucaoCondicoes: 'devolvida em até 5 dias úteis após a vistoria dos equipamentos',
    condicoesExtras: 'Entrega e retirada dos equipamentos por conta do locatário.',
    observacoes: 'Retirar os equipamentos na loja matriz.',
    cliente: {
      tipo: 'PJ',
      documento: '11222333000181',
      nome: 'Construtora Exemplo Ltda',
      nomeFantasia: 'Exemplo Construções',
      endereco: 'Rua das Obras, 100 - Centro - Curitiba/PR - 80000-000',
      telefone: '4130000000',
      email: 'contato@exemplo.com.br',
    },
    empresa: empresa?.razaoSocial ? empresa : EMPRESA_EXEMPLO,
    itens: [
      { descricao: 'Notebook Latitude 5440', marca: 'Dell', patrimonios: ['NB-0001', 'NB-0002'], quantidade: 2, valorCentavos: 270_000 },
      { descricao: 'Monitor 24" Full HD', marca: 'LG', patrimonios: ['MN-0001'], quantidade: 1, valorCentavos: 52_500 },
      { descricao: 'Switch 24 portas gerenciável', patrimonios: [], quantidade: 2, valorCentavos: 157_500 },
    ],
  };
}
