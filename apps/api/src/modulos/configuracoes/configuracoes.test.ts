import { APARENCIA_PADRAO, PADROES_DE_INSTALACAO } from '@locagest/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, cookiesDeUsuarioComum, prepararBaseDeContratos, type Ambiente, type BaseDeContratos, type Cookies } from '../../testes/ajudas';
import { fonteEmbutida } from '../../pdf/comum';
import { marcarConfiguracaoInicialPendente } from '../../seed';

let amb: Ambiente;
let comum: Cookies;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const padroes = (extra: Record<string, unknown> = {}) => ({ ...PADROES_DE_INSTALACAO, ...extra });
const aparencia = (extra: Record<string, unknown> = {}) => ({ ...APARENCIA_PADRAO, ...extra });

/** A prévia em PDF devolve o arquivo, não JSON: por isso a requisição direta. */
const previaEmPdf = () => amb.app.fastify.inject({ method: 'POST', url: '/api/modelos-contrato/previa-pdf', cookies: amb.cookies, payload: { corpo: '# Teste' } });

async function comoComum(metodo: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: unknown, headers?: Record<string, string>) {
  const r = await amb.app.fastify.inject({ method: metodo, url, cookies: comum, payload: payload as object | Buffer | undefined, headers });
  return { status: r.statusCode, corpo: r.body && r.headers['content-type']?.toString().includes('json') ? JSON.parse(r.body) : r.body };
}

beforeEach(async () => {
  amb = await criarAmbiente();
  comum = await cookiesDeUsuarioComum(amb);
});

describe('padrões do sistema', () => {
  it('sem nada gravado, valem os padrões de instalação', async () => {
    const r = await amb.get('/api/configuracoes');
    expect(r.status).toBe(200);
    expect(r.corpo).toEqual({ padroes: PADROES_DE_INSTALACAO, aparencia: APARENCIA_PADRAO, configuracaoInicial: 'concluida' });
  });

  it('salva, devolve e normaliza (marcos sem repetir e do maior para o menor, prefixos em maiúsculas)', async () => {
    const r = await amb.enviar('PUT', '/api/configuracoes/padroes', padroes({
      validadeOrcamentoDias: 30,
      reservaDiasAposAprovar: 10,
      multaPercentualBp: 1000,
      jurosMoraBp: 150,
      caucaoPercentualBp: 0,
      marcosAviso: [1, 15, 0, 15, 7],
      prefixoOrcamento: ' orç',
      prefixoContrato: 'loc',
    }));
    // "orç" tem acento: não é um prefixo válido.
    expect(r.status).toBe(400);
    expect(r.corpo.campos.prefixoOrcamento).toBeDefined();

    const ok = await amb.enviar('PUT', '/api/configuracoes/padroes', padroes({
      validadeOrcamentoDias: 30,
      reservaDiasAposAprovar: 10,
      multaPercentualBp: 1000,
      jurosMoraBp: 150,
      caucaoPercentualBp: 0,
      marcosAviso: [1, 15, 0, 15, 7],
      prefixoOrcamento: ' orc2',
      prefixoContrato: 'loc',
    }));
    expect(ok.status, JSON.stringify(ok.corpo)).toBe(200);
    expect(ok.corpo).toMatchObject({ validadeOrcamentoDias: 30, marcosAviso: [15, 7, 1, 0], prefixoOrcamento: 'ORC2', prefixoContrato: 'LOC', caucaoPercentualBp: 0 });
    expect((await amb.get('/api/configuracoes')).corpo.padroes).toEqual(ok.corpo);
  });

  it('valida cada campo e mostra o erro no campo certo', async () => {
    const r = await amb.enviar('PUT', '/api/configuracoes/padroes', padroes({
      validadeOrcamentoDias: 0,
      reservaDiasAposAprovar: 91,
      jurosMoraBp: 20_000,
      marcosAviso: [],
      prefixoOrcamento: 'X',
    }));
    expect(r.status).toBe(400);
    expect(Object.keys(r.corpo.campos).sort()).toEqual(['jurosMoraBp', 'marcosAviso', 'prefixoOrcamento', 'reservaDiasAposAprovar', 'validadeOrcamentoDias']);
    const iguais = await amb.enviar('PUT', '/api/configuracoes/padroes', padroes({ prefixoOrcamento: 'DOC', prefixoContrato: 'DOC' }));
    expect(iguais.status).toBe(400);
    expect(iguais.corpo.campos.prefixoContrato).toContain('diferente');
  });

  it('os padrões valem de verdade: validade, reserva, condições do contrato e marcos de aviso', async () => {
    await amb.enviar('PUT', '/api/configuracoes/padroes', padroes({ validadeOrcamentoDias: 30, reservaDiasAposAprovar: 3, multaPercentualBp: 1000, jurosMoraBp: 0, caucaoPercentualBp: 5000, marcosAviso: [10, 0] }));
    expect((await amb.get('/api/orcamentos/padroes')).corpo).toMatchObject({ validadeAte: '2026-11-05', reservaDias: 3 });
    expect((await amb.get('/api/contratos/padroes')).corpo.padroes).toEqual({ multaPercentualBp: 1000, jurosMoraBp: 0, caucaoPercentualBp: 5000 });
    expect(amb.app.avisos).toBeDefined();
  });

  it('o prefixo da numeração muda os números novos e mantém os antigos', async () => {
    const base = await prepararBaseDeContratos(amb);
    const orc = (extra = {}) =>
      amb.enviar('POST', '/api/orcamentos', {
        clienteId: base.clienteId,
        validadeAte: '2026-10-20',
        inicioPrevisto: '2026-11-01',
        fimPrevisto: '2026-11-16',
        itens: [{ produtoId: base.produtoId, quantidade: 1, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
        ...extra,
      });
    expect((await orc()).corpo.numero).toBe('ORC-2026-0001');
    await amb.enviar('PUT', '/api/configuracoes/padroes', padroes({ prefixoOrcamento: 'PROP', prefixoContrato: 'LOC' }));
    expect((await orc()).corpo.numero).toBe('PROP-2026-0001');
    expect((await orc()).corpo.numero).toBe('PROP-2026-0002');
    // Voltar ao prefixo antigo continua a sequência dele, sem repetir número.
    await amb.enviar('PUT', '/api/configuracoes/padroes', padroes());
    expect((await orc()).corpo.numero).toBe('ORC-2026-0002');

    await amb.enviar('PUT', '/api/configuracoes/padroes', padroes({ prefixoContrato: 'LOC' }));
    const c = await amb.enviar('POST', '/api/contratos', { clienteId: base.clienteId, inicioEm: '2026-11-01', vencimentoEm: '2026-11-16', itens: [] });
    expect(c.corpo.numero).toBe('LOC-2026-0001');
    expect((await amb.get('/api/orcamentos?busca=PROP')).corpo.total).toBe(2);
  });

  it('só o administrador vê e muda as configurações', async () => {
    for (const [metodo, url, corpo] of [
      ['GET', '/api/configuracoes', undefined],
      ['PUT', '/api/configuracoes/padroes', padroes()],
      ['PUT', '/api/configuracoes/aparencia', aparencia()],
    ] as const) {
      const r = await comoComum(metodo, url, corpo);
      expect(r.status, `${metodo} ${url}`).toBe(403);
    }
    expect((await amb.app.fastify.inject({ method: 'GET', url: '/api/configuracoes' })).statusCode).toBe(401);
  });
});

describe('configuração inicial', () => {
  it('banco sem valor gravado (instalação anterior ao assistente) vale como concluída', async () => {
    expect((await amb.get('/api/configuracoes')).corpo.configuracaoInicial).toBe('concluida');
  });

  it('instalação nova fica pendente e o administrador conclui ou dispensa', async () => {
    marcarConfiguracaoInicialPendente(amb.app.db);
    expect((await amb.get('/api/configuracoes')).corpo.configuracaoInicial).toBe('pendente');
    const dispensou = await amb.enviar('PUT', '/api/configuracoes/configuracao-inicial', { estado: 'dispensada' });
    expect(dispensou.status).toBe(200);
    expect(dispensou.corpo).toEqual({ configuracaoInicial: 'dispensada' });
    expect((await amb.get('/api/configuracoes')).corpo.configuracaoInicial).toBe('dispensada');
    await amb.enviar('PUT', '/api/configuracoes/configuracao-inicial', { estado: 'concluida' });
    expect((await amb.get('/api/configuracoes')).corpo.configuracaoInicial).toBe('concluida');
  });

  it('não aceita voltar para pendente nem valor desconhecido', async () => {
    for (const estado of ['pendente', 'qualquer', undefined]) {
      expect((await amb.enviar('PUT', '/api/configuracoes/configuracao-inicial', { estado })).status).toBe(400);
    }
  });

  it('só o administrador mexe nisso', async () => {
    expect((await comoComum('PUT', '/api/configuracoes/configuracao-inicial', { estado: 'concluida' })).status).toBe(403);
  });
});

describe('aparência', () => {
  it('é pública (a tela de login usa) e começa no padrão', async () => {
    const r = await amb.app.fastify.inject({ method: 'GET', url: '/api/aparencia' });
    expect(r.statusCode).toBe(200);
    expect(JSON.parse(r.body)).toEqual({ ...APARENCIA_PADRAO, fundoLoginEfetivo: 'padrao' });
    expect(r.headers['cache-control']).toBe('no-cache');
  });

  it('salva cor, fonte e arredondamento, para todos os usuários', async () => {
    const r = await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ corDestaque: '#15803d', fonte: 'open-sans', arredondamento: 'grande' }));
    expect(r.status).toBe(200);
    expect(r.corpo).toEqual({ corDestaque: '#15803D', fonte: 'open-sans', arredondamento: 'grande', fundoLogin: 'automatico' });
    const publica = await amb.app.fastify.inject({ method: 'GET', url: '/api/aparencia' });
    expect(JSON.parse(publica.body)).toEqual({ ...r.corpo, fundoLoginEfetivo: 'padrao' });
    expect((await comoComum('GET', '/api/aparencia')).corpo).toEqual({ ...r.corpo, fundoLoginEfetivo: 'padrao' });
  });

  it('recusa cor sem contraste, fonte de fora e arredondamento desconhecido', async () => {
    const clara = await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ corDestaque: '#FACC15' }));
    expect(clara.status).toBe(400);
    expect(clara.corpo.campos.corDestaque).toContain('clara demais');
    expect((await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ fonte: 'comic-sans' }))).status).toBe(400);
    expect((await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ arredondamento: 'redondo' }))).status).toBe(400);
    expect((await amb.get('/api/aparencia')).corpo).toEqual({ ...APARENCIA_PADRAO, fundoLoginEfetivo: 'padrao' });
  });

  it('restaurar o padrão é gravar o padrão', async () => {
    await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ corDestaque: '#6D28D9', fonte: 'nunito-sans', arredondamento: 'reto' }));
    await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia());
    expect((await amb.get('/api/aparencia')).corpo).toEqual({ ...APARENCIA_PADRAO, fundoLoginEfetivo: 'padrao' });
  });

  it('um valor estragado no banco volta sozinho ao padrão, sem derrubar o sistema', async () => {
    amb.configurar('aparencia.cor_destaque', '#FFFF00');
    amb.configurar('aparencia.fonte', 'fonte-que-nao-existe');
    amb.configurar('aparencia.arredondamento', 'reto');
    expect((await amb.get('/api/aparencia')).corpo).toEqual({ ...APARENCIA_PADRAO, arredondamento: 'reto', fundoLoginEfetivo: 'padrao' });
  });

  it('a cor e a fonte escolhidas valem nos PDFs de orçamento, de contrato e de modelo', async () => {
    const base: BaseDeContratos = await prepararBaseDeContratos(amb);
    await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ corDestaque: '#15803D', fonte: 'open-sans' }));

    const orc = (
      await amb.enviar('POST', '/api/orcamentos', {
        clienteId: base.clienteId,
        validadeAte: '2026-10-20',
        inicioPrevisto: '2026-11-01',
        fimPrevisto: '2026-11-16',
        itens: [{ produtoId: base.produtoId, quantidade: 1, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
      })
    ).corpo;
    await amb.enviar('POST', `/api/orcamentos/${orc.id}/gerar-pdf`);
    const html = amb.gerador.ultimoHtml;
    expect(html).toContain('--destaque: #15803D');
    expect(html).toContain(fonteEmbutida('open-sans'));
    expect(html).not.toContain(fonteEmbutida('inter'));

    await previaEmPdf();
    expect(amb.gerador.ultimoHtml).toContain('--destaque: #15803D');
    expect(amb.gerador.ultimoHtml).toContain(fonteEmbutida('open-sans'));

    const contrato = (
      await amb.enviar('POST', '/api/contratos', {
        clienteId: base.clienteId,
        inicioEm: '2026-11-01',
        vencimentoEm: '2026-11-16',
        itens: [{ produtoId: base.produtoId, quantidade: 1, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
      })
    ).corpo;
    await amb.enviar('PUT', `/api/contratos/${contrato.id}/condicoes`, { modeloId: base.modeloId, condicoes: {} });
    await amb.enviar('POST', `/api/contratos/${contrato.id}/gerar-pdf`);
    expect(amb.gerador.ultimoHtml).toContain('--destaque: #15803D');
    expect(amb.gerador.ultimoHtml).toContain(fonteEmbutida('open-sans'));
  });

  it('sem configurar nada, os PDFs usam Inter (a fonte do sistema não existe fora do Windows) e o azul padrão', async () => {
    await previaEmPdf();
    expect(amb.gerador.ultimoHtml).toContain('--destaque: #0067C0');
    expect(amb.gerador.ultimoHtml).toContain(fonteEmbutida('inter'));
  });

  it('todas as fontes do catálogo existem e têm o arquivo para o PDF', () => {
    for (const chave of ['inter', 'open-sans', 'source-sans-3', 'nunito-sans', 'ibm-plex-sans'] as const) {
      expect(fonteEmbutida(chave).length, chave).toBeGreaterThan(1000);
    }
  });
});

describe('fundo da tela de login', () => {
  const login = async () => (await amb.app.fastify.inject({ method: 'GET', url: '/api/aparencia' })).json();

  it('automático: segue o ramo (CNAE) da empresa, e muda quando ele muda', async () => {
    expect((await login()).fundoLoginEfetivo).toBe('padrao');
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Locadora Teste', cnaeDivisao: '77' });
    expect((await login()).fundoLoginEfetivo).toBe('obra');
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Fazenda Teste', cnaeDivisao: '01' });
    expect((await login()).fundoLoginEfetivo).toBe('agro');
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Fazenda Teste', cnaeDivisao: null });
    expect((await login()).fundoLoginEfetivo).toBe('padrao');
  });

  it('a escolha fixa do administrador vale sobre o ramo da empresa', async () => {
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Locadora Teste', cnaeDivisao: '77' });
    const r = await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ fundoLogin: 'servicos' }));
    expect(r.corpo.fundoLogin).toBe('servicos');
    expect((await login()).fundoLoginEfetivo).toBe('servicos');
    await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ fundoLogin: 'automatico' }));
    expect((await login()).fundoLoginEfetivo).toBe('obra');
  });

  it('a tela pública nunca mostra o CNAE da empresa', async () => {
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Locadora Teste', cnaeDivisao: '77' });
    expect(JSON.stringify(await login())).not.toMatch(/cnae|"77"/i);
  });

  it('recusa imagem fora da lista e divisão do CNAE inválida', async () => {
    expect((await amb.enviar('PUT', '/api/configuracoes/aparencia', aparencia({ fundoLogin: 'praia' }))).status).toBe(400);
    expect((await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'X', cnaeDivisao: '7' })).status).toBe(400);
    expect((await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'X', cnaeDivisao: '777' })).status).toBe(400);
  });
});

describe('dados da empresa', () => {
  it('a instalação vem crua', async () => {
    const r = await amb.get('/api/empresa');
    expect(r.corpo).toEqual({ razaoSocial: null, cnpj: null, endereco: null, telefone: null, email: null, rodape: null, cnaeDivisao: null, temLogotipo: false, logotipoMarcaDagua: true, preenchida: false, atualizadoEm: null });
  });

  it('salva e normaliza os campos; tudo é opcional', async () => {
    const r = await amb.enviar('PUT', '/api/empresa', {
      razaoSocial: '  Aluga Tudo ME ',
      cnpj: '11.222.333/0001-81',
      endereco: 'Av. Principal, 500 - Curitiba/PR',
      telefone: '(41) 3222-0000',
      email: 'CONTATO@Alugatudo.com.br',
      rodape: 'Obrigado pela preferência',
    });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo).toMatchObject({
      razaoSocial: 'Aluga Tudo ME',
      cnpj: '11222333000181',
      telefone: '4132220000',
      email: 'contato@alugatudo.com.br',
      preenchida: true,
    });
    // Apagar tudo também vale: a empresa volta a "não preenchida".
    const vazio = await amb.enviar('PUT', '/api/empresa', {});
    expect(vazio.corpo).toMatchObject({ razaoSocial: null, cnpj: null, preenchida: false });
  });

  it('recusa CNPJ, telefone e e-mail inválidos, cada um no seu campo', async () => {
    const r = await amb.enviar('PUT', '/api/empresa', { cnpj: '11.222.333/0001-82', telefone: '123', email: 'sem-arroba' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.corpo.campos).sort()).toEqual(['cnpj', 'email', 'telefone']);
  });

  it('todos leem; só o administrador altera', async () => {
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Aluga Tudo ME' });
    expect((await comoComum('GET', '/api/empresa')).corpo.razaoSocial).toBe('Aluga Tudo ME');
    expect((await comoComum('PUT', '/api/empresa', { razaoSocial: 'Outra' })).status).toBe(403);
    expect((await comoComum('PUT', '/api/empresa/logotipo', PNG, { 'content-type': 'image/png' })).status).toBe(403);
    expect((await comoComum('DELETE', '/api/empresa/logotipo')).status).toBe(403);
  });

  it('o logotipo vai, volta, é trocado sem deixar lixo e pode ser removido', async () => {
    const enviar = (conteudo: Buffer, tipo = 'image/png') =>
      amb.app.fastify.inject({ method: 'PUT', url: '/api/empresa/logotipo', cookies: amb.cookies, headers: { 'content-type': tipo }, payload: conteudo });

    expect((await amb.app.fastify.inject({ method: 'GET', url: '/api/empresa/logotipo', cookies: amb.cookies })).statusCode).toBe(404);
    const primeiro = await enviar(PNG);
    expect(primeiro.statusCode).toBe(200);
    expect(JSON.parse(primeiro.body).temLogotipo).toBe(true);
    const baixado = await amb.app.fastify.inject({ method: 'GET', url: '/api/empresa/logotipo', cookies: comum });
    expect(baixado.statusCode).toBe(200);
    expect(baixado.headers['content-type']).toBe('image/png');
    expect(baixado.rawPayload).toEqual(PNG);

    const chavesAntes = [...amb.armazenamento.arquivos.keys()].filter((k) => k.startsWith('empresa/'));
    expect(chavesAntes).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 3));
    await enviar(Buffer.concat([PNG, Buffer.from([1, 2, 3])]));
    const chavesDepois = [...amb.armazenamento.arquivos.keys()].filter((k) => k.startsWith('empresa/'));
    expect(chavesDepois).toHaveLength(1);
    expect(chavesDepois[0]).not.toBe(chavesAntes[0]);

    const removido = await amb.enviar('DELETE', '/api/empresa/logotipo');
    expect(removido.corpo.temLogotipo).toBe(false);
    expect([...amb.armazenamento.arquivos.keys()].filter((k) => k.startsWith('empresa/'))).toHaveLength(0);
  });

  it('só aceita imagem de verdade', async () => {
    const r = await amb.app.fastify.inject({ method: 'PUT', url: '/api/empresa/logotipo', cookies: amb.cookies, headers: { 'content-type': 'image/png' }, payload: Buffer.from('não sou imagem') });
    expect(r.statusCode).toBe(415);
  });

  it('o cabeçalho dos PDFs e o texto do contrato usam os dados da empresa', async () => {
    const base = await prepararBaseDeContratos(amb);
    await amb.enviar('PUT', '/api/empresa', { razaoSocial: 'Aluga Tudo ME', cnpj: '11222333000181', telefone: '4132220000', endereco: 'Av. Principal, 500' });
    await amb.app.fastify.inject({ method: 'PUT', url: '/api/empresa/logotipo', cookies: amb.cookies, headers: { 'content-type': 'image/png' }, payload: PNG });

    const orc = (
      await amb.enviar('POST', '/api/orcamentos', {
        clienteId: base.clienteId,
        validadeAte: '2026-10-20',
        inicioPrevisto: '2026-11-01',
        fimPrevisto: '2026-11-16',
        itens: [{ produtoId: base.produtoId, quantidade: 1, periodos: [{ periodo: 'diaria', quantidade: 15, valorUnitarioCentavos: 1500 }] }],
      })
    ).corpo;
    await amb.enviar('POST', `/api/orcamentos/${orc.id}/gerar-pdf`);
    const html = amb.gerador.ultimoHtml;
    expect(html).toContain('Aluga Tudo ME');
    expect(html).toContain('CNPJ 11.222.333/0001-81');
    expect(html).toContain('(41) 3222-0000');
    expect(html).toContain('data:image/png;base64,');

    const previa = await amb.enviar('POST', '/api/modelos-contrato/previa', { corpo: '{{empresa.qualificacao}}' });
    expect(previa.corpo.html).toContain('Aluga Tudo ME, inscrita no CNPJ sob o nº 11.222.333/0001-81, com sede em Av. Principal, 500');
  });
});
