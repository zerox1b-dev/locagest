# Roadmap da versão 1.0 (renovação visual)

Anotações de 17/10/2026. Nada aqui foi implementado ainda; é o plano combinado para as betas da 1.0.

## Versionamento

- As betas passam a ser `1.0.0-beta.1`, `1.0.0-beta.2`, ... até a estável `1.0.0`. Correções depois do lançamento: `1.0.1`, `1.0.2`.
- **Feito:** a base (`1.0.0`) fica no `apps/desktop/package.json` e o `N` da beta é o próximo depois das betas já publicadas (`scripts/versao.mjs`).
- Mudança de banco (migration nova) só sai numa linha de versão nova (ex.: 1.1.0), fora da beta da linha anterior; ver `arquitetura.md` (Versão do sistema).
- O selo BETA do menu lateral continua valendo enquanto a versão tiver `-beta`.

## Objetivo visual

- Tirar a cara de "painel genérico de IA". Inspiração principal: apps do macOS (Finder, Configurações do Sistema): limpo, fluido, com respiro.
- Referências enviadas pelo usuário (menu lateral e dashboards escuros): menu lateral em "vidro" com item ativo em pílula e
  barra de destaque, busca no topo com atalho, perfil do usuário na base do menu, cartões com cantos bem arredondados e
  bordas sutis, números grandes nos indicadores, gráficos suaves com tooltip, selo de variação (+8,4%).
  Ressalvas: não copiar cartão de "upgrade" nem assistente de IA; manter a regra do projeto (ícones Lucide, sem emoji,
  cores/fonte/arredondamento em tokens, cor de destaque editável em Configurações > Aparência, claro e escuro).
- Fluidez: transições curtas entre páginas, listas e cartões entrando suave, menu e painéis com mola, carregamento
  com esqueletos; respeitar "reduzir movimento" do Windows.
- Composição: hoje muita coisa fica colada à esquerda e o lado direito sobra vazio (atualização, cadastros).
  Usar largura máxima por tipo de tela, conteúdo centralizado, duas colunas em formulários, painel lateral de resumo/ações;
  reorganizar Configurações (seções alinhadas e agrupadas).
- Ferramenta de design: skill `impeccable`, com protótipos mostrados ao usuário antes de implementar.

## Ordem de trabalho

1. **Tela inicial** (feito: blocos personalizáveis por usuário com arrastar e redimensionar, gráfico com shadcn/Recharts; ver `arquitetura.md` §10).
2. Base visual **Nativo Windows** (feito: tokens, componentes base, menu e janela com Mica, Configurações em cartões de linha; ver `DESIGN.md`). Falta revisar tela a tela (formulários de orçamento e contrato, detalhes, cadastro) e as animações de página.
3. Telas de cadastro e listagens (composição e alinhamento).
4. Configurações.
5. Revisão geral, modo escuro e acessibilidade; lançar a `1.0.0`.

## Tela inicial (decidido em 17/10/2026)

- **Personalização:** a pessoa liga/desliga blocos e muda a ordem num modo "Personalizar" (sem arrastar/redimensionar livre).
- **Escopo:** por usuário; o administrador define o padrão para usuários novos.
- **Catálogo inicial de blocos:** contratos ativos, a vencer em 8 a 30 dias, perto de vencer (já existem) + orçamentos recentes e
  reservas perto de expirar, gráfico de contratos ativos no tempo, itens em manutenção/indisponíveis, totais do mês.
- Protótipo aprovado e implementado (arrastar e redimensionar livre, em vez de só ordenar).

### Ideias originais

- Manter as colunas de contratos (ativos, a vencer em 8 a 30 dias, perto de vencer em 7 dias ou menos).
- Ocupar a parte de baixo, hoje vazia, com blocos opcionais: orçamentos recentes e reservas perto de expirar,
  gráfico de contratos ativos ao longo do tempo, itens em manutenção/indisponíveis, totais do mês.
- Ideia do usuário: a tela inicial ser **personalizável** (cada pessoa escolhe o que quer ver).

## Lista de tarefas (pedida em 17/10/2026)

> **A (editor de contrato) feito:** HTML restrito, dois modos (Normal e Markdown) e pré-visualização sob demanda; ver `arquitetura.md` §12.

Cada etapa abaixo é feita e publicada como beta separada, depois de aprovada pelo usuário. Antes de tocar numa tela, mostrar o protótipo (skill `impeccable`).

### A. Editor de modelo de contrato (dois modos, sem pré-visualização ao vivo)

1. **Decidir o formato guardado.** Hoje o texto é um Markdown mínimo com `{{campos}}`, e o PDF sai igual à pré-visualização porque o sistema controla a marcação.
   Para o modo "como o Word" (fonte, tamanho, cor, alinhamento), o Markdown não basta. Opções: (a) guardar HTML restrito (lista fixa de tags e estilos, tudo limpo no servidor);
   (b) manter Markdown e só oferecer o que ele expressa (negrito, itálico, títulos, listas, alinhamento por convenção). Recomendado: (a), com conversão Markdown <-> HTML para os modelos existentes não quebrarem.
2. **Dois modos de edição** com alternância no topo do editor: "Markdown" (como hoje) e "Normal" (estilo Word/Medium: barra de formatação, títulos, negrito/itálico/sublinhado, listas, alinhamento, fonte e tamanho, cor, recuo).
   Biblioteca candidata: Tiptap (ProseMirror), com os campos `{{...}}`, `{{#se}}`, `{{tabela_itens}}` e `{{assinaturas}}` como blocos/marcas próprias (menu de campos e botão direito continuam).
3. **Trocar de modo sem perder nada** (converter nos dois sentidos e avisar quando algo do modo Normal não existe em Markdown).
4. **Tirar a pré-visualização simultânea** e dar mais espaço ao texto: botão "Mostrar pré-visualização" abre uma visão em tela cheia (ou painel que se fecha) com o contrato como PDF de teste, só quando pedido.
5. **PDF e validação:** o gerador (`contrato-html.ts`) e `analisarModelo` passam a aceitar o formato novo; sanitizar no servidor; testes de ida e volta.
6. **Modelos já gravados** continuam abrindo e gerando o mesmo PDF (contratos antigos guardam o retrato do texto, então não mudam).

### B. Preenchimento de tela em todo o sistema

7. **Levantamento** tela a tela do que está "colado à esquerda" com a direita vazia (Configurações, cadastros, detalhes, listas).
8. **Largura e colunas por tipo de tela:** formulários em duas colunas, grupos lado a lado, painel lateral de resumo/ações; largura máxima só onde ajuda a leitura.
9. **Configurações > Dados e backup:** cartões lado a lado (backup e restauração em uma linha; local dos dados ao lado ou abaixo, ocupando a largura).
10. **Configurações > Padrões do sistema:** orçamento e reserva lado a lado, multa/juros/caução em outro grupo, avisos e numeração em grupos próprios, todos em grade.
11. **Demais seções de Configurações** (Empresa, Aparência, Licença, Atualização, E-mail, Auditoria) na mesma grade.

### C. Visual "menos cara de IA" (impeccable) no sistema todo

12. **Admitir o que falta:** só a tela inicial recebeu o tratamento; menu lateral, cartões, formulários, tabelas e Configurações continuam no visual antigo.
13. **Direção visual única** a partir das referências (macOS/Finder, menu lateral em vidro com item ativo em pílula, busca com atalho, perfil na base): definir `DESIGN.md` com a skill `impeccable` (paleta com a cor de destaque editável, tipografia, espaçamento, raios, sombras, movimento).
14. **Aplicar nos tokens** (`tokens.css`) e nos componentes base (botão, campo, cartão, tabela, diálogo, abas/seções) para valer em todas as telas de uma vez, claro e escuro.
15. **Menu lateral e topo** novos, depois as telas na ordem: Configurações, cadastros e listas, orçamento e contrato (passo a passo), detalhes.
16. **Animações:** transições entre páginas, entrada de listas e cartões, menu e painéis; sempre respeitando "reduzir movimento".
17. **Revisão:** contraste (4,5:1), foco visível, teclado, modo escuro e telas estreitas; capturas antes e depois para o usuário aprovar.

### Ordem sugerida

C-12 a C-14 (base visual) -> B-7 a B-11 (preenchimento, começando por Configurações) -> A (editor de contrato) -> C-15 a C-17 (restante das telas e revisão).
