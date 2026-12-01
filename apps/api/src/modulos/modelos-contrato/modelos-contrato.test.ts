import { analisarModelo, CAMPOS_MODELO } from '@locagest/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../../testes/ajudas';
import { contratoDeExemplo } from './exemplo';
import { CORPO_MODELO_PADRAO, CORPO_MODELO_PADRAO_NORMAL, garantirModeloPadrao, NOME_MODELO_PADRAO } from './modelo-padrao';
import { renderizarCorpo, valoresDoContrato } from './render';

const valores = () => valoresDoContrato(contratoDeExemplo(null, '2026-10-06'));
const html = (corpo: string) => renderizarCorpo(corpo, valores());

describe('renderizarCorpo', () => {
  it('converte títulos, parágrafos, negrito e listas', () => {
    const r = html('# Contrato\n\n## Cláusula 1ª\n\nPrimeira linha\nsegunda linha, **importante**.\n\n- um\n- dois');
    expect(r).toContain('<h1>Contrato</h1>');
    expect(r).toContain('<h2>Cláusula 1ª</h2>');
    expect(r).toContain('<p>Primeira linha<br>segunda linha, <strong>importante</strong>.</p>');
    expect(r).toContain('<ul><li>um</li><li>dois</li></ul>');
  });

  it('preenche os campos e os blocos prontos', () => {
    const r = html('Cliente {{cliente.nome}} deve {{contrato.valor_total}} ({{contrato.valor_total_extenso}}).\n\n{{tabela_itens}}\n\n{{assinaturas}}');
    expect(r).toContain('Cliente Construtora Exemplo Ltda deve R$ 4.800,00 (quatro mil e oitocentos reais).');
    expect(r).toContain('<table class="itens">');
    expect(r).toContain('NB-0001, NB-0002');
    expect(r).toContain('class="assinaturas"');
    expect(r).not.toContain('Testemunha');
  });

  it('mostra apenas os papéis nas assinaturas, sem nomes ou documentos', () => {
    const r = html('{{assinaturas}}');
    expect(r).toContain('LOCADOR(A)');
    expect(r).toContain('LOCATÁRIO(A)');
    expect(r).not.toContain('Locadora Modelo Ltda');
    expect(r).not.toContain('CNPJ');
    expect(r).not.toContain('Construtora Exemplo Ltda');
    expect(r).not.toContain('CPF');
  });

  it('mostra o patrimônio e nunca o código interno na tabela', () => {
    const r = html('{{tabela_itens}}');
    expect(r).toContain('NB-0001');
    expect(r).not.toMatch(/NOT\d{2}/);
  });

  it('mostra a marca em coluna própria, com traço quando não há', () => {
    const r = html('{{tabela_itens}}');
    expect(r).toContain('<th>Marca</th>');
    expect(r).toContain('<td>Dell</td>');
    expect(r).toContain('<td>—</td>');
    expect(r).not.toContain('Dell Latitude');
  });

  it('mostra o deslocamento de entrega e retirada na tabela só quando há', () => {
    expect(html('{{tabela_itens}}')).not.toContain('Deslocamento de entrega e retirada');
    const dados = contratoDeExemplo(null, '2026-10-06');
    dados.entregaCentavos = 25_000;
    const r = renderizarCorpo('{{tabela_itens}}', valoresDoContrato(dados));
    expect(r).toContain('Deslocamento de entrega e retirada');
    expect(r).toContain('250,00');
  });

  it('escapa HTML do texto e dos valores, e valor não vira marcação', () => {
    const dados = contratoDeExemplo(null, '2026-10-06');
    dados.cliente.nome = '<script>alert(1)</script> **Cliente** # x';
    const r = renderizarCorpo('Texto <b>solto</b> e {{cliente.nome}}', valoresDoContrato(dados));
    expect(r).not.toContain('<script>');
    expect(r).not.toContain('<b>');
    expect(r).toContain('&lt;b&gt;solto&lt;/b&gt;');
    expect(r).toContain('&lt;script&gt;alert(1)&lt;/script&gt; **Cliente** # x');
    expect(r).not.toContain('<strong>Cliente</strong>');
  });

  it('ignora marcadores internos digitados no texto', () => {
    expect(html('a 0 b')).toBe('<p>a 0 b</p>');
  });

  it('{{#se}} mostra só quando o campo está preenchido', () => {
    const dados = contratoDeExemplo(null, '2026-10-06');
    dados.caucao = null;
    const v = valoresDoContrato(dados);
    const texto = 'Antes\n\n{{#se contrato.caucao}}\nCaução {{contrato.caucao}}\n{{/se}}\n\n{{#se contrato.juros_mora}}\nJuros {{contrato.juros_mora}}\n{{/se}}\n\nDepois';
    const r = renderizarCorpo(texto, v);
    expect(r).not.toContain('Caução');
    expect(r).toContain('<p>Juros 2% ao mês</p>');
    expect(r).toBe('<p>Antes</p>\n<p>Juros 2% ao mês</p>\n<p>Depois</p>');
  });

  it('itens de lista condicionais ficam na mesma lista', () => {
    const dados = contratoDeExemplo(null, '2026-10-06');
    const texto = 'Encargos:\n\n{{#se contrato.multa_atraso}}\n- multa {{contrato.multa_atraso}}\n{{/se}}\n{{#se contrato.juros_mora}}\n- juros {{contrato.juros_mora}}\n{{/se}}\n\nFim';
    expect(renderizarCorpo(texto, valoresDoContrato(dados))).toContain('<ul><li>multa 50% do valor do contrato</li><li>juros 2% ao mês</li></ul>');
    dados.multaAtraso = null;
    expect(renderizarCorpo(texto, valoresDoContrato(dados))).toContain('<ul><li>juros 2% ao mês</li></ul>');
    dados.jurosMora = null;
    expect(renderizarCorpo(texto, valoresDoContrato(dados))).toBe('<p>Encargos:</p>\n<p>Fim</p>');
  });

  it('campo desconhecido aparece como texto, para a prévia mostrar o problema', () => {
    expect(html('Olá {{cliente.apelido}}')).toBe('<p>Olá {{cliente.apelido}}</p>');
  });

  it('monta a qualificação de pessoa física', () => {
    const dados = contratoDeExemplo(null, '2026-10-06');
    dados.cliente = { tipo: 'PF', documento: '52998224725', nome: 'Maria da Silva', nomeFantasia: null, endereco: 'Rua A, 1', telefone: null, email: null };
    const r = renderizarCorpo('{{cliente.qualificacao}}', valoresDoContrato(dados));
    expect(r).toContain('Maria da Silva, pessoa física, inscrita no CPF sob o nº 529.982.247-25, residente e domiciliada em Rua A, 1');
  });

  it('sem dados da empresa, a qualificação vira um marcador visível e os demais campos saem vazios', () => {
    const dados = contratoDeExemplo(null, '2026-10-06');
    dados.empresa = null;
    const campos = valoresDoContrato(dados).campos;
    expect(campos['empresa.qualificacao']).toBe('[dados da LOCADORA não preenchidos]');
    expect(campos['empresa.razao_social']).toBe('');
    expect(renderizarCorpo('de um lado {{empresa.qualificacao}}, doravante', valoresDoContrato(dados))).toContain('[dados da LOCADORA não preenchidos]');
  });
});

describe('modelo padrão', () => {
  let amb: Ambiente;
  beforeEach(async () => {
    amb = await criarAmbiente();
  });

  it('é instalado uma única vez e não é recriado', () => {
    expect(garantirModeloPadrao(amb.app.db)).toBe(true);
    expect(garantirModeloPadrao(amb.app.db)).toBe(false);
  });

  it('não tem nenhum problema e usa os campos principais', () => {
    const analise = analisarModelo(CORPO_MODELO_PADRAO);
    expect(analise.problemas).toEqual([]);
    for (const campo of ['cliente.qualificacao', 'empresa.qualificacao', 'contrato.valor_total_extenso', 'tabela_itens', 'assinaturas']) {
      expect(analise.campos).toContain(campo);
    }
  });

  it('renderiza completo com os dados de exemplo, sem sobrar campo nem chave', () => {
    const r = html(CORPO_MODELO_PADRAO);
    expect(r).not.toContain('{{');
    expect(r).toContain('Contrato de locação de equipamentos nº CTR-2026-0001');
    expect(r).toContain('Locadora Modelo Ltda, inscrita no CNPJ');
    expect(r).toContain('multa por atraso de 50% do valor do contrato');
    expect(r).toContain('quatro mil e oitocentos reais');
    expect(r).toContain('6 de outubro de 2026.');
  });

  it('sem multa, juros nem caução, esses trechos somem e a numeração segue sem buracos', () => {
    const dados = contratoDeExemplo(null, '2026-10-06');
    Object.assign(dados, { multaAtraso: null, jurosMora: null, caucao: null, caucaoCondicoes: null, condicoesExtras: null, observacoes: null });
    const r = renderizarCorpo(CORPO_MODELO_PADRAO, valoresDoContrato(dados));
    expect(r).not.toContain('{{');
    expect(r).not.toContain('3.4.');
    expect(r).not.toContain('multa por atraso de');
    expect(r).not.toContain('Condições adicionais');
    expect(r).toContain('3.3.');
  });
});

describe('API de modelos de contrato', () => {
  let amb: Ambiente;
  const corpo = '# Contrato {{contrato.numero}}\n\nCliente: {{cliente.nome}}';
  const criar = async (extra: Record<string, unknown> = {}) => {
    const r = await amb.enviar('POST', '/api/modelos-contrato', { nome: 'Meu modelo', corpo, ...extra });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    return r.corpo;
  };

  beforeEach(async () => {
    amb = await criarAmbiente();
    garantirModeloPadrao(amb.app.db);
  });

  it('exige login', async () => {
    const r = await amb.app.fastify.inject({ method: 'GET', url: '/api/modelos-contrato' });
    expect(r.statusCode).toBe(401);
  });

  it('lista o padrão primeiro e traz os dados de controle', async () => {
    await criar({ nome: 'Aluguel de andaimes' });
    const r = await amb.get('/api/modelos-contrato');
    expect(r.status).toBe(200);
    expect(r.corpo.total).toBe(2);
    expect(r.corpo.itens[0]).toMatchObject({ nome: NOME_MODELO_PADRAO, padrao: true, ativo: true, versao: 1, avisos: 0, emUso: false });
    expect(r.corpo.itens[1]).toMatchObject({ nome: 'Aluguel de andaimes', padrao: false });
    expect(r.corpo.itens[1].corpo).toBeUndefined();
  });

  it('cria, lê com o texto e valida os campos de entrada', async () => {
    const m = await criar();
    expect(m).toMatchObject({ nome: 'Meu modelo', corpo, ativo: true, padrao: false, versao: 1, problemas: [] });
    expect((await amb.get(`/api/modelos-contrato/${m.id}`)).corpo.corpo).toBe(corpo);

    const sem = await amb.enviar('POST', '/api/modelos-contrato', { nome: 'x', corpo: '' });
    expect(sem.status).toBe(400);
    expect(sem.corpo.campos).toMatchObject({ nome: expect.any(String), corpo: expect.any(String) });
    expect((await amb.get('/api/modelos-contrato/9999')).status).toBe(404);
  });

  it('não repete nome, sem diferenciar maiúsculas e acentos', async () => {
    await criar({ nome: 'Locação Geral' });
    const r = await amb.enviar('POST', '/api/modelos-contrato', { nome: 'locacao geral', corpo });
    expect(r.status).toBe(409);
    expect(r.corpo.campos.nome).toBeDefined();
  });

  it('editar sobe a versão só quando o texto muda', async () => {
    const m = await criar();
    const mesmoTexto = await amb.enviar('PUT', `/api/modelos-contrato/${m.id}`, { nome: 'Outro nome', corpo, ativo: true });
    expect(mesmoTexto.corpo).toMatchObject({ nome: 'Outro nome', versao: 1 });
    const novoTexto = await amb.enviar('PUT', `/api/modelos-contrato/${m.id}`, { nome: 'Outro nome', corpo: `${corpo}\n\nMais um parágrafo.`, ativo: true });
    expect(novoTexto.corpo.versao).toBe(2);
    const desativado = await amb.enviar('PUT', `/api/modelos-contrato/${m.id}`, { nome: 'Outro nome', corpo: novoTexto.corpo.corpo, ativo: false });
    expect(desativado.corpo).toMatchObject({ ativo: false, versao: 2 });
  });

  it('o próprio nome não conta como repetido ao editar', async () => {
    const m = await criar();
    const r = await amb.enviar('PUT', `/api/modelos-contrato/${m.id}`, { nome: 'MEU MODELO', corpo, ativo: true });
    expect(r.status).toBe(200);
  });

  it('avisa de campo desconhecido, mas deixa salvar', async () => {
    const m = await criar({ corpo: 'Olá {{cliente.apelido}}\n{{contrato.valor_total' });
    expect(m.avisos).toBe(2);
    expect(m.problemas.map((p: { linha: number }) => p.linha)).toEqual([1, 2]);
    const lista = await amb.get('/api/modelos-contrato?busca=meu');
    expect(lista.corpo.itens[0].avisos).toBe(2);
  });

  it('filtra por situação e busca por nome sem acento', async () => {
    await criar({ nome: 'Máquinas pesadas' });
    await criar({ nome: 'Modelo antigo', ativo: false });
    expect((await amb.get('/api/modelos-contrato?situacao=ativos')).corpo.total).toBe(2);
    expect((await amb.get('/api/modelos-contrato?situacao=inativos')).corpo.total).toBe(1);
    expect((await amb.get('/api/modelos-contrato?busca=maquinas')).corpo.itens.map((i: { nome: string }) => i.nome)).toEqual(['Máquinas pesadas']);
  });

  it('duplica com nome livre e sem ser o padrão', async () => {
    const padrao = (await amb.get('/api/modelos-contrato')).corpo.itens[0];
    const c1 = await amb.enviar('POST', `/api/modelos-contrato/${padrao.id}/duplicar`);
    const c2 = await amb.enviar('POST', `/api/modelos-contrato/${padrao.id}/duplicar`);
    expect(c1.status).toBe(201);
    expect(c1.corpo).toMatchObject({ nome: `${NOME_MODELO_PADRAO} (cópia)`, padrao: false, ativo: true, versao: 1, corpo: CORPO_MODELO_PADRAO_NORMAL });
    expect(c2.corpo.nome).toBe(`${NOME_MODELO_PADRAO} (cópia) 2`);
  });

  it('exclui modelo comum, mas não o padrão', async () => {
    const m = await criar();
    expect((await amb.enviar('DELETE', `/api/modelos-contrato/${m.id}`)).status).toBe(204);
    expect((await amb.get(`/api/modelos-contrato/${m.id}`)).status).toBe(404);

    const padrao = (await amb.get('/api/modelos-contrato')).corpo.itens[0];
    const r = await amb.enviar('DELETE', `/api/modelos-contrato/${padrao.id}`);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('padrão');
  });

  it('modelo em uso por contrato não é excluído', async () => {
    const amb2 = await criarAmbiente({ vinculosModelo: { modeloEmUso: () => true } });
    const m = (await amb2.enviar('POST', '/api/modelos-contrato', { nome: 'Usado', corpo })).corpo;
    expect(m.emUso).toBe(true);
    const r = await amb2.enviar('DELETE', `/api/modelos-contrato/${m.id}`);
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toContain('contratos');
  });

  it('a prévia devolve o documento com dados fictícios e marca d\'água, e os problemas', async () => {
    const r = await amb.enviar('POST', '/api/modelos-contrato/previa', { corpo: 'Locatário {{cliente.nome}} {{x.y}}' });
    expect(r.status).toBe(200);
    expect(r.corpo.html).toContain('Locatário Construtora Exemplo Ltda');
    expect(r.corpo.html).toContain('PRÉ-VISUALIZAÇÃO');
    expect(r.corpo.html).toContain('Locadora Modelo Ltda');
    expect(r.corpo.problemas).toHaveLength(1);
  });

  it('a prévia usa os dados reais da empresa quando já foram preenchidos', async () => {
    const { empresa } = await import('../../db/schema');
    amb.app.db.insert(empresa).values({ id: 1, razaoSocial: 'Aluga Tudo ME', atualizadoEm: new Date().toISOString() }).run();
    const r = await amb.enviar('POST', '/api/modelos-contrato/previa', { corpo: '{{empresa.razao_social}}' });
    expect(r.corpo.html).toContain('Aluga Tudo ME');
    expect(r.corpo.html).not.toContain('Locadora Modelo Ltda');
  });

  it('a prévia não executa HTML digitado no modelo', async () => {
    const r = await amb.enviar('POST', '/api/modelos-contrato/previa', { corpo: '<script>alert(1)</script><img src=x onerror=alert(2)>' });
    expect(r.corpo.html).not.toContain('<script>alert');
    expect(r.corpo.html).not.toContain('<img src=x');
  });

  it('gera o PDF de teste com rodapé numerado', async () => {
    const r = await amb.app.fastify.inject({
      method: 'POST',
      url: '/api/modelos-contrato/previa-pdf',
      cookies: amb.cookies,
      payload: { corpo },
    });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(amb.gerador.chamadas).toBe(1);
    expect(amb.gerador.ultimasOpcoes?.rodape).toContain('Pré-visualização');
    expect(amb.gerador.ultimoHtml).toContain('Construtora Exemplo Ltda');
  });

  it('falha do gerador de PDF vira mensagem clara', async () => {
    amb.gerador.falhar = true;
    const r = await amb.enviar('POST', '/api/modelos-contrato/previa-pdf', { corpo });
    expect(r.status).toBe(503);
  });

  it('o catálogo de campos não tem chave repetida', () => {
    const chaves = CAMPOS_MODELO.map((c) => c.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
  });
});
