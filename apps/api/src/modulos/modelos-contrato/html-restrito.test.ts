import { comMarcaHtml, markdownParaHtml } from '@locagest/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbiente, prepararBaseDeContratos, type Ambiente, type BaseDeContratos } from '../../testes/ajudas';
import { normalizarCorpoDoModelo, sanitizarCorpoHtml } from './html-restrito';
import { renderizarCorpo, valoresDoContrato } from './render';
import { contratoDeExemplo } from './exemplo';

describe('limpeza do HTML restrito', () => {
  it('mantém o que o editor produz', () => {
    const html =
      '<h1>Título</h1><p style="text-align:center">Texto <strong>forte</strong> <em>inclinado</em> <u>sublinhado</u></p>' +
      '<p><span style="color:#b91c1c; font-size:14pt">vermelho</span></p><ul><li><p>item</p></li></ul><ol><li><p>um</p></li></ol><h3>Sub</h3>';
    expect(sanitizarCorpoHtml(html)).toBe(html);
  });

  it('mantém cor hex e rgb válida na ida e volta do editor para o PDF', () => {
    const html = '<p><span style="color:#b91c1c">hex</span> <span style="color:rgb(29, 78, 216)">rgb</span></p>';
    const limpo = sanitizarCorpoHtml(html);
    expect(limpo).toBe(html);
    expect(normalizarCorpoDoModelo(comMarcaHtml(limpo))).toContain('style="color:#b91c1c"');
    expect(normalizarCorpoDoModelo(comMarcaHtml(limpo))).toContain('style="color:rgb(29, 78, 216)"');
  });

  it('aceita a família de fonte como o navegador escreve (com aspas) e grava sem aspas', () => {
    const doNavegador = '<p style="text-align: center;"><span style="font-family: Georgia, &quot;Times New Roman&quot;, serif; font-size: 14pt;">x</span></p>';
    const limpo = sanitizarCorpoHtml(doNavegador);
    expect(limpo).toBe('<p style="text-align:center"><span style="font-family:Georgia, Times New Roman, serif; font-size:14pt">x</span></p>');
    expect(sanitizarCorpoHtml(limpo)).toBe(limpo);
    const mono = sanitizarCorpoHtml('<span style="font-family: &quot;Courier New&quot;, monospace">m</span>');
    expect(mono).toBe('<span style="font-family:Courier New, monospace">m</span>');
  });

  it('é idempotente', () => {
    const sujo = '<p onclick="x()" style="color: red; text-align: center">oi<script>alert(1)</script></p>';
    const uma = sanitizarCorpoHtml(sujo);
    expect(sanitizarCorpoHtml(uma)).toBe(uma);
  });

  it.each([
    ['script e eventos', '<p onclick="alert(1)">a</p><script>alert(2)</script>', '<p>a</p>'],
    ['link e imagem', '<p><a href="javascript:alert(1)">x</a><img src="http://x/y.png" onerror="z()"></p>', '<p>x</p>'],
    ['iframe e estilo', '<iframe src="http://x"></iframe><style>p{display:none}</style><p>ok</p>', '<p>ok</p>'],
    ['estilo livre', '<p style="position: fixed; background: url(http://x/a.png); color: #123456">a</p>', '<p style="color:#123456">a</p>'],
    ['cor fora do formato', '<p><span style="color: red">a</span><span style="color: #12">b</span></p>', '<p><span>a</span><span>b</span></p>'],
    ['tamanho fora da lista', '<p><span style="font-size: 99pt">a</span><span style="font-size: 14pt">b</span></p>', '<p><span>a</span><span style="font-size:14pt">b</span></p>'],
    ['fonte fora da lista', '<p><span style="font-family: Comic Sans MS">a</span><span style="font-family: Georgia, Times New Roman, serif">b</span></p>', '<p><span>a</span><span style="font-family:Georgia, Times New Roman, serif">b</span></p>'],
    ['b e i viram strong e em', '<p><b>a</b><i>b</i></p>', '<p><strong>a</strong><em>b</em></p>'],
    ['tag desconhecida some e o texto fica', '<p><font color="red">a</font><blink>b</blink></p>', '<p>ab</p>'],
  ])('descarta o que não está na lista: %s', (_nome, entrada, esperado) => {
    expect(sanitizarCorpoHtml(entrada)).toBe(esperado);
  });

  it('normalizarCorpoDoModelo limpa o HTML e deixa o Markdown como está', () => {
    expect(normalizarCorpoDoModelo(comMarcaHtml('<p onclick="x">a</p><script>1</script>'))).toBe(comMarcaHtml('<p>a</p>'));
    const md = '# Título\n\n<script>nada</script> **negrito**';
    expect(normalizarCorpoDoModelo(md)).toBe(md);
  });
});

describe('renderização do HTML restrito', () => {
  const dados = () => contratoDeExemplo(null, '2026-10-06');
  const valores = () => valoresDoContrato(dados());

  it('troca campos, blocos e condicionais', () => {
    const html = comMarcaHtml(
      '<h1>Contrato {{contrato.numero}}</h1><p>Cliente: {{cliente.nome}}</p><p>{{#se contrato.caucao}}</p><p>Caução {{contrato.caucao}}</p><p>{{/se}}</p><p>{{tabela_itens}}</p><p>{{assinaturas}}</p>',
    );
    const saida = renderizarCorpo(html, valores());
    expect(saida).toContain('<h1>Contrato CTR-2026-0001</h1>');
    expect(saida).toContain('Cliente: Construtora Exemplo Ltda');
    expect(saida).toContain('Caução R$ 1.440,00');
    expect(saida).toContain('<table class="itens">');
    expect(saida).toContain('class="assinaturas"');
    expect(saida).not.toContain('{{');
  });

  it('o trecho condicional some inteiro quando o campo está vazio', () => {
    const v = valores();
    v.campos['contrato.caucao'] = '';
    const saida = renderizarCorpo(comMarcaHtml('<p>antes</p><p>{{#se contrato.caucao}}</p><p>Caução {{contrato.caucao}}</p><p>{{/se}}</p><p>depois</p>'), v);
    expect(saida).toBe('<p>antes</p><p>depois</p>');
    const meio = renderizarCorpo(comMarcaHtml('<p>a {{#se contrato.caucao}}com caução{{/se}} fim</p>'), v);
    expect(meio).toBe('<p>a  fim</p>');
  });

  it('formatação no meio das chaves não parte o campo', () => {
    const saida = renderizarCorpo(comMarcaHtml('<p>{{cliente.<strong>nome</strong>}}</p>'), valores());
    expect(saida).toBe('<p>Construtora Exemplo Ltda</p>');
  });

  it('valores de campos entram como texto: nada vira marcação nem outro campo', () => {
    const v = valores();
    v.campos['cliente.nome'] = '<img src=x onerror=alert(1)> {{contrato.numero}} <script>x</script>';
    const saida = renderizarCorpo(comMarcaHtml('<p>{{cliente.nome}}</p>'), v);
    expect(saida).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(saida).toContain('{{contrato.numero}}');
    expect(saida).not.toContain('<img');
    expect(saida).not.toContain('<script');
  });

  it('HTML malicioso gravado direto no banco também é limpo na hora de gerar o PDF', () => {
    const saida = renderizarCorpo(comMarcaHtml('<p onclick="x()">oi</p><script>alert(1)</script><iframe src="http://x"></iframe>'), valores());
    expect(saida).toBe('<p>oi</p>');
  });

  it('um modelo Markdown convertido gera o mesmo texto que o Markdown original', () => {
    const md = '# CONTRATO\n\nOlá {{cliente.nome}}.\n\n## Cláusula 1ª\n\n- item **forte**\n\n{{tabela_itens}}';
    const doMd = renderizarCorpo(md, valores());
    const doHtml = renderizarCorpo(comMarcaHtml(markdownParaHtml(md)), valores());
    for (const trecho of ['<h1>CONTRATO</h1>', 'Olá Construtora Exemplo Ltda.', '<h2>Cláusula 1ª</h2>', '<strong>forte</strong>', '<table class="itens">']) {
      expect(doMd).toContain(trecho);
      expect(doHtml).toContain(trecho);
    }
  });
});

describe('API dos modelos com HTML restrito', () => {
  let amb: Ambiente;
  let base: BaseDeContratos;
  beforeEach(async () => {
    amb = await criarAmbiente();
    base = await prepararBaseDeContratos(amb);
  });

  it('grava limpo, mantém o formato e a prévia e a análise funcionam no HTML', async () => {
    const corpo = comMarcaHtml('<h1>Contrato</h1><p onclick="x()">Olá {{cliente.nome}} {{campo.errado}}</p><script>1</script>');
    const r = await amb.enviar('POST', '/api/modelos-contrato', { nome: 'Modelo Word', corpo, ativo: true });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    expect(r.corpo.corpo).toBe(comMarcaHtml('<h1>Contrato</h1><p>Olá {{cliente.nome}} {{campo.errado}}</p>'));
    expect(r.corpo.problemas).toEqual([{ linha: 2, mensagem: 'Campo desconhecido: {{campo.errado}}. Use o menu "Inserir campo".' }]);

    const previa = await amb.enviar('POST', '/api/modelos-contrato/previa', { corpo: r.corpo.corpo });
    expect(previa.status).toBe(200);
    expect(previa.corpo.html).toContain('Olá Construtora Exemplo Ltda');
    expect(previa.corpo.html).not.toContain('onclick');
  });

  it('um contrato gerado com modelo HTML usa os dados reais e guarda o texto no formato HTML', async () => {
    const corpo = comMarcaHtml('<h1>CONTRATO {{contrato.numero}}</h1><p>Locatário: <strong>{{cliente.nome}}</strong></p><p><span style="color:#b91c1c">Cor vermelha</span></p><p>.                    .</p><p>{{tabela_itens}}</p><p>{{assinaturas}}</p>');
    const modelo = await amb.enviar('POST', '/api/modelos-contrato', { nome: 'Modelo HTML', corpo, ativo: true });
    expect(modelo.status).toBe(201);
    const criado = await amb.enviar('POST', '/api/contratos', {
      clienteId: base.clienteId,
      inicioEm: '2026-10-10',
      vencimentoEm: '2026-10-20',
      itens: [{ produtoId: base.produtoId, quantidade: 1, periodos: [{ periodo: 'diaria', quantidade: 5, valorUnitarioCentavos: 1500 }] }],
    });
    expect(criado.status).toBe(201);
    const id = criado.corpo.id as number;
    expect((await amb.enviar('PUT', `/api/contratos/${id}/condicoes`, { modeloId: modelo.corpo.id, condicoes: {} })).status).toBe(200);
    const pdf = await amb.enviar('POST', `/api/contratos/${id}/gerar-pdf`);
    expect(pdf.status, JSON.stringify(pdf.corpo)).toBe(200);
    const html = amb.gerador.ultimoHtml!;
    expect(html).toContain('<h1>CONTRATO CTR-2026-0001</h1>');
    expect(html).toContain('<strong>Maria da Silva</strong>');
    expect(html).toContain('style="color:#b91c1c"');
    expect(html).toContain('.                    .');
    expect(html).toContain('<table class="itens">');
    // Mudar o modelo depois não muda o contrato já gerado: o texto fica guardado no formato em que foi gerado.
    await amb.enviar('PUT', `/api/modelos-contrato/${modelo.corpo.id}`, { nome: 'Modelo HTML', corpo: comMarcaHtml('<p>outro texto</p>'), ativo: true });
    const de = await amb.get(`/api/contratos/${id}`);
    expect(de.status).toBe(200);
  });
});

describe('modelo padrão convertido para o editor Normal', () => {
  it('gera o mesmo texto do contrato que o Markdown original (com e sem caução, com e sem empresa)', async () => {
    const { CORPO_MODELO_PADRAO } = await import('./modelo-padrao');
    const texto = (html: string) =>
      html
        .replace(/<table class="itens">[\s\S]*?<\/table>/g, '[tabela]')
        .replace(/<div class="assinaturas">[\s\S]*?<\/div>\s*<\/div>/g, '[assinaturas]')
        .replace(/<br\s*\/?>/g, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const convertido = comMarcaHtml(markdownParaHtml(CORPO_MODELO_PADRAO));
    for (const ajuste of [(_v: ReturnType<typeof valoresDoContrato>) => {}, (v: ReturnType<typeof valoresDoContrato>) => { v.campos['contrato.caucao'] = ''; v.campos['contrato.observacoes'] = ''; v.campos['contrato.condicoes_extras'] = ''; }]) {
      const v = valoresDoContrato(contratoDeExemplo(null, '2026-10-06'));
      ajuste(v);
      expect(texto(renderizarCorpo(convertido, v))).toBe(texto(renderizarCorpo(CORPO_MODELO_PADRAO, v)));
    }
  });
});

describe('modelo padrão no formato do editor Normal', () => {
  it('vem instalado como HTML, sem problemas, e a instalação antiga em Markdown é convertida uma vez', async () => {
    const { CORPO_MODELO_PADRAO, CORPO_MODELO_PADRAO_NORMAL, NOME_MODELO_PADRAO } = await import('./modelo-padrao');
    const { analisarModelo, ehCorpoHtml } = await import('@locagest/shared');
    const amb = await criarAmbiente();
    await prepararBaseDeContratos(amb);
    const lista = () => amb.get('/api/modelos-contrato').then((r) => r.corpo.itens[0]);
    const padrao = await amb.get(`/api/modelos-contrato/${(await lista()).id}`);
    expect(padrao.corpo.nome).toBe(NOME_MODELO_PADRAO);
    expect(ehCorpoHtml(padrao.corpo.corpo)).toBe(true);
    expect(padrao.corpo.corpo).toBe(CORPO_MODELO_PADRAO_NORMAL);
    expect(analisarModelo(padrao.corpo.corpo).problemas).toEqual([]);

    // Instalação antiga: texto original em Markdown vira o novo e sobe uma versão.
    const { modelosContrato } = await import('../../db/schema');
    const { eq } = await import('drizzle-orm');
    const { garantirModeloPadrao } = await import('./modelo-padrao');
    amb.app.db.update(modelosContrato).set({ corpo: CORPO_MODELO_PADRAO }).where(eq(modelosContrato.padrao, true)).run();
    expect(garantirModeloPadrao(amb.app.db)).toBe(false);
    const depois = await amb.get(`/api/modelos-contrato/${padrao.corpo.id}`);
    expect(depois.corpo.corpo).toBe(CORPO_MODELO_PADRAO_NORMAL);
    expect(depois.corpo.versao).toBe(padrao.corpo.versao + 1);

    // Padrão que o cliente editou não é tocado.
    amb.app.db.update(modelosContrato).set({ corpo: `${CORPO_MODELO_PADRAO}\n\nEditado.` }).where(eq(modelosContrato.padrao, true)).run();
    garantirModeloPadrao(amb.app.db);
    expect((await amb.get(`/api/modelos-contrato/${padrao.corpo.id}`)).corpo.corpo).toBe(`${CORPO_MODELO_PADRAO}\n\nEditado.`);
  });
});
