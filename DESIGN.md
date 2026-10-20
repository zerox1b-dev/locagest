# Design do LocaGest

Direção escolhida em 17/10/2026: **Nativo Windows** (Windows 11, Fluent). O sistema parece parte do Windows: fonte do sistema, material translúcido
(Mica) no aplicativo, cantos de 4 a 8 px, controles de 32 px, linhas finas, quase nenhuma sombra. Este documento substitui qualquer visual anterior
do projeto; nada do estilo antigo é preservado por padrão.

## Cena e registro

Registro: **produto** (a interface serve ao trabalho). Cena: o dono da locadora no balcão, com o cliente na frente, em monitor de escritório com luz do dia;
ou no depósito, num tablet sob sol forte. Lê rápido, toca sem errar, volta ao cliente. Por isso: tema **segue o do Windows** (claro ou escuro), com chave manual;
contraste alto, alvos grandes, nada que distraia.

## Princípios

1. **Some o aplicativo, aparece o trabalho.** Sem cabeçalhos decorativos, sem gradientes, sem brilho, sem emoji.
2. **Rótulo à esquerda, controle à direita, cartão na largura toda.** É o padrão do app Configurações do Windows e é o que acaba com o espaço vazio à direita.
3. **Hierarquia por peso e tamanho, não por caixas.** Cartão só onde agrupa controles; listas e tabelas usam linhas finas.
4. **Um acento, editável pelo cliente.** Todo o resto é neutro. O acento aparece em: botão principal, foco, seleção, link e ícone do item ativo.
5. **Movimento curto e funcional** (entrada, troca de página, painéis). Respeita "reduzir movimento".

## Material e janela

- **Aplicativo (Electron):** `backgroundMaterial: 'mica'` com a janela transparente; fundo e menu lateral usam as variáveis `--mica-*` com transparência.
  O conteúdo principal fica numa superfície sólida (`--superficie`) com o canto superior esquerdo arredondado (8 px), como no Explorador de Arquivos.
- **Navegador (web) e Windows 10:** sem Mica; as mesmas variáveis resolvem para cores sólidas equivalentes.
- Botões da janela (minimizar, maximizar, fechar) pela sobreposição da barra de título; a barra tem 32 px.

## Tipografia

Fonte do sistema como padrão: `"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif` (títulos: `"Segoe UI Variable Display"`).
Inter (hospedada no projeto) fica como substituta fora do Windows e como opção em Configurações > Aparência. Números de tabelas com `tabular-nums`.

| Papel | Tamanho / peso | Uso |
| --- | --- | --- |
| Título da página | 28 / 600, entrelinha 1,15 | Uma vez por tela |
| Título de seção | 20 / 600 | Grupos grandes, diálogos |
| Subtítulo | 16 / 600 | Título de cartão com conteúdo |
| Corpo | 14 / 400 | Tudo |
| Corpo forte | 14 / 600 | Rótulo de linha, cabeçalho de tabela |
| Apoio | 12 / 400, cor secundária | Dica, metadado |

Largura de texto corrido até 70 caracteres. Sem caixa alta, sem espaçamento de letras.

## Cor (tokens)

Estratégia **restrita**: neutros levemente azulados + um acento. Valores de partida (Fluent), definidos uma vez em `tokens.css`:

| Token | Claro | Escuro |
| --- | --- | --- |
| `--mica` (fundo da janela, menu) | `#f3f3f3` | `#202020` |
| `--superficie` (conteúdo principal) | `#f9f9f9` | `#272727` |
| `--cartao` (grupo de controles) | `#fdfdfd` | `#2d2d2d` |
| `--cartao-hover` | `#f6f6f6` | `#323232` |
| `--linha` (contorno) | `#00000015` | `#ffffff12` |
| `--linha-forte` | `#00000029` | `#ffffff24` |
| `--texto` | `#1a1a1a` | `#ffffff` |
| `--texto-2` | `#5d5d5d` | `#c8c8c8` |
| `--texto-3` | `#767676` | `#9d9d9d` |
| `--acento` (padrão, editável) | `#0067c0` | `#60cdff` |
| `--sobre-acento` | `#ffffff` | `#000000` |
| `--ok` / `--aviso` / `--erro` | `#0f7b0f` / `#9d5d00` / `#c42b1c` | `#6ccb5f` / `#fce100` / `#ff99a4` |

Regras: a cor de destaque editável precisa passar 4,5:1 com o texto sobre ela (validação já existente); no escuro o sistema clareia o acento e usa texto escuro por cima.
Nunca `#000` ou `#fff` puros em superfícies de leitura; neutros tingidos. Estados (ok, aviso, erro) sempre com texto ou ícone junto, nunca só cor.

## Forma, elevação e densidade

- Raios: controle 4 px (`--r-ctl`), cartão e tabela 8 px (`--r-cartao`), diálogo e menu 8 px, janela 8 px. O usuário ainda escolhe o arredondamento em Aparência (escala de 0 a 1,5x sobre estes valores).
- Contorno 1 px (`--linha`) em cartões e campos; sem sombra em cartões. Sombra só em menu, diálogo e toast (`0 8px 24px` a 14 por cento, mais contorno).
- Controles de **32 px** de altura (36 px em telas de toque); linha de tabela 40 px; cartão de configuração com 56 a 64 px por linha. Ritmo de espaço: 4, 8, 12, 16, 24, 32.

## Estrutura da tela

1. **Menu lateral** (240 px, recolhível a 48 px): busca no topo, itens de 36 px com ícone Lucide de 16 px, item ativo com fundo `--selecao` e ícone no acento (sem barra lateral colorida), usuário e versão na base. Atalhos Alt+número continuam.
2. **Barra de comandos** sob o título (padrão Fluent): ações da tela à esquerda ("Novo", "Filtrar", "Exportar"), busca à direita. Substitui botões soltos e cabeçalhos.
3. **Conteúdo:** largura útil até 1100 px, centralizado; abaixo disso ocupa tudo. Nada de coluna estreita colada à esquerda.
4. **Configurações:** coluna de seções à esquerda (no próprio conteúdo) e cartões de linha na largura toda à direita: rótulo e descrição à esquerda, controle alinhado à direita. Seções com várias opções usam cartões expansíveis.
5. **Formulários longos:** duas colunas de campos (rótulo acima do campo) e painel de resumo e ações à direita; barra de salvar fixa na base só quando há alteração.
6. **Listas:** tabela com cabeçalho fixo, caixa de seleção, ordenação no cabeçalho, linha de 40 px com realce no hover e seleção; situação com ponto colorido mais texto.
7. **Diálogos** pequenos e raros: confirmação e coisas que bloqueiam. Edição acontece na própria página ou em painel lateral.

## Componentes (resumo)

- **Botão:** padrão (contorno fino, fundo `--cartao`), principal (acento sólido, no máximo um por tela), discreto (sem contorno), perigo (texto vermelho; vermelho sólido só na confirmação). Altura 32.
- **Campo:** 32 px, contorno fino, linha de 2 px no acento ao focar (inferior), erro com ícone e texto abaixo. Select, data, número com unidade à direita.
- **Chave (liga/desliga), caixa de seleção, botão de opção, controle segmentado** no estilo Windows 11; segmentado com marcador que desliza.
- **Cartão de configuração:** linha com ícone opcional, título, descrição, controle à direita, chevron quando abre.
- **InfoBar** (avisos na página): faixa com ícone, título, texto e ação; tons informativo, sucesso, atenção, erro.
- **Toast** discreto no canto inferior; **barra de progresso** fina; **carregando** com esqueleto, não com roda girando em tela vazia.

## Movimento

Entradas de 167 a 250 ms com `cubic-bezier(0.1, 0.9, 0.2, 1)` (desacelera ao chegar); saídas mais curtas. Só `opacity` e `transform`. Trocas de página com deslocamento vertical de 8 px.
Marcador do controle segmentado e do menu desliza. Sem rebote, sem elástico.

## O que evitar (sinais de "cara de IA")

Gradiente de qualquer tipo, texto com gradiente, brilho/neon, vidro decorativo, cartão com número gigante e rótulo pequeno, grade de cartões iguais com ícone, barra colorida na lateral de
itens, roxo por padrão, emoji, travessão no texto, modal para tudo, sombras grandes, cantos muito arredondados (acima de 8 px), título centralizado, tudo em caixa.

## Telas de acesso (exceção pedida pelo usuário)

Entrar e recuperar a senha seguem outro desenho, a pedido do usuário em 2026-10-20: cartão em duas partes sobre uma cena ilustrada em tela cheia
(uma de seis cenas em `public/login/`, geradas com IA, no mesmo estilo de entardecer: `padrao` é o pátio de equipamentos, e há obra, indústria, comércio, agro e serviços; a cena segue o ramo da empresa, pelo CNAE do CNPJ, ou a escolha do administrador). À esquerda o formulário, na superfície do tema (claro ou escuro), título à esquerda;
à direita a cena sem cobertura e uma legenda curta. É a única tela com imagem de fundo; o véu, a borda e a legenda vêm dos tokens `login-*`. Cantos de 8 px, sem gradiente
nem vidro. Componente: `componentes/PainelAcesso.tsx`. No celular só o formulário aparece, sobre a cena.

## Acessibilidade

Contraste mínimo 4,5:1 (texto) e 3:1 (contornos de controles e ícones); foco sempre visível (2 px no acento mais 1 px de espaço); alvos de 32 px no mouse e 40 px no toque;
teclado completo; `prefers-reduced-motion` e `prefers-color-scheme` respeitados; textos de erro dizem o que fazer.

## Como isso vira código

- `apps/web/src/styles/tokens.css` é o único lugar das cores, fonte e raios; os nomes acima mapeiam para as variáveis já usadas pelos componentes (shadcn): `--background`, `--card`, `--border`, `--primary`... Os componentes base em `components/ui` são ajustados uma vez.
- Aparência (cor de destaque, fonte, arredondamento) continua editável; o botão de restaurar volta a estes valores.
- `apps/desktop/src/main.mjs`: janela com `backgroundMaterial: 'mica'` e `titleBarOverlay` de 32 px; fallback sólido quando o material não existe.
