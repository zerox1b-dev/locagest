/**
 * Dados fictícios para desenvolvimento: uma locadora de equipamentos de TI de grande porte, com catálogo, clientes,
 * quatro usuários e um histórico de orçamentos e contratos (encerrados, ativos, vencendo, vencidos, arquivados...).
 *
 * Tudo passa pela API em processo (as mesmas regras do sistema: reserva de estoque, numeração, PDFs), com um relógio
 * simulado para o histórico nascer com datas passadas. Todos os nomes, documentos e contatos são inventados.
 *
 * Uso (na pasta apps/api; o banco precisa ter o administrador criado, ou seja, o primeiro acesso já foi feito):
 *   DATA_DIR=<pasta dos dados> pnpm exec tsx scripts/dados-demo.ts
 * Se o banco já tem clientes, o script não faz nada (não duplica). Nunca aponte para os dados reais de um cliente.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { comporPeriodo, somarDias } from '@locagest/shared';
import { criarApp } from '../src/app';
import { ArmazenamentoEmDisco } from '../src/armazenamento/armazenamento';
import { abrirBanco } from '../src/db/conexao';
import { aplicarMigrations } from '../src/db/migrar';
import { usuarios } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { SessoesRepositorio } from '../src/modulos/auth/sessoes';
import { garantirModeloPadrao } from '../src/modulos/modelos-contrato/modelo-padrao';
import { GeradorPdfChromium } from '../src/pdf/gerador';

const dataDir = process.env.DATA_DIR;
if (!dataDir) throw new Error('Informe DATA_DIR (a pasta dos dados de teste).');
if (/AppData[\\/]Roaming[\\/]LocaGest/i.test(dataDir) || /apps[\\/]api[\\/]data/i.test(dataDir)) {
  throw new Error('Esta pasta parece ser de dados reais. Use uma pasta de teste (ex.: o temp).');
}

const SENHA_DEMO = 'LocaGest@2026';

// ---------- Ambiente ----------

const { db } = abrirBanco(join(dataDir, 'locagest.db'));
aplicarMigrations(db);
garantirModeloPadrao(db);

let agora = new Date();
const relogio = () => new Date(agora);
const hoje = agora.toISOString().slice(0, 10);
const noDia = (iso: string, hora = 10) => (agora = new Date(`${iso}T${String(hora).padStart(2, '0')}:00:00`));

const gerador = new GeradorPdfChromium();
const app = criarApp(db, { sessaoHoras: 2, dataDir }, { armazenamento: new ArmazenamentoEmDisco(join(dataDir, 'storage')), gerador, relogio });

const admin = app.usuariosRepo.listar().find((u) => u.perfil === 'admin' && u.ativo);
if (!admin) throw new Error('O banco não tem administrador. Faça o primeiro acesso do app antes.');
const sessoes = new SessoesRepositorio(db, 2 * 3600_000);
const { token } = sessoes.criar(admin.id);

async function http<T = any>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, corpo?: unknown): Promise<T> {
  const r = await app.fastify.inject({ method: metodo, url, payload: corpo as object | undefined, cookies: { locagest_sessao: token } });
  if (r.statusCode >= 400) throw new Error(`${metodo} ${url} -> ${r.statusCode} ${r.body.slice(0, 400)}`);
  return (r.body ? r.json() : null) as T;
}
const tentar = async <T>(rotulo: string, f: () => Promise<T>): Promise<T | null> => {
  try {
    return await f();
  } catch (e) {
    console.log(`  ! pulou ${rotulo}: ${(e as Error).message.slice(0, 160)}`);
    return null;
  }
};

if (((await http('GET', '/api/clientes?porPagina=1')) as { total: number }).total > 0) {
  console.log('O banco já tem clientes: nada foi feito.');
  process.exit(0);
}

// ---------- Aleatório repetível e geradores de documento ----------

let semente = 20261020;
const aleatorio = () => {
  semente = (semente + 0x6d2b79f5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const entre = (a: number, b: number) => a + Math.floor(aleatorio() * (b - a + 1));
const sortear = <T>(l: readonly T[]): T => l[entre(0, l.length - 1)]!;
const embaralhar = <T>(l: readonly T[]): T[] => [...l].sort(() => aleatorio() - 0.5);

function dvCpf(d: number[]): number {
  const s = d.reduce((a, n, i) => a + n * (d.length + 1 - i), 0);
  const r = (s * 10) % 11;
  return r === 10 ? 0 : r;
}
function cpfFicticio(): string {
  const b = Array.from({ length: 9 }, () => entre(0, 9));
  if (new Set(b).size === 1) b[0] = (b[0]! + 1) % 10;
  const d1 = dvCpf(b);
  return [...b, d1, dvCpf([...b, d1])].join('');
}
function dvCnpj(d: number[]): number {
  const pesos = d.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const r = d.reduce((a, n, i) => a + n * pesos[i]!, 0) % 11;
  return r < 2 ? 0 : 11 - r;
}
function cnpjFicticio(): string {
  const b = [...Array.from({ length: 8 }, () => entre(0, 9)), 0, 0, 0, 1];
  const d1 = dvCnpj(b);
  return [...b, d1, dvCnpj([...b, d1])].join('');
}
const telefone = (ddd: string) => `${ddd}${entre(3, 4) === 3 ? '3' : '9'}${String(entre(1000000, 9999999))}`.slice(0, 11);

const CIDADES: { cidade: string; uf: string; ddd: string; ceps: string[]; ruas: string[]; bairros: string[] }[] = [
  { cidade: 'São Paulo', uf: 'SP', ddd: '11', ceps: ['01310100', '04538132', '05425070', '01452001'], ruas: ['Avenida Paulista', 'Avenida Brigadeiro Faria Lima', 'Rua Vergueiro', 'Avenida Rebouças'], bairros: ['Bela Vista', 'Itaim Bibi', 'Pinheiros', 'Jardim Paulista'] },
  { cidade: 'Campinas', uf: 'SP', ddd: '19', ceps: ['13015904', '13024000'], ruas: ['Avenida Francisco Glicério', 'Rua Barão de Jaguara'], bairros: ['Centro', 'Cambuí'] },
  { cidade: 'Rio de Janeiro', uf: 'RJ', ddd: '21', ceps: ['20031170', '22250040'], ruas: ['Avenida Rio Branco', 'Rua Voluntários da Pátria'], bairros: ['Centro', 'Botafogo'] },
  { cidade: 'Belo Horizonte', uf: 'MG', ddd: '31', ceps: ['30130010', '30140071'], ruas: ['Avenida Afonso Pena', 'Rua da Bahia'], bairros: ['Centro', 'Funcionários'] },
  { cidade: 'Curitiba', uf: 'PR', ddd: '41', ceps: ['80010000', '80250104'], ruas: ['Rua XV de Novembro', 'Avenida Sete de Setembro'], bairros: ['Centro', 'Batel'] },
  { cidade: 'Porto Alegre', uf: 'RS', ddd: '51', ceps: ['90010150', '90480000'], ruas: ['Avenida Borges de Medeiros', 'Rua dos Andradas'], bairros: ['Centro Histórico', 'Moinhos de Vento'] },
  { cidade: 'Brasília', uf: 'DF', ddd: '61', ceps: ['70040010', '70070100'], ruas: ['SCS Quadra 2', 'SHS Quadra 6'], bairros: ['Asa Sul', 'Asa Norte'] },
  { cidade: 'Salvador', uf: 'BA', ddd: '71', ceps: ['40015000', '41820021'], ruas: ['Avenida Tancredo Neves', 'Rua Chile'], bairros: ['Caminho das Árvores', 'Centro'] },
];
function enderecoDe(c: (typeof CIDADES)[number]) {
  return {
    cep: sortear(c.ceps),
    logradouro: sortear(c.ruas),
    numero: String(entre(10, 2500)),
    complemento: aleatorio() > 0.6 ? `Sala ${entre(1, 40)}${entre(1, 15)}` : null,
    bairro: sortear(c.bairros),
    cidade: c.cidade,
    uf: c.uf,
  };
}

// ---------- Empresa ----------

console.log('Empresa...');
const sede = CIDADES[0]!;
await http('PUT', '/api/empresa', {
  razaoSocial: 'Nexora Soluções em Tecnologia Ltda',
  cnpj: cnpjFicticio(),
  telefone: '1130045500',
  email: 'contato@nexora.example.com',
  endereco: 'Avenida das Nações Unidas, 14401, Torre Sul, Chácara Santo Antônio, São Paulo/SP',
  rodape: 'Nexora Soluções em Tecnologia | Locação de equipamentos de TI | (11) 3004-5500',
  cnaeDivisao: '77',
  logotipoMarcaDagua: true,
});

// ---------- Perfis e usuários ----------

console.log('Usuários...');
const perfisExistentes = (await http<{ id: number; nome: string; padrao: boolean }[]>('GET', '/api/perfis')) ?? [];
async function perfil(nome: string, descricao: string, permissoes: string[]): Promise<number> {
  const achado = perfisExistentes.find((p) => p.nome.toLowerCase() === nome.toLowerCase());
  if (achado) return achado.id;
  return (await http<{ id: number }>('POST', '/api/perfis', { nome, descricao, permissoes })).id;
}
const perfilBasico = perfisExistentes.find((p) => p.padrao)?.id ?? (await perfil('Usuário', 'Operação do dia a dia.', ['produtos.criar', 'orcamentos.excluir']));
const perfilEstoque = await perfil('Estoque e catálogo', 'Cuida do catálogo, das unidades e da manutenção dos equipamentos.', ['produtos.criar', 'produtos.editar', 'produtos.excluir']);
const perfilGestao = await perfil('Gestão comercial', 'Comercial sênior: catálogo, modelos de contrato e exclusão de arquivados.', [
  'produtos.criar',
  'produtos.editar',
  'modelos_contrato.editar',
  'modelos_contrato.excluir',
  'orcamentos.excluir',
  'contratos.excluir',
]);

const novosUsuarios = [
  { nome: 'Marina Albuquerque', login: 'marina.albuquerque', perfil: 'admin' as const, perfilAcessoId: null, email: 'marina.albuquerque@nexora.example.com', papel: 'administradora (diretoria)' },
  { nome: 'Rafael Torres', login: 'rafael.torres', perfil: 'usuario' as const, perfilAcessoId: perfilGestao, email: 'rafael.torres@nexora.example.com', papel: 'usuário, perfil Gestão comercial' },
  { nome: 'Camila Duarte', login: 'camila.duarte', perfil: 'usuario' as const, perfilAcessoId: perfilEstoque, email: 'camila.duarte@nexora.example.com', papel: 'usuário, perfil Estoque e catálogo' },
  { nome: 'Bruno Nogueira', login: 'bruno.nogueira', perfil: 'usuario' as const, perfilAcessoId: perfilBasico, email: 'bruno.nogueira@nexora.example.com', papel: 'usuário, perfil básico (Usuário)' },
];
for (const u of novosUsuarios) {
  const criado = await http<{ id: number }>('POST', '/api/usuarios', { nome: u.nome, login: u.login, perfil: u.perfil, perfilAcessoId: u.perfilAcessoId, email: u.email, senhaProvisoria: SENHA_DEMO });
  db.update(usuarios).set({ trocarSenha: false }).where(eq(usuarios.id, criado.id)).run();
}
const arquivoSenhas = join(dirname(dataDir), 'usuarios-demo.txt');
mkdirSync(dirname(arquivoSenhas), { recursive: true });
writeFileSync(arquivoSenhas, ['Usuários de demonstração (dados fictícios, só para desenvolvimento)', `Senha de todos: ${SENHA_DEMO}`, '', ...novosUsuarios.map((u) => `${u.login}  (${u.papel})`), ''].join('\n'));

// ---------- Catálogo ----------

console.log('Catálogo...');
const NOMES_CATEGORIAS = ['Notebooks', 'Desktops e workstations', 'Monitores', 'Servidores e armazenamento', 'Redes e conectividade', 'Impressoras e etiquetas', 'Tablets e mobilidade', 'Audiovisual e videoconferência', 'Periféricos e acessórios', 'Energia e proteção'] as const;
const categoriaId = new Map<string, number>();
for (const nome of NOMES_CATEGORIAS) categoriaId.set(nome, (await http<{ id: number }>('POST', '/api/categorias', { nome })).id);

interface ProdutoDef {
  prefixo: string;
  nome: string;
  marca: string;
  categoria: (typeof NOMES_CATEGORIAS)[number];
  descricao: string;
  /** Unidades (por patrimônio) ou quantidade total. */
  qtd: number;
  controle: 'unidade' | 'quantidade';
  /** Em reais: mensal, quinzenal, semanal, diária. */
  preco: [number, number, number, number];
}
const P = (prefixo: string, nome: string, marca: string, categoria: ProdutoDef['categoria'], descricao: string, qtd: number, controle: ProdutoDef['controle'], preco: ProdutoDef['preco']): ProdutoDef => ({ prefixo, nome, marca, categoria, descricao, qtd, controle, preco });
const CATALOGO: ProdutoDef[] = [
  P('NOT', 'Notebook Latitude 5440 i7 16 GB 512 GB SSD', 'Dell', 'Notebooks', 'Notebook corporativo 14", Windows 11 Pro, bateria de 3 células.', 60, 'unidade', [890, 520, 300, 55]),
  P('NTP', 'Notebook ThinkPad T14 Gen 4 i5 16 GB 256 GB SSD', 'Lenovo', 'Notebooks', 'Notebook corporativo 14", Windows 11 Pro, leitor biométrico.', 45, 'unidade', [820, 480, 280, 50]),
  P('NMB', 'MacBook Pro 14" M3 Pro 18 GB 512 GB', 'Apple', 'Notebooks', 'Notebook para criação e desenvolvimento, macOS.', 18, 'unidade', [1950, 1150, 640, 120]),
  P('NHP', 'Notebook ProBook 450 G10 i5 8 GB 256 GB SSD', 'HP', 'Notebooks', 'Notebook de entrada para eventos e treinamentos, 15,6".', 80, 'unidade', [640, 380, 220, 40]),
  P('WKS', 'Workstation Precision 3660 i9 64 GB RTX A2000', 'Dell', 'Desktops e workstations', 'Estação de trabalho para engenharia, CAD e renderização.', 14, 'unidade', [2400, 1400, 780, 150]),
  P('DSK', 'Desktop OptiPlex 7010 Micro i5 16 GB 256 GB SSD', 'Dell', 'Desktops e workstations', 'Mini PC corporativo, suporta monitor externo e VESA.', 70, 'unidade', [520, 310, 175, 32]),
  P('ALL', 'All-in-One EliteOne 840 G9 i5 16 GB', 'HP', 'Desktops e workstations', 'Computador tudo em um com tela de 23,8".', 22, 'unidade', [740, 440, 250, 45]),
  P('MON', 'Monitor P2423 24" Full HD IPS', 'Dell', 'Monitores', 'Monitor corporativo com ajuste de altura e rotação.', 240, 'quantidade', [160, 95, 55, 10]),
  P('MLG', 'Monitor UltraFine 27" 4K UHD', 'LG', 'Monitores', 'Monitor 4K IPS com USB-C e 99% sRGB.', 90, 'quantidade', [290, 170, 98, 18]),
  P('MSG', 'Monitor Curvo Odyssey 32" QHD', 'Samsung', 'Monitores', 'Monitor curvo 32" para operação e análise de dados.', 30, 'quantidade', [340, 200, 115, 22]),
  P('SRV', 'Servidor PowerEdge R750 2x Xeon Silver 128 GB', 'Dell', 'Servidores e armazenamento', 'Servidor rack 2U com 8 baias, fonte redundante e iDRAC.', 12, 'unidade', [4800, 2800, 1550, 300]),
  P('SHP', 'Servidor ProLiant DL380 Gen10 Plus 128 GB', 'HPE', 'Servidores e armazenamento', 'Servidor rack 2U com iLO Advanced e fonte redundante.', 10, 'unidade', [4600, 2700, 1500, 290]),
  P('NAS', 'NAS DiskStation DS1621+ 6 baias 48 TB', 'Synology', 'Servidores e armazenamento', 'Armazenamento em rede com 6 discos de 8 TB.', 8, 'unidade', [1900, 1100, 620, 120]),
  P('SWT', 'Switch Catalyst 2960-X 48 portas PoE', 'Cisco', 'Redes e conectividade', 'Switch gerenciável 48 portas Gigabit PoE+ com 4 uplinks.', 25, 'unidade', [1250, 730, 410, 80]),
  P('APU', 'Access Point U6 Pro Wi-Fi 6', 'Ubiquiti', 'Redes e conectividade', 'Ponto de acesso Wi-Fi 6 para eventos e filiais, PoE.', 80, 'unidade', [260, 150, 85, 16]),
  P('FWL', 'Firewall FortiGate 60F', 'Fortinet', 'Redes e conectividade', 'Firewall de próxima geração com licença UTP.', 16, 'unidade', [980, 570, 320, 62]),
  P('ROT', 'Roteador 4G/5G Industrial R1520', 'Teltonika', 'Redes e conectividade', 'Roteador celular para links de contingência e canteiros.', 40, 'unidade', [420, 245, 140, 27]),
  P('IMP', 'Impressora LaserJet Enterprise M507dn', 'HP', 'Impressoras e etiquetas', 'Laser monocromática A4, duplex, 43 ppm, rede.', 35, 'unidade', [380, 220, 125, 24]),
  P('IML', 'Multifuncional EcoTank L6270 Wi-Fi', 'Epson', 'Impressoras e etiquetas', 'Multifuncional tanque de tinta com duplex e Wi-Fi.', 28, 'unidade', [210, 125, 70, 14]),
  P('ZBR', 'Impressora de Etiquetas ZT411 300 dpi', 'Zebra', 'Impressoras e etiquetas', 'Impressora industrial de etiquetas térmicas.', 20, 'unidade', [880, 515, 290, 56]),
  P('IPD', 'iPad 10ª geração 64 GB Wi-Fi', 'Apple', 'Tablets e mobilidade', 'Tablet para atendimento, check-in e levantamento em campo.', 120, 'unidade', [360, 210, 120, 24]),
  P('TAB', 'Galaxy Tab S9 FE 128 GB', 'Samsung', 'Tablets e mobilidade', 'Tablet Android corporativo com caneta S Pen.', 60, 'unidade', [310, 180, 105, 20]),
  P('COL', 'Coletor de Dados TC21 Android', 'Zebra', 'Tablets e mobilidade', 'Coletor móvel com leitor de código de barras 2D.', 75, 'unidade', [480, 280, 160, 30]),
  P('PRJ', 'Projetor PowerLite L730U WUXGA 7000 lm', 'Epson', 'Audiovisual e videoconferência', 'Projetor laser para auditórios e eventos.', 22, 'unidade', [1450, 850, 480, 95]),
  P('TV5', 'Smart TV Crystal UHD 55"', 'Samsung', 'Audiovisual e videoconferência', 'Televisor 55" com suporte de piso para salas de reunião.', 40, 'unidade', [520, 300, 170, 34]),
  P('VCR', 'Barra de Videoconferência Rally Bar', 'Logitech', 'Audiovisual e videoconferência', 'Solução de videoconferência all-in-one para salas médias.', 26, 'unidade', [1150, 670, 380, 75]),
  P('HDS', 'Headset Evolve2 65 USB-A', 'Jabra', 'Audiovisual e videoconferência', 'Headset sem fio com cancelamento de ruído.', 300, 'quantidade', [75, 44, 25, 5]),
  P('DOC', 'Docking Station WD19S 130 W', 'Dell', 'Periféricos e acessórios', 'Dock USB-C com saída para dois monitores e rede.', 220, 'quantidade', [95, 56, 32, 6]),
  P('KTM', 'Kit Teclado e Mouse sem fio MK545', 'Logitech', 'Periféricos e acessórios', 'Kit sem fio ABNT2, pilhas incluídas.', 520, 'quantidade', [32, 19, 11, 2]),
  P('WBC', 'Webcam C920 HD Pro', 'Logitech', 'Periféricos e acessórios', 'Webcam Full HD com microfone estéreo.', 180, 'quantidade', [48, 28, 16, 3]),
  P('NBK', 'Nobreak Smart-UPS 1500 VA 120 V', 'APC', 'Energia e proteção', 'Nobreak senoidal para racks e estações críticas.', 55, 'unidade', [340, 200, 115, 22]),
  P('EST', 'Estabilizador e Filtro de Linha 8 tomadas', 'Intelbras', 'Energia e proteção', 'Filtro de linha com proteção contra surtos.', 400, 'quantidade', [18, 11, 6, 1.2]),
];

interface ProdutoCriado extends ProdutoDef {
  id: number;
  unidadeIds: number[];
}
const produtos: ProdutoCriado[] = [];
const patrimonios = new Map<number, string | null>();
let seqPatrimonio = 10000;
for (const p of CATALOGO) {
  const centavos = (r: number) => Math.round(r * 100);
  const patrimoniado = p.controle === 'unidade' && p.qtd <= 100 && p.preco[0] >= 300;
  const criado = await http<{ id: number }>('POST', '/api/produtos', {
    nome: p.nome,
    categoriaId: categoriaId.get(p.categoria),
    marca: p.marca,
    descricao: p.descricao,
    observacoes: null,
    prefixo: p.prefixo,
    controle: p.controle,
    patrimoniado,
    quantidadeTotal: p.controle === 'quantidade' ? p.qtd : 0,
    precos: { mensal: centavos(p.preco[0]), quinzenal: centavos(p.preco[1]), semanal: centavos(p.preco[2]), diaria: centavos(p.preco[3]), meia_diaria: null, hora: null },
    ativo: true,
  });
  const unidadeIds: number[] = [];
  if (p.controle === 'unidade') {
    for (let i = 0; i < p.qtd; i += 200) {
      const lote = Array.from({ length: Math.min(200, p.qtd - i) }, () => ({ patrimonio: patrimoniado ? `NX-${++seqPatrimonio}` : null, observacoes: null }));
      await http('POST', `/api/produtos/${criado.id}/unidades`, { unidades: lote });
    }
    const lista = await http<{ itens: { id: number; patrimonio: string | null }[] }>('GET', `/api/produtos/${criado.id}/unidades?porPagina=100`);
    for (const u of lista.itens) {
      unidadeIds.push(u.id);
      patrimonios.set(u.id, u.patrimonio);
    }
  }
  produtos.push({ ...p, id: criado.id, unidadeIds });
}
console.log(`  ${produtos.length} produtos`);

// Alguns equipamentos fora de circulação (manutenção e baixa), como numa operação real.
async function ajustarEstado(produto: ProdutoCriado, quantas: number, estado: 'manutencao' | 'baixa') {
  const alvo = produto.unidadeIds.splice(produto.unidadeIds.length - quantas, quantas);
  for (const id of alvo) {
    await http('PUT', `/api/unidades/${id}`, { patrimonio: patrimonios.get(id) ?? null, estado, observacoes: estado === 'manutencao' ? 'Aguardando peça do fabricante.' : 'Equipamento fora de linha, baixado do inventário.' });
  }
}
for (const [prefixo, manut, baixa] of [['NOT', 4, 1], ['NTP', 3, 0], ['DSK', 3, 2], ['IMP', 2, 1], ['SWT', 1, 0], ['PRJ', 2, 0], ['IPD', 5, 2], ['NHP', 6, 3]] as const) {
  const prod = produtos.find((p) => p.prefixo === prefixo);
  if (!prod) continue;
  await tentar(`estado de ${prefixo}`, async () => {
    if (manut > 0) await ajustarEstado(prod, manut, 'manutencao');
    if (baixa > 0) await ajustarEstado(prod, baixa, 'baixa');
  });
}

// ---------- Clientes ----------

console.log('Clientes...');
const EMPRESAS = [
  'Vértice Engenharia e Construções', 'Atlântica Logística Integrada', 'Grupo Meridiano Educacional', 'Clínica Horizonte Saúde', 'Banco Estrela do Sul Investimentos',
  'Alvorada Agroindustrial', 'Cobalto Mineração', 'Prisma Advocacia e Consultoria', 'Ondas Telecom', 'Faro Seguros e Previdência',
  'Montanha Energia Renovável', 'Nova Era Varejo', 'Quasar Biotecnologia', 'Sinergia Contabilidade Empresarial', 'Polaris Aviação Executiva',
  'Magnólia Hotéis e Resorts', 'Titânia Indústria Metalúrgica', 'Aurora Mídia e Eventos', 'Cedro Construtora e Incorporadora', 'Delta Farma Distribuidora',
  'Orbital Serviços Digitais', 'Ipê Alimentos',
];
const SUFIXOS_PJ = ['Ltda', 'S/A', 'Ltda', 'EIRELI', 'Ltda'];
const NOMES = ['Ana', 'Carlos', 'Beatriz', 'Eduardo', 'Fernanda', 'Gustavo', 'Helena', 'Igor', 'Juliana', 'Leonardo', 'Mariana', 'Nelson', 'Patrícia', 'Renato', 'Sofia', 'Thiago', 'Vanessa', 'Wagner'];
const SOBRENOMES = ['Almeida', 'Barbosa', 'Cardoso', 'Dias', 'Esteves', 'Ferraz', 'Guimarães', 'Henriques', 'Ibrahim', 'Jardim', 'Klein', 'Lacerda', 'Moreira', 'Neves', 'Oliveira', 'Pacheco', 'Queiroz', 'Ramos', 'Siqueira', 'Teixeira'];
const CARGOS = ['Gerente de TI', 'Coordenadora de Infraestrutura', 'Analista de Compras', 'Diretor Administrativo', 'Gestora de Eventos', 'Supervisor de Operações'];
const nomeCompleto = () => `${sortear(NOMES)} ${sortear(SOBRENOMES)} ${sortear(SOBRENOMES)}`;
const emailDe = (nome: string, dominio: string) => `${nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(' ').slice(0, 2).join('.')}@${dominio}`;

const clientes: { id: number; nome: string; tipo: 'PF' | 'PJ' }[] = [];
for (const [i, base] of EMPRESAS.entries()) {
  const cidade = CIDADES[i % CIDADES.length]!;
  const dominio = `${base.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(' ')[0]}.example.com.br`;
  const contatos = Array.from({ length: entre(1, 2) }, () => {
    const n = nomeCompleto();
    return { nome: n, cargo: sortear(CARGOS), telefone: telefone(cidade.ddd), email: emailDe(n, dominio) };
  });
  const c = await tentar(`cliente ${base}`, () =>
    http<{ id: number }>('POST', '/api/clientes', {
      tipo: 'PJ',
      documento: cnpjFicticio(),
      nome: `${base} ${sortear(SUFIXOS_PJ)}`,
      nomeFantasia: base,
      email: `compras@${dominio}`,
      telefone: telefone(cidade.ddd),
      endereco: enderecoDe(cidade),
      contatos,
      observacoes: aleatorio() > 0.7 ? 'Cliente corporativo com faturamento mensal consolidado.' : null,
      ativo: true,
    }),
  );
  if (c) clientes.push({ id: c.id, nome: base, tipo: 'PJ' });
}
for (let i = 0; i < 8; i++) {
  const cidade = sortear(CIDADES);
  const nome = nomeCompleto();
  const c = await tentar(`cliente ${nome}`, () =>
    http<{ id: number }>('POST', '/api/clientes', {
      tipo: 'PF',
      documento: cpfFicticio(),
      nome,
      nomeFantasia: null,
      rg: String(entre(10000000, 49999999)),
      email: emailDe(nome, 'email.example.com'),
      telefone: telefone(cidade.ddd),
      endereco: enderecoDe(cidade),
      contatos: [],
      observacoes: i % 3 === 0 ? 'Profissional autônomo, locação para eventos.' : null,
      ativo: true,
    }),
  );
  if (c) clientes.push({ id: c.id, nome, tipo: 'PF' });
}
console.log(`  ${clientes.length} clientes`);

// ---------- Orçamentos e contratos ----------

const modelo = (await http<{ itens: { id: number }[] }>('GET', '/api/modelos-contrato?porPagina=5')).itens[0]!;
const centavosDe = (p: ProdutoCriado) => ({ mensal: Math.round(p.preco[0] * 100), quinzenal: Math.round(p.preco[1] * 100), semanal: Math.round(p.preco[2] * 100), diaria: Math.round(p.preco[3] * 100) });

interface ItemPlano {
  produto: ProdutoCriado;
  quantidade: number;
}
/** Itens com os períodos já compostos a partir das datas (mensal, quinzenal, semanal e diária). */
function montarItens(plano: ItemPlano[], inicio: string, fim: string) {
  const comp = comporPeriodo(inicio, fim)!;
  let subtotal = 0;
  const itens = plano.map(({ produto, quantidade }) => {
    const preco = centavosDe(produto);
    const periodos = (
      [
        ['mensal', comp.meses],
        ['quinzenal', comp.quinzenas],
        ['semanal', comp.semanas],
        ['diaria', comp.dias],
      ] as const
    )
      .filter(([, q]) => q > 0)
      .map(([periodo, q]) => ({ periodo, quantidade: q, valorUnitarioCentavos: preco[periodo] }));
    subtotal += quantidade * periodos.reduce((a, p) => a + p.quantidade * p.valorUnitarioCentavos, 0);
    return { produtoId: produto.id, quantidade, descontoCentavos: 0, periodos };
  });
  return { itens, subtotal };
}
function planoAleatorio(): ItemPlano[] {
  const quantos = entre(2, 5);
  return embaralhar(produtos)
    .slice(0, quantos)
    .map((produto) => {
      const unidade = produto.controle === 'unidade';
      const teto = unidade ? Math.min(12, Math.max(2, Math.floor(produto.unidadeIds.length / 3))) : Math.min(60, Math.floor(produto.qtd / 4));
      return { produto, quantidade: entre(1, Math.max(1, teto)) };
    });
}
const DURACOES = [1, 2, 3, 5, 7, 10, 14, 15, 21, 30, 30, 45, 60, 90, 120, 180];
const descontoSobre = (subtotal: number) => (aleatorio() > 0.55 ? Math.round((subtotal * sortear([0.03, 0.05, 0.08, 0.1])) / 100) * 100 : 0);
const entregaDe = () => (aleatorio() > 0.5 ? sortear([12000, 18000, 25000, 38000, 60000]) : 0);

async function escolherUnidades(itens: ReturnType<typeof montarItens>['itens'], plano: ItemPlano[], inicio: string, fim: string, ignorarContratoId?: number) {
  const saida = [];
  for (const [i, it] of itens.entries()) {
    const produto = plano[i]!.produto;
    if (produto.controle !== 'unidade') {
      saida.push({ ...it, unidadeIds: [] as number[] });
      continue;
    }
    const livres = await http<{ itens: { id: number }[] }>('GET', `/api/contratos/unidades-livres?produtoId=${produto.id}&inicio=${inicio}&fim=${fim}&porPagina=500${ignorarContratoId ? `&ignorarContratoId=${ignorarContratoId}` : ''}`);
    if (livres.itens.length < it.quantidade) throw new Error(`sem unidades livres de ${produto.nome}`);
    saida.push({ ...it, unidadeIds: livres.itens.slice(0, it.quantidade).map((u) => u.id) });
  }
  return saida;
}

const TESTEMUNHAS = [
  { nome: 'Paulo Sérgio Mendonça', cpf: cpfFicticio() },
  { nome: 'Larissa Cavalcanti Rocha', cpf: cpfFicticio() },
];
const CONDICOES_EXTRAS = [
  'O locatário responde pela guarda e conservação dos equipamentos durante todo o período de locação.',
  'Suporte técnico remoto incluído em horário comercial; visitas presenciais conforme tabela vigente.',
  'Em caso de dano, perda ou roubo, o locatário reembolsa o valor de reposição de mercado.',
];

interface PlanoContrato {
  criadoEm: string;
  inicio: string;
  fim: string;
  /** Como termina até hoje. */
  destino: 'encerrado' | 'ativo' | 'gerado' | 'rascunho' | 'cancelado';
  arquivar?: boolean;
  deOrcamento?: boolean;
}

async function contrato(plano: PlanoContrato, orcamentoId: number | null, itensPlano: ItemPlano[], clienteId: number) {
  const { itens, subtotal } = montarItens(itensPlano, plano.inicio, plano.fim);
  noDia(plano.criadoEm);
  const comUnidades = await escolherUnidades(itens, itensPlano, plano.inicio, plano.fim);
  const desconto = descontoSobre(subtotal);
  const criado = await http<{ id: number; numero: string }>('POST', '/api/contratos', {
    clienteId,
    orcamentoId,
    inicioEm: plano.inicio,
    vencimentoEm: plano.fim,
    descontoCentavos: desconto,
    entregaCentavos: entregaDe(),
    itens: comUnidades,
  });
  if (plano.destino === 'rascunho') return criado;
  await http('PUT', `/api/contratos/${criado.id}/condicoes`, {
    modeloId: modelo.id,
    condicoes: {
      retiradaHora: aleatorio() > 0.5 ? sortear(['08:00', '09:00', '10:00', '14:00']) : null,
      multaTipo: 'percentual',
      multaValor: sortear([1000, 2000]),
      jurosMoraBp: sortear([100, 150, 200]),
      caucaoCentavos: aleatorio() > 0.5 ? Math.round((subtotal * 0.2) / 100) * 100 : null,
      caucaoCondicoes: 'Devolvida em até 10 dias úteis após a devolução dos equipamentos, sem avarias.',
      condicoesExtras: sortear(CONDICOES_EXTRAS),
      observacoes: null,
    },
  });
  await http('PUT', `/api/contratos/${criado.id}/testemunhas`, { testemunhas: aleatorio() > 0.4 ? TESTEMUNHAS : [] });
  if (plano.destino === 'cancelado') {
    await http('POST', `/api/contratos/${criado.id}/cancelar`);
    return criado;
  }
  await http('POST', `/api/contratos/${criado.id}/gerar-pdf`);
  if (plano.destino === 'gerado') return criado;
  noDia(plano.inicio, 9);
  await http('POST', `/api/contratos/${criado.id}/ativar`);
  if (plano.destino === 'encerrado') {
    noDia(somarDias(plano.fim, entre(0, 2)), 16);
    const devolucao = aleatorio() > 0.85 ? { itens: await itensComAvaria(criado.id) } : {};
    await http('POST', `/api/contratos/${criado.id}/encerrar`, devolucao);
    if (plano.arquivar) {
      noDia(somarDias(plano.fim, 5));
      await http('POST', `/api/contratos/${criado.id}/arquivar`);
    }
  }
  return criado;
}
async function itensComAvaria(contratoId: number) {
  const c = await http<{ itens: { id: number; controle: string; unidades: { id: number }[] }[] }>('GET', `/api/contratos/${contratoId}`);
  const alvo = c.itens.find((i) => i.controle === 'unidade' && i.unidades.length > 0);
  return alvo ? [{ itemId: alvo.id, unidades: [{ unidadeId: alvo.unidades[0]!.id, destino: 'manutencao' as const }], manutencao: 0, baixa: 0 }] : [];
}

// Linha do tempo: do mais antigo para o mais novo, para o relógio simulado só andar para frente.
const planosContrato: PlanoContrato[] = [];
for (let i = 0; i < 18; i++) {
  const duracao = sortear(DURACOES);
  const inicio = somarDias(hoje, -entre(duracao + 8, 230));
  planosContrato.push({ criadoEm: somarDias(inicio, -entre(1, 4)), inicio, fim: somarDias(inicio, duracao), destino: 'encerrado', arquivar: i % 6 === 0 });
}
// Ativos: alguns vencendo nos próximos dias (avisos), outros longe, e dois já vencidos sem encerrar.
for (const resta of [2, 4, 6, 9, 13, 20, 33, 61]) {
  const duracao = Math.max(resta + 5, sortear([15, 30, 45, 60, 90]));
  const fim = somarDias(hoje, resta);
  const inicio = somarDias(fim, -duracao);
  planosContrato.push({ criadoEm: somarDias(inicio, -entre(1, 3)), inicio, fim, destino: 'ativo' });
}
for (const atraso of [3, 8]) {
  const fim = somarDias(hoje, -atraso);
  const inicio = somarDias(fim, -sortear([15, 30]));
  planosContrato.push({ criadoEm: somarDias(inicio, -2), inicio, fim, destino: 'ativo' });
}
planosContrato.push({ criadoEm: somarDias(hoje, -2), inicio: somarDias(hoje, 3), fim: somarDias(hoje, 33), destino: 'gerado' });
planosContrato.push({ criadoEm: somarDias(hoje, -1), inicio: somarDias(hoje, 6), fim: somarDias(hoje, 36), destino: 'gerado' });
planosContrato.push({ criadoEm: somarDias(hoje, -3), inicio: somarDias(hoje, 10), fim: somarDias(hoje, 40), destino: 'rascunho' });
planosContrato.push({ criadoEm: somarDias(hoje, -40), inicio: somarDias(hoje, -35), fim: somarDias(hoje, -5), destino: 'cancelado' });
planosContrato.sort((a, b) => (a.criadoEm < b.criadoEm ? -1 : 1));

console.log(`Contratos (${planosContrato.length})... isso gera PDFs e leva alguns minutos.`);
let feitos = 0;
for (const plano of planosContrato) {
  const cliente = sortear(clientes);
  let ok = false;
  for (let tentativa = 0; tentativa < 4 && !ok; tentativa++) {
    const r = await tentar(`contrato ${plano.destino} ${plano.inicio}`, () => contrato(plano, null, planoAleatorio(), cliente.id));
    ok = r !== null;
  }
  if (ok) feitos++;
}
console.log(`  ${feitos} contratos`);

// ---------- Orçamentos ----------

type DestinoOrc = 'rascunho' | 'gerado' | 'aprovado' | 'recusado' | 'expirado' | 'convertido';
interface PlanoOrc {
  criadoEm: string;
  destino: DestinoOrc;
  arquivar?: boolean;
}
const planosOrc: PlanoOrc[] = [
  { criadoEm: somarDias(hoje, -75), destino: 'expirado' },
  { criadoEm: somarDias(hoje, -62), destino: 'recusado', arquivar: true },
  { criadoEm: somarDias(hoje, -55), destino: 'expirado', arquivar: true },
  { criadoEm: somarDias(hoje, -48), destino: 'convertido' },
  { criadoEm: somarDias(hoje, -41), destino: 'recusado' },
  { criadoEm: somarDias(hoje, -33), destino: 'convertido' },
  { criadoEm: somarDias(hoje, -27), destino: 'expirado' },
  { criadoEm: somarDias(hoje, -20), destino: 'convertido' },
  { criadoEm: somarDias(hoje, -16), destino: 'aprovado' },
  { criadoEm: somarDias(hoje, -12), destino: 'recusado' },
  { criadoEm: somarDias(hoje, -9), destino: 'gerado' },
  { criadoEm: somarDias(hoje, -6), destino: 'aprovado' },
  { criadoEm: somarDias(hoje, -5), destino: 'gerado' },
  { criadoEm: somarDias(hoje, -4), destino: 'aprovado' },
  { criadoEm: somarDias(hoje, -3), destino: 'gerado' },
  { criadoEm: somarDias(hoje, -2), destino: 'rascunho' },
  { criadoEm: somarDias(hoje, -2), destino: 'gerado' },
  { criadoEm: somarDias(hoje, -1), destino: 'rascunho' },
  { criadoEm: hoje, destino: 'gerado' },
  { criadoEm: hoje, destino: 'rascunho' },
];

console.log(`Orçamentos (${planosOrc.length})...`);
let orcFeitos = 0;
for (const plano of planosOrc) {
  const cliente = sortear(clientes);
  const itensPlano = planoAleatorio();
  const duracao = sortear([3, 7, 15, 30, 30, 60, 90]);
  const inicio = somarDias(plano.criadoEm, entre(5, 20));
  const fim = somarDias(inicio, duracao);
  const { itens, subtotal } = montarItens(itensPlano, inicio, fim);
  const validade = plano.destino === 'expirado' ? somarDias(plano.criadoEm, 10) : somarDias(plano.criadoEm, 15);
  const r = await tentar(`orçamento ${plano.destino}`, async () => {
    noDia(plano.criadoEm);
    const criado = await http<{ id: number }>('POST', '/api/orcamentos', {
      clienteId: cliente.id,
      validadeAte: validade,
      inicioPrevisto: inicio,
      fimPrevisto: fim,
      observacoes: aleatorio() > 0.7 ? 'Valores válidos mediante disponibilidade de estoque na data da aprovação.' : null,
      descontoCentavos: descontoSobre(subtotal),
      entregaCentavos: entregaDe(),
      itens,
    });
    if (plano.destino === 'rascunho') return criado;
    await http('POST', `/api/orcamentos/${criado.id}/gerar-pdf`);
    if (plano.destino === 'gerado' || plano.destino === 'expirado') return criado;
    noDia(somarDias(plano.criadoEm, entre(1, 3)), 15);
    if (plano.destino === 'recusado') {
      await http('POST', `/api/orcamentos/${criado.id}/recusar`);
      if (plano.arquivar) {
        noDia(somarDias(plano.criadoEm, 8));
        await http('POST', `/api/orcamentos/${criado.id}/arquivar`);
      }
      return criado;
    }
    await http('POST', `/api/orcamentos/${criado.id}/aprovar`);
    if (plano.destino === 'convertido') {
      const inicioContrato = somarDias(plano.criadoEm, entre(5, 8));
      const fimContrato = somarDias(inicioContrato, duracao);
      const destino = fimContrato < hoje ? 'encerrado' : 'ativo';
      await contrato({ criadoEm: somarDias(plano.criadoEm, entre(3, 5)), inicio: inicioContrato, fim: fimContrato, destino }, criado.id, itensPlano, cliente.id);
    }
    return criado;
  });
  if (r) orcFeitos++;
}
console.log(`  ${orcFeitos} orçamentos`);

// ---------- Fim ----------

agora = new Date();
app.avisos.verificarVencimentos();
sessoes.encerrar(token);
await gerador.fechar?.();
const resumo = await http<any>('GET', '/api/inicio/resumo').catch(() => null);
console.log('\nPronto. Usuários e senha em:', arquivoSenhas);
if (resumo) console.log(JSON.stringify(resumo).slice(0, 600));
process.exit(0);
