import type { EmpresaDto, SalvarEmpresaInput } from '@locagest/shared';
import { eq } from 'drizzle-orm';
import type { Armazenamento } from '../../armazenamento/armazenamento';
import type { Db } from '../../db/conexao';
import { empresa, type EmpresaRow } from '../../db/schema';
import { ErroNegocio, naoEncontrado } from '../../erros';
import { detectarTipoImagem } from '../produtos/foto';
import { relogioDoSistema, type Relogio } from '../sistema/relogio';

const EXTENSAO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;
const TIPO_POR_EXTENSAO: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Dados da empresa do cliente (registro único, todos os campos opcionais) e o logotipo dos PDFs. */
export class EmpresaServico {
  private readonly relogio: Relogio;

  constructor(
    private readonly db: Db,
    private readonly armazenamento: Armazenamento,
    relogio?: Relogio,
  ) {
    this.relogio = relogio ?? relogioDoSistema;
  }

  private linha(): EmpresaRow | undefined {
    return this.db.select().from(empresa).where(eq(empresa.id, 1)).get();
  }

  obter(): EmpresaDto {
    const e = this.linha();
    return {
      razaoSocial: e?.razaoSocial ?? null,
      cnpj: e?.cnpj ?? null,
      endereco: e?.endereco ?? null,
      telefone: e?.telefone ?? null,
      email: e?.email ?? null,
      rodape: e?.rodape ?? null,
      cnaeDivisao: e?.cnaeDivisao ?? null,
      temLogotipo: !!e?.logotipoCaminho,
      logotipoMarcaDagua: e?.logotipoMarcaDagua ?? true,
      preenchida: !!e?.razaoSocial,
      atualizadoEm: e?.atualizadoEm ?? null,
    };
  }

  salvar(entrada: SalvarEmpresaInput): EmpresaDto {
    const agora = this.relogio().toISOString();
    this.db
      .insert(empresa)
      .values({ id: 1, ...entrada, atualizadoEm: agora })
      .onConflictDoUpdate({ target: empresa.id, set: { ...entrada, atualizadoEm: agora } })
      .run();
    return this.obter();
  }

  async definirLogotipo(conteudo: Buffer): Promise<EmpresaDto> {
    if (conteudo.length === 0) throw new ErroNegocio('Nenhuma imagem foi enviada.', 400);
    const tipo = detectarTipoImagem(conteudo);
    if (!tipo) throw new ErroNegocio('Envie uma imagem JPG, PNG ou WebP.', 415);

    // Chave nova a cada envio: o navegador nunca mostra um logotipo antigo em cache.
    const chave = `empresa/logotipo-${Date.now()}.${EXTENSAO[tipo]}`;
    await this.armazenamento.salvar(chave, conteudo);
    const anterior = this.linha()?.logotipoCaminho;
    const agora = this.relogio().toISOString();
    this.db
      .insert(empresa)
      .values({ id: 1, logotipoCaminho: chave, atualizadoEm: agora })
      .onConflictDoUpdate({ target: empresa.id, set: { logotipoCaminho: chave, atualizadoEm: agora } })
      .run();
    if (anterior) await this.armazenamento.remover(anterior);
    return this.obter();
  }

  async logotipo(): Promise<{ conteudo: Buffer; tipo: string }> {
    const caminho = this.linha()?.logotipoCaminho;
    const conteudo = caminho ? await this.armazenamento.ler(caminho) : null;
    if (!caminho || !conteudo) throw naoEncontrado('Logotipo');
    return { conteudo, tipo: TIPO_POR_EXTENSAO[caminho.split('.').pop() ?? ''] ?? 'image/png' };
  }

  async removerLogotipo(): Promise<EmpresaDto> {
    const caminho = this.linha()?.logotipoCaminho;
    if (!caminho) return this.obter();
    this.db.update(empresa).set({ logotipoCaminho: null, atualizadoEm: this.relogio().toISOString() }).where(eq(empresa.id, 1)).run();
    await this.armazenamento.remover(caminho);
    return this.obter();
  }
}
