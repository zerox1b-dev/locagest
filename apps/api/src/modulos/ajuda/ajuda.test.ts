import { CAMPOS_MODELO } from '@locagest/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { manualEditorHtml } from '../../pdf/manual-editor-html';
import { cookiesDeUsuarioComum, criarAmbiente, type Ambiente } from '../../testes/ajudas';

let amb: Ambiente;

beforeEach(async () => {
  amb = await criarAmbiente();
});

describe('manual do editor de modelos', () => {
  it('lista todos os campos do catálogo no PDF', () => {
    const html = manualEditorHtml({ corDestaque: '#0067C0', fonte: 'inter' });
    for (const c of CAMPOS_MODELO) expect(html).toContain(`{{${c.chave}}}`);
  });

  it('entrega o PDF a qualquer usuário logado, mesmo sem permissões administrativas', async () => {
    const cookies = await cookiesDeUsuarioComum(amb);
    const res = await amb.app.fastify.inject({ method: 'GET', url: '/api/ajuda/manual-editor.pdf', cookies });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toContain('manual-editor-de-modelos.pdf');
    expect(amb.gerador.ultimoHtml).toContain('Manual do editor de modelos de contrato');
  });

  it('exige login', async () => {
    const res = await amb.app.fastify.inject({ method: 'GET', url: '/api/ajuda/manual-editor.pdf' });
    expect(res.statusCode).toBe(401);
  });
});
