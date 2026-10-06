import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarAmbiente, type Ambiente } from '../../testes/ajudas';
import { BrasilApiCnpj, ConsultaCnpjComCache, type ConsultaCnpj, type DadosCnpj } from './consulta-cnpj';

// Documentos fictícios: dígitos verificadores calculados aqui, sem pertencer a ninguém.
function cpfComDigitos(base9: string): string {
  const dv = (b: string, pesoInicial: number) => {
    const soma = b.split('').reduce((acc, c, i) => acc + Number(c) * (pesoInicial - i), 0);
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = dv(base9, 10);
  const d2 = dv(base9 + d1, 11);
  return `${base9}${d1}${d2}`;
}
const CPF_A = '52998224725';
const CPF_B = cpfComDigitos('123456789');
const CNPJ_A = '11222333000181';
const CNPJ_ALFA = '12ABC34501DE35';

const dadosCnpj = (extra: Partial<DadosCnpj> = {}): DadosCnpj => ({
  documento: CNPJ_A,
  nome: 'CONSTRUTORA EXEMPLO LTDA',
  nomeFantasia: 'EXEMPLO OBRAS',
  email: 'contato@exemplo.test',
  telefone: '1133334444',
  endereco: {
    cep: '01001000',
    logradouro: 'RUA DE TESTE',
    numero: '100',
    complemento: null,
    bairro: 'CENTRO',
    cidade: 'SAO PAULO',
    uf: 'SP',
  },
  situacaoCadastral: 'ATIVA',
  cnae: '4399103 - Obras de alvenaria',
  naturezaJuridica: 'Sociedade Empresária Limitada',
  porte: 'DEMAIS',
  abertura: '2010-01-15',
  socios: [{ nome: 'FULANO DE TAL', qualificacao: 'Sócio-Administrador' }],
  ...extra,
});

let amb: Ambiente;
let consulta: ConsultaCnpj & { consultar: ReturnType<typeof vi.fn> };

beforeEach(async () => {
  consulta = { consultar: vi.fn(async (cnpj: string) => dadosCnpj({ documento: cnpj })) };
  amb = await criarAmbiente({ consultaCnpj: consulta });
});

const pf = (extra: object = {}) => ({ tipo: 'PF', documento: CPF_A, nome: 'Maria da Silva', ...extra });
const pj = (extra: object = {}) => ({ tipo: 'PJ', documento: CNPJ_A, nome: 'Construtora Exemplo Ltda', ...extra });

async function criar(corpo: object) {
  const r = await amb.enviar('POST', '/api/clientes', corpo);
  expect(r.status).toBe(201);
  return r.corpo;
}

describe('cadastro', () => {
  it('exige login', async () => {
    const res = await amb.app.fastify.inject({ method: 'GET', url: '/api/clientes' });
    expect(res.statusCode).toBe(401);
  });

  it('cadastra pessoa física guardando o documento só com dígitos', async () => {
    const c = await criar(pf({ documento: '529.982.247-25', rg: '12.345.678-9', telefone: '(11) 99999-8888', email: 'MARIA@Exemplo.test' }));
    expect(c.documento).toBe(CPF_A);
    expect(c.telefone).toBe('11999998888');
    expect(c.email).toBe('maria@exemplo.test');
    expect(c.rg).toBe('12.345.678-9');
    expect(c.ativo).toBe(true);
  });

  it('cadastra pessoa jurídica com CNPJ numérico e alfanumérico', async () => {
    expect((await criar(pj())).documento).toBe(CNPJ_A);
    expect((await criar(pj({ documento: '12.abc.345/01de-35' }))).documento).toBe(CNPJ_ALFA);
  });

  it('valida os dígitos do CPF e do CNPJ no servidor', async () => {
    const cpfRuim = await amb.enviar('POST', '/api/clientes', pf({ documento: '529.982.247-24' }));
    expect(cpfRuim.status).toBe(400);
    expect(cpfRuim.corpo.campos.documento).toContain('CPF');
    const cnpjRuim = await amb.enviar('POST', '/api/clientes', pj({ documento: '11.222.333/0001-82' }));
    expect(cnpjRuim.status).toBe(400);
    // CNPJ no campo de pessoa física e vice-versa.
    expect((await amb.enviar('POST', '/api/clientes', pf({ documento: CNPJ_A }))).status).toBe(400);
    expect((await amb.enviar('POST', '/api/clientes', pj({ documento: CPF_A }))).status).toBe(400);
  });

  it('não repete documento', async () => {
    await criar(pf());
    const dup = await amb.enviar('POST', '/api/clientes', pf({ documento: '529.982.247-25', nome: 'Outra pessoa' }));
    expect(dup.status).toBe(409);
    expect(dup.corpo.campos.documento).toContain('CPF');
  });

  it('valida e-mail, telefone, CEP e UF', async () => {
    const r = await amb.enviar(
      'POST',
      '/api/clientes',
      pf({ email: 'sem-arroba', telefone: '123', endereco: { cep: '123', uf: 'XX' } }),
    );
    expect(r.status).toBe(400);
    expect(Object.keys(r.corpo.campos)).toEqual(expect.arrayContaining(['email', 'telefone', 'endereco.cep', 'endereco.uf']));
  });

  it('RG é só de pessoa física', async () => {
    const r = await amb.enviar('POST', '/api/clientes', pj({ rg: '123' }));
    expect(r.status).toBe(400);
    expect(r.corpo.campos.rg).toBeDefined();
  });

  it('guarda endereço e contatos adicionais', async () => {
    const c = await criar(
      pj({
        endereco: { cep: '01001-000', logradouro: 'Rua A', numero: '10', cidade: 'São Paulo', uf: 'sp' },
        contatos: [
          { nome: 'João Compras', cargo: 'Comprador', telefone: '(11) 3333-4444', email: 'joao@exemplo.test' },
          { nome: 'Ana Financeiro' },
        ],
      }),
    );
    expect(c.endereco).toMatchObject({ cep: '01001000', cidade: 'São Paulo', uf: 'SP', complemento: null });
    expect(c.contatos.map((x: { nome: string }) => x.nome)).toEqual(['João Compras', 'Ana Financeiro']);
    expect(c.contatos[0].telefone).toBe('1133334444');
  });

  it('guarda os dados da Receita conferidos no cadastro de PJ, e ignora em PF', async () => {
    const consultaCnpj = {
      situacaoCadastral: 'ATIVA',
      cnae: '4399103 - Obras de alvenaria',
      naturezaJuridica: 'Sociedade Empresária Limitada',
      porte: 'DEMAIS',
      abertura: '2010-01-15',
      socios: [{ nome: 'FULANO DE TAL', qualificacao: 'Sócio-Administrador' }],
    };
    const empresa = await criar(pj({ consultaCnpj }));
    expect(empresa.consulta).toMatchObject({ situacaoCadastral: 'ATIVA', porte: 'DEMAIS' });
    expect(empresa.consulta.socios).toHaveLength(1);
    expect(empresa.consulta.consultadoEm).toBeTruthy();

    const pessoa = await criar(pf({ consultaCnpj }));
    expect(pessoa.consulta).toBeNull();
  });
});

describe('edição', () => {
  it('troca contatos e dados, mantém o tipo e a consulta anterior', async () => {
    const c = await criar(
      pj({
        contatos: [{ nome: 'João' }],
        consultaCnpj: { situacaoCadastral: 'ATIVA', socios: [] },
      }),
    );
    const r = await amb.enviar('PUT', `/api/clientes/${c.id}`, {
      documento: CNPJ_A,
      nome: 'Construtora Nova Ltda',
      contatos: [{ nome: 'Maria' }, { nome: 'Pedro' }],
      ativo: true,
    });
    expect(r.status).toBe(200);
    expect(r.corpo.tipo).toBe('PJ');
    expect(r.corpo.nome).toBe('Construtora Nova Ltda');
    expect(r.corpo.contatos.map((x: { nome: string }) => x.nome)).toEqual(['Maria', 'Pedro']);
    expect(r.corpo.consulta.situacaoCadastral).toBe('ATIVA');
  });

  it('permite corrigir o documento, validando o tipo e a duplicidade', async () => {
    const a = await criar(pf());
    await criar(pf({ documento: CPF_B, nome: 'Outro' }));
    const base = { nome: 'Maria da Silva', ativo: true };
    expect((await amb.enviar('PUT', `/api/clientes/${a.id}`, { ...base, documento: CPF_B })).status).toBe(409);
    expect((await amb.enviar('PUT', `/api/clientes/${a.id}`, { ...base, documento: CNPJ_A })).status).toBe(400);
    expect((await amb.enviar('PUT', `/api/clientes/${a.id}`, { ...base, documento: cpfComDigitos('987654321') })).status).toBe(200);
    // Mantém o próprio documento sem acusar duplicidade.
    expect((await amb.enviar('PUT', `/api/clientes/${a.id}`, { ...base, documento: cpfComDigitos('987654321') })).status).toBe(200);
  });

  it('desativa e reativa', async () => {
    const c = await criar(pf());
    const desativado = await amb.enviar('PUT', `/api/clientes/${c.id}`, { documento: CPF_A, nome: c.nome, ativo: false });
    expect(desativado.corpo.ativo).toBe(false);
    expect((await amb.get('/api/clientes')).corpo.total).toBe(0);
    expect((await amb.get('/api/clientes?situacao=inativos')).corpo.total).toBe(1);
  });
});

describe('listagem e busca', () => {
  beforeEach(async () => {
    await criar(pf({ nome: 'José Antônio Pereira' }));
    await criar(pf({ documento: CPF_B, nome: 'Maria Souza', endereco: { cidade: 'Campinas', uf: 'SP' } }));
    await criar(pj({ nomeFantasia: 'Exemplo Obras' }));
  });

  it('busca por nome sem acento e por nome fantasia', async () => {
    expect((await amb.get('/api/clientes?busca=jose antonio')).corpo.itens[0].nome).toBe('José Antônio Pereira');
    expect((await amb.get('/api/clientes?busca=exemplo obras')).corpo.itens[0].tipo).toBe('PJ');
    expect((await amb.get('/api/clientes?busca=zzz')).corpo.total).toBe(0);
  });

  it('busca por CPF e CNPJ, com ou sem pontuação', async () => {
    const porCpf = await amb.get(`/api/clientes?busca=${encodeURIComponent('529.982.247-25')}`);
    expect(porCpf.corpo.itens.map((c: { documento: string }) => c.documento)).toEqual([CPF_A]);
    expect((await amb.get(`/api/clientes?busca=${CNPJ_A}`)).corpo.total).toBe(1);
    expect((await amb.get('/api/clientes?busca=11.222')).corpo.total).toBe(1);
  });

  it('filtra por tipo, ordena e pagina', async () => {
    expect((await amb.get('/api/clientes?tipo=PF')).corpo.total).toBe(2);
    expect((await amb.get('/api/clientes?tipo=PJ')).corpo.total).toBe(1);
    const nomes = (await amb.get('/api/clientes?direcao=desc')).corpo.itens.map((c: { nome: string }) => c.nome);
    expect(nomes).toEqual(['Maria Souza', 'José Antônio Pereira', 'Construtora Exemplo Ltda']);
    const pagina = await amb.get('/api/clientes?porPagina=2&pagina=2');
    expect(pagina.corpo.itens).toHaveLength(1);
    expect(pagina.corpo.total).toBe(3);
    expect((await amb.get('/api/clientes?porPagina=1000')).status).toBe(400);
  });

  it('trata % e _ da busca como texto', async () => {
    expect((await amb.get('/api/clientes?busca=%25')).corpo.total).toBe(0);
    expect((await amb.get('/api/clientes?busca=_')).corpo.total).toBe(0);
  });

  it('acha cliente pelo documento (fluxo de busca no atendimento)', async () => {
    const achou = await amb.get('/api/clientes/documento/529.982.247-25');
    expect(achou.status).toBe(200);
    expect(achou.corpo.nome).toBe('José Antônio Pereira');
    expect((await amb.get('/api/clientes/documento/00000000000')).status).toBe(404);
  });
});

describe('consulta de CNPJ', () => {
  it('devolve os dados prontos para o formulário', async () => {
    const r = await amb.get('/api/clientes/consulta-cnpj/11.222.333%2F0001-81');
    expect(r.status).toBe(200);
    expect(r.corpo).toMatchObject({
      documento: CNPJ_A,
      nome: 'CONSTRUTORA EXEMPLO LTDA',
      situacaoCadastral: 'ATIVA',
      clienteExistenteId: null,
    });
    expect(r.corpo.socios).toHaveLength(1);
  });

  it('não chama a fonte externa com CNPJ de dígitos errados', async () => {
    const r = await amb.get('/api/clientes/consulta-cnpj/11222333000182');
    expect(r.status).toBe(400);
    expect(consulta.consultar).not.toHaveBeenCalled();
  });

  it('avisa quando o CNPJ já está cadastrado', async () => {
    const c = await criar(pj());
    const r = await amb.get(`/api/clientes/consulta-cnpj/${CNPJ_A}`);
    expect(r.corpo.clienteExistenteId).toBe(c.id);
  });

  it('repassa a indisponibilidade da fonte com mensagem clara', async () => {
    const { ErroNegocio } = await import('../../erros');
    consulta.consultar.mockRejectedValueOnce(new ErroNegocio('Não foi possível consultar a Receita Federal agora. Preencha os dados manualmente.', 503));
    const r = await amb.get(`/api/clientes/consulta-cnpj/${CNPJ_A}`);
    expect(r.status).toBe(503);
    expect(r.corpo.erro).toContain('manualmente');
  });
});

describe('exclusão e pasta do cliente', () => {
  it('exclui cliente sem vínculo, com contatos', async () => {
    const c = await criar(pf({ contatos: [{ nome: 'Contato' }] }));
    expect((await amb.enviar('DELETE', `/api/clientes/${c.id}`)).status).toBe(204);
    expect((await amb.get(`/api/clientes/${c.id}`)).status).toBe(404);
  });

  it('cliente com orçamento ou contrato só pode ser desativado', async () => {
    const vinculado = await criarAmbiente({ vinculosCliente: { clienteVinculado: () => true } });
    const c = (await vinculado.enviar('POST', '/api/clientes', pf())).corpo;
    expect(c.vinculado).toBe(true);
    expect((await vinculado.enviar('DELETE', `/api/clientes/${c.id}`)).status).toBe(409);
    const r = await vinculado.enviar('PUT', `/api/clientes/${c.id}`, { documento: CPF_A, nome: 'Maria', ativo: false });
    expect(r.corpo.ativo).toBe(false);
  });

  it('a pasta do cliente começa vazia e é paginada', async () => {
    const c = await criar(pf());
    const h = await amb.get(`/api/clientes/${c.id}/historico`);
    expect(h.status).toBe(200);
    expect(h.corpo).toEqual({ itens: [], total: 0, pagina: 1, porPagina: 20 });
    expect((await amb.get('/api/clientes/999/historico')).status).toBe(404);
  });
});

describe('BrasilApiCnpj (com a fonte simulada)', () => {
  const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

  it('converte a resposta da BrasilAPI para o formato do cadastro', async () => {
    const fonte = new BrasilApiCnpj('https://exemplo.test', 1000, async () =>
      resposta({
        razao_social: 'EMPRESA TESTE SA',
        nome_fantasia: '',
        email: 'CONTATO@TESTE.TEST',
        ddd_telefone_1: '6134939002',
        cep: '70040912',
        logradouro: 'SAUN QUADRA 5',
        numero: 'SN',
        complemento: '',
        bairro: 'ASA NORTE',
        municipio: 'BRASILIA',
        uf: 'df',
        descricao_situacao_cadastral: 'ATIVA',
        cnae_fiscal: 6422100,
        cnae_fiscal_descricao: 'Bancos múltiplos',
        natureza_juridica: 'Sociedade de Economia Mista',
        porte: 'DEMAIS',
        data_inicio_atividade: '1966-08-01',
        qsa: [{ nome_socio: 'ALGUEM', qualificacao_socio: 'Diretor', cnpj_cpf_do_socio: '***000000**' }, { nome_socio: '' }],
      }),
    );
    const d = await fonte.consultar('00000000000191');
    expect(d).toMatchObject({
      nome: 'EMPRESA TESTE SA',
      nomeFantasia: null,
      email: 'contato@teste.test',
      telefone: '6134939002',
      cnae: '6422100 - Bancos múltiplos',
      situacaoCadastral: 'ATIVA',
    });
    expect(d.endereco).toMatchObject({ cep: '70040912', uf: 'DF', complemento: null });
    // Guarda só nome e qualificação do sócio; sem documento parcial.
    expect(d.socios).toEqual([{ nome: 'ALGUEM', qualificacao: 'Diretor' }]);
  });

  it('distingue CNPJ inexistente de fonte fora do ar', async () => {
    const naoAchou = new BrasilApiCnpj('https://exemplo.test', 1000, async () => resposta({ message: 'x' }, 404));
    await expect(naoAchou.consultar('00000000000191')).rejects.toMatchObject({ status: 404 });
    const foraDoAr = new BrasilApiCnpj('https://exemplo.test', 1000, async () => resposta({}, 500));
    await expect(foraDoAr.consultar('00000000000191')).rejects.toMatchObject({ status: 503 });
    const semRede = new BrasilApiCnpj('https://exemplo.test', 1000, async () => {
      throw new Error('rede');
    });
    await expect(semRede.consultar('00000000000191')).rejects.toMatchObject({ status: 503 });
    const lixo = new BrasilApiCnpj('https://exemplo.test', 1000, async () => new Response('<html>', { status: 200 }));
    await expect(lixo.consultar('00000000000191')).rejects.toMatchObject({ status: 503 });
  });

  it('guarda o resultado e limita as consultas por minuto', async () => {
    let agora = 0;
    const origem: ConsultaCnpj = { consultar: vi.fn(async (c: string) => dadosCnpj({ documento: c })) };
    const comCache = new ConsultaCnpjComCache(origem, 1000, 2, () => agora);

    await comCache.consultar('11222333000181');
    await comCache.consultar('11222333000181');
    expect(origem.consultar).toHaveBeenCalledTimes(1);

    await comCache.consultar('00000000000191');
    await expect(comCache.consultar('12ABC34501DE35')).rejects.toMatchObject({ status: 429 });

    agora = 61_000;
    await comCache.consultar('12ABC34501DE35');
    expect(origem.consultar).toHaveBeenCalledTimes(3);
  });
});
