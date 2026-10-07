import { describe, expect, it, vi } from 'vitest';
import { criarAmbiente } from '../../testes/ajudas';
import {
  BrasilApiCep,
  ConsultaCepComCache,
  ConsultaCepComReserva,
  ViaCep,
  type ConsultaCep,
} from './consulta-cep';

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });
const ENDERECO = { cep: '29010120', logradouro: 'Rua Duque de Caxias', bairro: 'Centro', cidade: 'Vitória', uf: 'ES' };

describe('BrasilApiCep', () => {
  it('converte a resposta para o formato do cadastro', async () => {
    const fonte = new BrasilApiCep('https://x.test', 1000, async () =>
      json({ cep: '29010120', state: 'es', city: 'Vitória', neighborhood: 'Centro', street: 'Rua Duque de Caxias', service: 'open-cep' }),
    );
    expect(await fonte.consultar('29010120')).toEqual(ENDERECO);
  });

  it('CEP de cidade pequena vem sem rua e bairro', async () => {
    const fonte = new BrasilApiCep('https://x.test', 1000, async () => json({ cep: '29900000', state: 'ES', city: 'Linhares', neighborhood: '', street: '' }));
    expect(await fonte.consultar('29900000')).toEqual({ cep: '29900000', logradouro: null, bairro: null, cidade: 'Linhares', uf: 'ES' });
  });

  it('envia User-Agent próprio (a fonte recusa requisições sem identificação)', async () => {
    const buscar = vi.fn(async () => json({ cep: '29010120', state: 'ES', city: 'Vitória' }));
    await new BrasilApiCep('https://x.test', 1000, buscar).consultar('29010120');
    const cabecalhos = (buscar.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1].headers;
    expect(cabecalhos['user-agent']).toContain('LocaGest');
  });
});

describe('ViaCep', () => {
  it('converte a resposta e entende o "erro": true de CEP inexistente', async () => {
    const ok = new ViaCep('https://x.test', 1000, async () =>
      json({ cep: '29010-120', logradouro: 'Rua Duque de Caxias', bairro: 'Centro', localidade: 'Vitória', uf: 'ES' }),
    );
    expect(await ok.consultar('29010120')).toEqual(ENDERECO);
    const inexistente = new ViaCep('https://x.test', 1000, async () => json({ erro: true }));
    await expect(inexistente.consultar('00000000')).rejects.toThrow();
  });
});

describe('ConsultaCepComReserva', () => {
  const fora = new BrasilApiCep('https://x.test', 1000, async () => json({}, 500));
  const naoAcha = new BrasilApiCep('https://x.test', 1000, async () => json({ message: 'x' }, 404));
  const acha = new ViaCep('https://x.test', 1000, async () => json({ logradouro: 'Rua Duque de Caxias', bairro: 'Centro', localidade: 'Vitória', uf: 'ES' }));

  it('usa a reserva quando a principal não acha (404 pode ser falha interna dela)', async () => {
    const c = new ConsultaCepComReserva([naoAcha, acha]);
    expect(await c.consultar('29010120')).toMatchObject({ cidade: 'Vitória', uf: 'ES' });
  });

  it('usa a reserva quando a principal está fora do ar', async () => {
    const c = new ConsultaCepComReserva([fora, acha]);
    expect(await c.consultar('29010120')).toMatchObject({ cidade: 'Vitória' });
  });

  it('só diz "não encontrado" quando uma fonte respondeu que o CEP não existe', async () => {
    const inexistente = new ViaCep('https://x.test', 1000, async () => json({ erro: true }));
    await expect(new ConsultaCepComReserva([naoAcha, inexistente]).consultar('00000000')).rejects.toMatchObject({ status: 404 });
  });

  it('com todas as fontes fora do ar, avisa que dá para preencher à mão', async () => {
    await expect(new ConsultaCepComReserva([fora, fora]).consultar('29010120')).rejects.toMatchObject({ status: 503 });
  });
});

describe('ConsultaCepComCache', () => {
  it('guarda o resultado e limita as consultas por minuto', async () => {
    let agora = 0;
    const origem: ConsultaCep = { consultar: vi.fn(async (cep: string) => ({ ...ENDERECO, cep })) };
    const c = new ConsultaCepComCache(origem, 1000, 2, () => agora);
    await c.consultar('29010120');
    await c.consultar('29010120');
    expect(origem.consultar).toHaveBeenCalledTimes(1);
    await c.consultar('29100000');
    await expect(c.consultar('29200000')).rejects.toMatchObject({ status: 429 });
    agora = 61_000;
    await c.consultar('29200000');
    expect(origem.consultar).toHaveBeenCalledTimes(3);
  });
});

describe('rota /api/cep/:cep', () => {
  it('devolve o endereço, aceitando o CEP com ou sem hífen', async () => {
    const consultar = vi.fn(async () => ENDERECO);
    const amb = await criarAmbiente({ consultaCep: { consultar } });
    const r = await amb.get('/api/cep/29010-120');
    expect(r.status).toBe(200);
    expect(r.corpo).toEqual(ENDERECO);
    expect(consultar).toHaveBeenCalledWith('29010120');
  });

  it('recusa CEP de formato errado sem chamar a fonte externa', async () => {
    const consultar = vi.fn(async () => ENDERECO);
    const amb = await criarAmbiente({ consultaCep: { consultar } });
    expect((await amb.get('/api/cep/123')).status).toBe(400);
    expect((await amb.get('/api/cep/abcdefgh')).status).toBe(400);
    expect(consultar).not.toHaveBeenCalled();
  });

  it('exige login', async () => {
    const amb = await criarAmbiente({ consultaCep: { consultar: async () => ENDERECO } });
    const res = await amb.app.fastify.inject({ method: 'GET', url: '/api/cep/29010120' });
    expect(res.statusCode).toBe(401);
  });

  it('repassa "não encontrado" com mensagem clara', async () => {
    const { cepNaoEncontrado } = await import('./consulta-cep');
    const amb = await criarAmbiente({
      consultaCep: {
        consultar: async () => {
          throw cepNaoEncontrado();
        },
      },
    });
    const r = await amb.get('/api/cep/00000000');
    expect(r.status).toBe(404);
    expect(r.corpo.erro).toContain('manualmente');
  });
});
