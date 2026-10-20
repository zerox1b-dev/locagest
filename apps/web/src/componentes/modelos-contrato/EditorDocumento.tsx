import { campoDoModelo, CORES_DO_TEXTO, FAMILIAS_DE_FONTE, TAMANHOS_DE_FONTE_PT } from '@locagest/shared';
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import TextAlign from '@tiptap/extension-text-align';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, List, ListOrdered, Palette, Redo2, Underline as SublinhadoIcone, Undo2 } from 'lucide-react';
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MenuCampos, type ModoInsercao } from '@/componentes/modelos-contrato/MenuCampos';
import { MenuContextoEditor } from '@/componentes/modelos-contrato/MenuContextoEditor';
import { cn } from '@/lib/utils';

export interface ManipuladorDoEditor {
  /** Leva o cursor ao parágrafo que corresponde à linha do aviso (a contagem é a do texto puro). */
  irParaLinha(linha: number): void;
}

const PADRAO_CAMPO = /\{\{[^{}]*\}\}/g;

/** Destaca os campos `{{...}}` no texto: azul quando existem, vermelho ondulado quando o nome não é de nenhum campo. */
const CamposDestacados = Extension.create({
  name: 'camposDoModelo',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('camposDoModelo'),
        props: {
          decorations(estado) {
            const decoracoes: Decoration[] = [];
            estado.doc.descendants((no, pos) => {
              if (!no.isText) return;
              for (const m of (no.text ?? '').matchAll(PADRAO_CAMPO)) {
                const interno = m[0].slice(2, -2).trim();
                const valido = interno === '/se' || (interno.startsWith('#se ') && !!campoDoModelo(interno.slice(3).trim())) || !!campoDoModelo(interno);
                decoracoes.push(Decoration.inline(pos + m.index!, pos + m.index! + m[0].length, { class: valido ? 'campo-modelo' : 'campo-modelo-erro' }));
              }
            });
            return DecorationSet.create(estado.doc, decoracoes);
          },
        },
      }),
    ];
  }
});

const selectDaBarra =
  'h-8 rounded-lg border border-border border-b-input bg-card px-2 text-sm outline-none hover:bg-accent/40 focus-visible:border-b-2 focus-visible:border-b-primary';

interface Props {
  /** HTML do texto, sem a marca de formato. */
  html: string;
  aoMudar(html: string): void;
  /** Só leitura (perfil sem permissão de alterar modelos): o texto aparece, mas não se edita. */
  somenteLeitura?: boolean;
  className?: string;
}

/**
 * Editor "Normal" do modelo (estilo Word): barra de formatação e texto com títulos, listas, negrito, itálico, sublinhado, alinhamento,
 * fonte, tamanho e cor. O que ele produz cabe no formato HTML restrito que o servidor aceita; os campos do contrato continuam
 * sendo o texto `{{campo}}`, só que destacados.
 */
export const EditorDocumento = forwardRef<ManipuladorDoEditor, Props>(function EditorDocumento({ html, aoMudar, somenteLeitura = false, className }, ref) {
  const [menuContexto, setMenuContexto] = useState<{ x: number; y: number } | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, blockquote: false, code: false, codeBlock: false, horizontalRule: false, strike: false, link: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      CamposDestacados,
    ],
    content: html,
    onUpdate: ({ editor: e }) => aoMudar(e.getHTML()),
    editorProps: {
      attributes: { class: 'editor-documento', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Texto do modelo', spellcheck: 'true' },
    },
  });

  useEffect(() => {
    editor?.setEditable(!somenteLeitura);
  }, [editor, somenteLeitura]);

  // Texto trocado de fora (salvar, trocar de modo): põe no editor sem disparar nova alteração.
  useEffect(() => {
    if (editor && html !== editor.getHTML()) editor.commands.setContent(html, { emitUpdate: false });
  }, [editor, html]);

  useImperativeHandle(
    ref,
    () => ({
      irParaLinha(linha: number) {
        if (!editor) return;
        let contador = 1;
        let alvo: number | null = null;
        editor.state.doc.descendants((no, pos) => {
          if (alvo !== null || !no.isTextblock) return;
          let quebras = 0;
          no.descendants((filho) => {
            if (filho.type.name === 'hardBreak') quebras++;
          });
          if (linha >= contador && linha <= contador + quebras) alvo = pos + 1;
          contador += 1 + quebras;
        });
        if (alvo !== null) editor.chain().focus().setTextSelection(alvo).scrollIntoView().run();
      },
    }),
    [editor],
  );

  const estado = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const estilo = e.getAttributes('textStyle') as { fontFamily?: string | null; fontSize?: string | null; color?: string | null };
      const bloco = e.isActive('heading', { level: 1 }) ? 'h1' : e.isActive('heading', { level: 2 }) ? 'h2' : e.isActive('heading', { level: 3 }) ? 'h3' : 'p';
      const alinhamento = (['center', 'right', 'justify'] as const).find((a) => e.isActive({ textAlign: a })) ?? 'left';
      return {
        negrito: e.isActive('bold'),
        italico: e.isActive('italic'),
        sublinhado: e.isActive('underline'),
        lista: e.isActive('bulletList'),
        numerada: e.isActive('orderedList'),
        bloco,
        alinhamento,
        familia: estilo.fontFamily ?? '',
        tamanho: estilo.fontSize ?? '',
        cor: estilo.color ?? '',
        desfazer: e.can().undo(),
        refazer: e.can().redo(),
      };
    },
  });

  if (!editor || !estado) return null;

  function inserirCampo(chave: string, modo: ModoInsercao) {
    const paragrafo = (texto: string) => ({ type: 'paragraph', content: [{ type: 'text', text: texto }] });
    if (campoDoModelo(chave)?.bloco) {
      editor!.chain().focus().insertContent(paragrafo(`{{${chave}}}`)).run();
    } else if (modo === 'condicional') {
      editor!
        .chain()
        .focus()
        .insertContent([paragrafo(`{{#se ${chave}}}`), paragrafo(`Texto que só aparece se houver valor: {{${chave}}}`), paragrafo('{{/se}}')])
        .run();
    } else {
      editor!.chain().focus().insertContent(`{{${chave}}}`).run();
    }
  }

  async function editarTexto(acao: 'cortar' | 'copiar' | 'colar') {
    const { from, to } = editor!.state.selection;
    try {
      if (acao === 'colar') {
        const texto = await navigator.clipboard.readText();
        if (texto) editor!.chain().focus().insertContent(texto).run();
        return;
      }
      if (from === to) return;
      await navigator.clipboard.writeText(editor!.state.doc.textBetween(from, to, '\n'));
      if (acao === 'cortar') editor!.chain().focus().deleteSelection().run();
    } catch {
      toast.error('Não foi possível usar a área de transferência. Use Ctrl+C, Ctrl+X ou Ctrl+V.');
    }
  }

  const botao = (rotulo: string, icone: React.ReactNode, ativo: boolean, aoClicar: () => void, desabilitado = false) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={rotulo}
      title={rotulo}
      aria-pressed={ativo}
      disabled={desabilitado}
      className={cn(ativo && 'bg-accent text-accent-foreground')}
      onMouseDown={(e) => e.preventDefault()}
      onClick={aoClicar}
    >
      {icone}
    </Button>
  );
  const separador = <span className="mx-1 h-5 w-px bg-border" aria-hidden />;

  return (
    <div className={cn('rounded-xl border bg-card', className)}>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-t-xl border-b bg-card px-2 py-1.5" role="toolbar" aria-label="Formatação do texto">
        {botao('Desfazer', <Undo2 />, false, () => editor.chain().focus().undo().run(), !estado.desfazer)}
        {botao('Refazer', <Redo2 />, false, () => editor.chain().focus().redo().run(), !estado.refazer)}
        {separador}
        <select
          aria-label="Estilo do parágrafo"
          title="Estilo do parágrafo"
          className={cn(selectDaBarra, 'w-40')}
          value={estado.bloco}
          onChange={(e) => {
            const v = e.target.value;
            const cadeia = editor.chain().focus();
            if (v === 'p') cadeia.setParagraph().run();
            else cadeia.setHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
          }}
        >
          <option value="p">Parágrafo</option>
          <option value="h1">Título do documento</option>
          <option value="h2">Título de cláusula</option>
          <option value="h3">Subtítulo</option>
        </select>
        <select
          aria-label="Fonte"
          title="Fonte"
          className={cn(selectDaBarra, 'w-32')}
          value={FAMILIAS_DE_FONTE.find((f) => f.css === estado.familia)?.css ?? ''}
          onChange={(e) => (e.target.value ? editor.chain().focus().setFontFamily(e.target.value).run() : editor.chain().focus().unsetFontFamily().run())}
        >
          <option value="">Padrão</option>
          {FAMILIAS_DE_FONTE.map((f) => (
            <option key={f.chave} value={f.css}>
              {f.rotulo}
            </option>
          ))}
        </select>
        <select
          aria-label="Tamanho da letra"
          title="Tamanho da letra"
          className={cn(selectDaBarra, 'w-20')}
          value={TAMANHOS_DE_FONTE_PT.map((n) => `${n}pt`).find((t) => t === estado.tamanho) ?? ''}
          onChange={(e) => (e.target.value ? editor.chain().focus().setFontSize(e.target.value).run() : editor.chain().focus().unsetFontSize().run())}
        >
          <option value="">10 pt</option>
          {TAMANHOS_DE_FONTE_PT.filter((n) => n !== 10).map((n) => (
            <option key={n} value={`${n}pt`}>
              {n} pt
            </option>
          ))}
        </select>
        {separador}
        {botao('Negrito', <Bold />, estado.negrito, () => editor.chain().focus().toggleBold().run())}
        {botao('Itálico', <Italic />, estado.italico, () => editor.chain().focus().toggleItalic().run())}
        {botao('Sublinhado', <SublinhadoIcone />, estado.sublinhado, () => editor.chain().focus().toggleUnderline().run())}
        <Popover>
          <PopoverTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Cor do texto" title="Cor do texto" onMouseDown={(e) => e.preventDefault()} />}>
            <Palette style={estado.cor ? { color: estado.cor } : undefined} />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-52 gap-2">
            <p className="text-xs text-muted-foreground">Cor do texto</p>
            <div className="flex flex-wrap gap-1.5">
              {CORES_DO_TEXTO.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.rotulo}
                  aria-label={c.rotulo}
                  className="size-7 rounded-full border border-border outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  style={{ backgroundColor: c.hex }}
                  onClick={() => editor.chain().focus().setColor(c.hex).run()}
                />
              ))}
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => editor.chain().focus().unsetColor().run()}>
              Cor padrão
            </Button>
          </PopoverContent>
        </Popover>
        {separador}
        {botao('Alinhar à esquerda', <AlignLeft />, estado.alinhamento === 'left', () => editor.chain().focus().setTextAlign('left').run())}
        {botao('Centralizar', <AlignCenter />, estado.alinhamento === 'center', () => editor.chain().focus().setTextAlign('center').run())}
        {botao('Alinhar à direita', <AlignRight />, estado.alinhamento === 'right', () => editor.chain().focus().setTextAlign('right').run())}
        {botao('Justificar', <AlignJustify />, estado.alinhamento === 'justify', () => editor.chain().focus().setTextAlign('justify').run())}
        {separador}
        {botao('Lista com marcadores', <List />, estado.lista, () => editor.chain().focus().toggleBulletList().run())}
        {botao('Lista numerada', <ListOrdered />, estado.numerada, () => editor.chain().focus().toggleOrderedList().run())}
        {separador}
        <MenuCampos aoEscolher={inserirCampo} />
      </div>
      <div
        onContextMenu={(e) => {
          // Shift + botão direito mantém o menu normal do navegador.
          if (e.shiftKey) return;
          e.preventDefault();
          setMenuContexto({ x: e.clientX, y: e.clientY });
        }}
      >
        <EditorContent editor={editor} />
      </div>
      {menuContexto && (
        <MenuContextoEditor x={menuContexto.x} y={menuContexto.y} aoEscolherCampo={inserirCampo} aoEditar={(acao) => void editarTexto(acao)} aoFechar={() => setMenuContexto(null)} />
      )}
    </div>
  );
});
