import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { ProdutosRepositorio } from './repositorio';

export const FOTO_TAMANHO_MAXIMO = 5 * 1024 * 1024;
export const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'] as const;

type TipoFoto = (typeof TIPOS_FOTO)[number];
const EXTENSAO: Record<TipoFoto, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TIPO_POR_EXTENSAO = Object.fromEntries(Object.entries(EXTENSAO).map(([t, e]) => [e, t])) as Record<string, TipoFoto>;

/** Confere o conteúdo real do arquivo, sem confiar no tipo informado pelo navegador. */
export function detectarTipoImagem(b: Buffer): TipoFoto | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

export class FotosProdutoServico {
  constructor(
    private readonly db: Db,
    private readonly armazenamento: Armazenamento,
  ) {}

  async definir(produtoId: number, conteudo: Buffer): Promise<void> {
    const repo = new ProdutosRepositorio(this.db);
    const produto = repo.produtoPorId(produtoId)?.produto;
    if (!produto) throw naoEncontrado('Produto');

    if (conteudo.length === 0) throw new ErroNegocio('Nenhuma imagem foi enviada.', 400);
    const tipo = detectarTipoImagem(conteudo);
    if (!tipo) throw new ErroNegocio('Envie uma imagem JPG, PNG ou WebP.', 415);

    // Chave nova a cada envio: o navegador nunca mostra uma foto antiga em cache.
    const chave = `produtos/${produtoId}/foto-${Date.now()}.${EXTENSAO[tipo]}`;
    await this.armazenamento.salvar(chave, conteudo);
    repo.atualizarProduto(produtoId, { fotoCaminho: chave });
    if (produto.fotoCaminho) await this.armazenamento.remover(produto.fotoCaminho);
  }

  async obter(produtoId: number): Promise<{ conteudo: Buffer; tipo: TipoFoto }> {
    const produto = new ProdutosRepositorio(this.db).produtoPorId(produtoId)?.produto;
    if (!produto) throw naoEncontrado('Produto');
    const conteudo = produto.fotoCaminho ? await this.armazenamento.ler(produto.fotoCaminho) : null;
    if (!produto.fotoCaminho || !conteudo) throw naoEncontrado('Foto');
    const extensao = produto.fotoCaminho.split('.').pop() ?? '';
    return { conteudo, tipo: TIPO_POR_EXTENSAO[extensao] ?? 'image/jpeg' };
  }

  async remover(produtoId: number): Promise<void> {
    const repo = new ProdutosRepositorio(this.db);
    const produto = repo.produtoPorId(produtoId)?.produto;
    if (!produto) throw naoEncontrado('Produto');
    if (!produto.fotoCaminho) return;
    repo.atualizarProduto(produtoId, { fotoCaminho: null });
    await this.armazenamento.remover(produto.fotoCaminho);
  }
}
