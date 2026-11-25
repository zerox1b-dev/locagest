# LocaGest — arquitetura e modelo de dados

Ajustar conforme as etapas do roadmap (`plano.md`).

## 1. Stack

Confirmada em 2026-10-06, incluindo a camada de UI (Tailwind + shadcn/ui + ícones Lucide).

Monorepo TypeScript com dois apps e um pacote compartilhado.

```
locagest/
  apps/
    web/        # React + Vite + TypeScript (interface)
    api/        # Node + Fastify + TypeScript (regras de negócio, PDF, agendador)
  packages/
    shared/     # tipos, schemas de validação (zod) e utilitários (CPF/CNPJ, dinheiro)
  docs/
```

| Camada | Escolha | Motivo |
| --- | --- | --- |
| Front | React + Vite + TS, React Router, TanStack Query | Padrão, rápido de desenvolver, tudo servido como web |
| UI | Tailwind + **shadcn/ui** | Tabelas, formulários, calendário e janelas de confirmação já prontos e acessíveis; acabamento de painel administrativo |
| Ícones | **Lucide** (`lucide-react`, o padrão do shadcn/ui) | **Sem emoji** na interface; todo símbolo é um ícone da biblioteca |
| Fonte | Inter (padrão), hospedada no próprio sistema (`@fontsource-variable/inter`), mais um conjunto pequeno de alternativas também hospedadas | Funciona sem internet na rede interna e vale também no PDF; números tabulares para valores e datas. O cliente escolhe entre as incluídas, sem envio de fonte própria |
| API | Fastify + zod | Leve, validação tipada ponta a ponta |
| Dados | SQLite (`better-sqlite3`) + **Drizzle ORM** + migrations | Arquivo único, sem servidor; Drizzle também fala Postgres, o que facilita migrar |
| PDF | HTML/CSS renderizado em PDF pelo **Chromium (Playwright)** | **Decidido**: o PDF precisa ficar igual à tela; vale o peso extra do Chromium (~150 MB) |
| Agendador | Temporizador próprio dentro da API (sem biblioteca de cron) | Roda os avisos ao iniciar e uma vez por dia; como a verificação é idempotente, basta conferir a data de poucos em poucos minutos |
| Auth | Sessão em cookie `httpOnly` + senha com `argon2` | Simples e seguro para rede interna; se `argon2` falhar ao compilar no Windows, usar `@node-rs/argon2` |
| Testes | Vitest | Mesmo ecossistema do Vite, roda no front, na API e no `shared` |
| Monorepo | pnpm workspaces | Gerencia `apps/*` e `packages/*` |

**Tema e identidade visual**: direção escolhida em 2026-10-06 é o painel administrativo
convencional, bem executado, com acabamento no nível do Conta Azul e do Bling. Cores, fonte,
arredondamento e espaçamentos ficam em **tokens centralizados** (variáveis CSS do shadcn/ui,
num único arquivo), então trocar a cor de destaque ou a fonte é uma mudança em um lugar só, para
o front e para os PDFs. **O cliente edita a aparência no painel**, em Configurações > Aparência: cor
de destaque, fonte (entre algumas já incluídas no sistema), arredondamento dos cantos e demais
ajustes de tema que couberem nos tokens. O valor fica em `configuracoes`, vale para todos os
usuários e também para os PDFs, e há botão para **restaurar o padrão**. A tela valida o
contraste da cor escolhida (texto branco sobre o destaque precisa ser legível) e mostra uma
pré-visualização antes de salvar. Cor de destaque inicial: azul
(`#1D4ED8`), com neutros acinzentados e verde, âmbar e vermelho só para estados (ativo, a vencer,
vencido). Fontes e bibliotecas são instaladas no projeto (nada carregado de CDN).

**Por que o SQLite exige uma API**: o navegador não acessa o arquivo do banco. A API Node é a
dona do `.db`; o front só fala com ela por HTTP. Em rede interna basta um computador da empresa
rodar a API e os demais abrirem o endereço no navegador.

**Plataforma: web + desktop (Electron).** O sistema continua web (React + API Node) e passa a
ter também uma versão **desktop instalável para Windows** (um `.exe`: o usuário instala, abre e
já roda tudo no próprio computador). O desenvolvimento acontece na branch `desktop`.

Como funciona o desktop:

- O **Electron** abre uma janela e, ao iniciar, sobe a mesma API Node dentro do aplicativo, em
  `127.0.0.1` e porta livre. Não existe segunda base de código: o front e a API são os mesmos,
  e o código específico fica isolado em `apps/desktop`.
- Em produção a **API serve o front já compilado** (`apps/web/dist`) na mesma porta; em
  desenvolvimento o front continua no Vite.
- Os dados ficam na pasta do usuário (`%APPDATA%\LocaGest`, via `DATA_DIR`), fora da pasta de
  instalação, para atualizar o programa sem perder cadastros.
- Módulos nativos (`better-sqlite3`, `argon2`) são recompilados para a versão do Electron no
  empacotamento. O Chromium dos PDFs segue a regra atual (baixa sozinho; usa Edge/Chrome enquanto
  baixa) ou pode usar o do próprio Electron.
- Instalador gerado com `electron-builder`. Sem certificado de assinatura o Windows mostra o aviso
  "editor desconhecido"; a compra do certificado é decisão do cliente.
- Limite: cada instalação tem o próprio banco. Vários computadores no mesmo banco continuam sendo
  o modo servidor na rede interna (API em um computador, os demais no navegador).

**Caminho para Postgres/Supabase**: a regra de negócio fica em serviços que usam repositórios;
trocar o driver do Drizzle e rodar as migrations no Postgres. Evitar recursos exclusivos do SQLite.

## 1.1 Escalabilidade (princípio de projeto)

Hoje deve haver 1 usuário (o administrador), mas o sistema nasce pronto para crescer: mais
usuários ao mesmo tempo, mais dados e, no futuro, outro banco ou outro servidor. Regras:

- **Multiusuário de verdade desde o início**: nada de estado do usuário na memória da API.
  Sessões ficam no banco; a API é *stateless* e pode ter mais de uma instância no futuro.
- **Concorrência**: SQLite em modo **WAL** com `busy_timeout`. Operações que mexem em estoque
  (checar disponibilidade + reservar/alocar) rodam em **uma transação só**, para duas pessoas
  não venderem a mesma unidade ao mesmo tempo.
- **Listagens sempre paginadas, com filtro, ordenação e índices** (documento, número, status,
  vencimento). Nunca carregar uma tabela inteira para filtrar no front.
- Na listagem de produtos, `disponivelDe` e `disponivelAte` são um filtro opcional de faixa
  inclusiva. A resposta usa `DisponibilidadeServico.consultar()`, a mesma fonte que orçamentos
  e contratos usam. Não cria estado em memória nem SQL específico do banco fora dos repositórios.
- **Banco trocável**: Drizzle + repositórios; sem SQL específico de SQLite fora da camada de
  dados; migrations testadas para também rodar em Postgres quando chegar a hora.
- **Arquivos atrás de uma interface** (`Armazenamento`): hoje grava em disco (`storage/`);
  depois pode ser outro disco ou serviço de objetos, sem mudar o resto do código.
- **Configuração por variáveis de ambiente** (porta, caminho dos dados, etc.); nenhum caminho
  ou endereço fixo no código.
- **Agendador idempotente**: a verificação de vencimentos pode rodar duas vezes sem duplicar
  aviso (chave única) e deve ter trava para rodar em uma instância só quando houver várias.
- **PDF em fila**: o Chromium é pesado; a geração usa uma instância reaproveitada com limite de
  gerações simultâneas, para um pico de uso não derrubar a máquina.
- **Módulos isolados** na API (produtos, clientes, orçamentos, contratos...), cada um com
  rotas, serviço e repositório; um módulo pode virar serviço separado no futuro sem reescrita.
- **Não é multiempresa**: um banco por empresa. Se algum dia virar, será uma decisão nova.

## 2. Consulta de CNPJ

- Fonte: **BrasilAPI**, `GET https://brasilapi.com.br/api/cnpj/v1/{cnpj}` (gratuita, sem chave,
  dados da Receita Federal; testada em 2026-10-06).
- Campos usados (conferir nomes na implementação): razão social, nome fantasia, situação
  cadastral, CNAE principal, logradouro, número, complemento, bairro, município, UF, CEP,
  telefone, e-mail, quadro societário.
- A chamada parte **do servidor** (não do navegador), com timeout curto (6 s), cache por CNPJ
  (24 h, em memória; é só otimização, a API segue sem estado) e limite de 30 consultas por minuto.
  Se falhar: mensagem clara e cadastro manual. A BrasilAPI recusa (403) requisições sem
  identificação, então a chamada envia um `User-Agent` próprio.
- **CNPJ alfanumérico**: desde julho de 2026 a Receita emite CNPJ com letras nas 12 primeiras
  posições. O sistema aceita os dois formatos (mesmo cálculo dos dígitos, valor do caractere ASCII
  menos 48); o exemplo oficial `12.ABC.345/01DE-35` está nos testes.
- Plano B se a BrasilAPI cair ou limitar: ReceitaWS ou publica.cnpj.ws (mesma interface interna
  `ConsultaCnpj`, trocável por configuração).
- **Precisa de internet** só nessa consulta; o resto do sistema funciona offline na rede interna.
- **Onde a consulta aparece**: no cadastro de cliente PJ (preenche ao completar um CNPJ válido)
  e em Configurações > Empresa (mesmo endpoint, preenche razão social, telefone, e-mail e o
  endereço em uma linha; nada é salvo até clicar em Salvar). Há também o botão "Consultar".
- **CPF**: não existe consulta pública; só validação dos dígitos verificadores.
- **CEP**: ao digitar os 8 dígitos no cadastro de cliente, o servidor busca o endereço
  (`GET /api/cep/:cep`) na BrasilAPI e, se ela não achar ou estiver fora do ar, no ViaCEP (a
  BrasilAPI às vezes devolve 404 por falha interna, não por CEP inexistente). A tela preenche
  rua, bairro, cidade e UF e leva o cursor ao número. Mesmo cuidado do CNPJ: timeout de 5 s,
  cache de 7 dias em memória, limite de 60 consultas por minuto, `User-Agent` próprio e formato
  conferido antes de chamar a fonte externa. Se nenhuma fonte responder, o preenchimento manual segue.
- Validar os dígitos do CNPJ **antes** de chamar a API.

## 3. Modelo de dados (SQLite)

Convenções: chaves `id` inteiras, `criado_em`/`atualizado_em` em ISO 8601, valores em centavos,
documentos sem pontuação (o CNPJ pode ter letras), exclusão lógica (`ativo`) em vez de apagar.

### Acesso
- **perfis_acesso** (migration 0018): id, nome (único), descricao, padrao (o perfil que já vem escolhido ao criar usuário; um só), criado_em, atualizado_em. **perfil_permissoes**: perfil_id, permissao (chaves em
  `packages/shared/src/permissoes.ts`, como `produtos.editar`, `modelos_contrato.excluir`, `admin.dados`), única por par. A migration cria o perfil "Usuário" (padrão: só `produtos.criar` e `orcamentos.excluir`) e,
  se já havia usuários comuns, o perfil "Acesso total" com tudo o que eles faziam antes, ligado a eles.
- **usuarios**: id, nome, login (único), senha_hash, perfil (`admin` | `usuario`), **perfil_acesso_id** (nulo para administrador; usuário sem perfil não tem permissão alguma), ativo,
  ultimo_acesso_em.
- **sessoes**: id, usuario_id, expira_em.

### Cadastros
- **categorias**: id, nome.
- **produtos**: id, codigo (prefixo curto, ex.: `NOT`, único, sugerido a partir do nome e
  imutável depois da primeira unidade), categoria_id, nome, **marca** (opcional; aparece no nome do item em orçamentos e contratos e entra na busca), descricao, foto_caminho,
  controle (`unidade` | `quantidade`), **patrimoniado** (booleano, só em `unidade`),
  quantidade_total (usado só em `quantidade`), ativo.
- **produto_precos**: id, produto_id, periodo (`hora` | `meia_diaria` | `diaria` | `semanal` | `quinzenal` | `mensal`), valor_centavos.
- **unidades**: id, produto_id, codigo (prefixo + sequencial, ex.: `NOT01`, único), patrimonio
  (obrigatório quando o produto é `patrimoniado`, opcional caso contrário; único quando
  preenchido), estado (`ativo` | `manutencao` | `baixa`), observacoes.
  As condições "reservada" e "locada" **não são gravadas**: são derivadas de orçamentos com
  reserva ativa e de contratos `gerado`/`ativo`. O `patrimonio` é o número da empresa e **vai
  para o contrato**; o `codigo` é interno (busca e controle) e **não vai para o contrato**.
  Unidade ou produto vinculado a orçamento ou contrato não é excluído fisicamente (só `baixa`),
  mas pode ser editado normalmente.
- **estoque_ajustes** (só produtos por `quantidade`): id, produto_id, tipo (`manutencao` |
  `baixa` | `ativo`, este último devolve quantidade da manutenção), quantidade, observacoes,
  criado_por, criado_em. Manutenção em aberto e baixas saem da quantidade disponível.
- **clientes**: id, tipo (`PF` | `PJ`), documento (único; CPF com 11 dígitos ou CNPJ com 14 caracteres,
  sem pontuação), nome, nome_busca (sem acento, para busca), nome_fantasia, rg (só PF), email,
  telefone (só dígitos, com DDD), endereço nas próprias colunas (cep, logradouro, numero,
  complemento, bairro, cidade, uf), observacoes, ativo. Dados da Receita conferidos no cadastro:
  situacao_cadastral, cnae, dados_cnpj_json (só os campos usados: natureza jurídica, porte,
  abertura e sócios com nome e qualificação; **não** a resposta inteira, por minimização de dados)
  e consultado_em.
- **cliente_contatos**: id, cliente_id, nome, cargo, telefone, email.

### Comercial
- **orcamentos**: id, numero (`ORC-2026-0001`), cliente_id, status (`rascunho` | `gerado` |
  `aprovado` | `recusado` | `expirado`), validade_ate, inicio_previsto, fim_previsto,
  observacoes, **arquivado_em** (arquivar só oculta da lista normal, sem mudar o status; só orçamento
  recusado, expirado ou aprovado que já virou contrato), subtotal_centavos, desconto_centavos, **entrega_centavos** (deslocamento de entrega e retirada, só o valor; total = subtotal − desconto + entrega), total_centavos, criado_por,
  **aprovado_em**, **reserva_aprovacao_ate** (aprovado_em + dias configurados, padrão 7
  corridos) e **reserva_liberada_em** (liberação manual). Gerar o orçamento **não reserva**; a
  reserva só existe após a aprovação: está ativa quando `status = 'aprovado'`,
  `reserva_liberada_em` é nulo e `hoje <= reserva_aprovacao_ate`. A aprovação confere a
  disponibilidade na mesma transação. Passado o prazo, o orçamento segue `aprovado`, mas sem
  reserva (a conversão em contrato confere a disponibilidade de novo). O período (início e fim)
  é escolhido no calendário.
- **orcamento_itens**: id, orcamento_id, produto_id, quantidade, desconto_centavos. O preço fica
  na **composição do período**, em **orcamento_item_periodos** (item_id, periodo
  `hora` | `meia_diaria` | `diaria` | `semanal` | `quinzenal` | `mensal`, quantidade_periodos, valor_unitario_centavos): por exemplo,
  1 mensal + 2 semanais + 1 diária, com a tabela de preços já editada para aquele item (copiada
  de `produto_precos`, sem alterar o cadastro). Total do item = quantidade × soma(quantidade_periodos
  × valor_unitario) − desconto. O orçamento guarda só produto e quantidade: **não há unidade
  nem patrimônio** no orçamento, mesmo nos produtos por unidade.
- **modelos_contrato**: id, nome (único, sem diferenciar maiúsculas e acentos, via `nome_busca`), corpo (texto com
  marcação mínima e `{{campos}}`, ver abaixo), ativo, **padrao** (o que vem instalado; não é excluído), versao (sobe
  quando o texto muda), criado_por. Em `{{tabela_itens}}` o patrimônio da empresa aparece junto de cada unidade
  (quando houver).
- **contratos**: id, numero (`CTR-2026-0001`), cliente_id, orcamento_id (opcional), modelo_id,
  modelo_versao, corpo_retrato (texto do modelo gravado ao gerar o PDF), status (`rascunho` |
  `gerado` | `ativo` | `encerrado` | `cancelado`), inicio_em, vencimento_em, subtotal/desconto/total
  (centavos), observacoes, criado_por, gerado_em, **ativado_em**, **ativado_via** (`manual` |
  `pdf_assinado`), **entrega_centavos** (deslocamento de entrega e retirada; o contrato vindo de orçamento recebe o valor do orçamento, editável), encerrado_em, cancelado_em. Pode existir sem orçamento (`orcamento_id` nulo). A
  reserva de estoque vale desde `gerado`. **Condições**, preenchidas antes de gerar:
  multa_atraso_tipo (`percentual` | `valor`) e multa_atraso_valor (pontos-base se percentual,
  centavos se valor), juros_mora_bp (pontos-base ao mês), caucao_centavos, caucao_condicoes, **arquivado_em** (só contrato encerrado ou cancelado), **retirada_hora** (hora cheia combinada para a retirada do material, "09:00"; variáveis `contrato.hora_retirada` e `contrato.retirada`),
  condicoes_extras e condicoes_definidas_em (quando foram revisadas no passo a passo).
  **Pontos-base**: 50% = 5000, 1,5% = 150 (sem ponto flutuante no banco).
- **contrato_itens**: id, contrato_id, produto_id, quantidade, desconto_centavos, posicao, + a
  composição do período em **contrato_item_periodos** (mesmos campos de `orcamento_item_periodos`)
  + **contrato_item_unidades** (item_id, unidade_id; só produtos por unidade).
- **contrato_renovacoes**: id, contrato_id, vencimento_anterior, vencimento_novo, valor_centavos,
  observacoes, criado_por, criado_em.
- **documentos_gerados**: id, tipo (`orcamento` | `contrato` | `contrato_assinado`),
  referencia_id, versao, caminho, nome_original (anexos), hash, gerado_em, gerado_por.
  Arquivo gerado ou anexado **nunca é sobrescrito**: cada novo vira uma nova versão do mesmo
  tipo. A versão mais recente de cada tipo é a "atual"; as anteriores ficam no histórico.
  O contrato tem, portanto, uma linha `contrato` (sem assinatura) e, se anexado, uma ou mais
  linhas `contrato_assinado`.
- **historico_cliente** (não é tabela): a pasta do cliente é uma **consulta** que une
  orcamentos, contratos e documentos_gerados do cliente, ordenados por data.

**Orçamentos: como ficou implementado (etapa 4)**
- **Situação "expirado" é derivada**: o banco guarda `gerado`; se `validade_ate < hoje`, a API
  mostra `expirado` (e os filtros tratam assim). Nada depende de rotina agendada, e a reserva
  também expira só pela data.
- **Edição**: só `rascunho`, `gerado` e `expirado` editam; salvar um `gerado` o devolve a
  `rascunho` (o PDF antigo não vale mais como versão final; as versões ficam no histórico).
  `aprovado` e `recusado` não editam. Só rascunho que nunca gerou PDF é excluído.
- **Gerar o PDF** valida itens, períodos, preços (>0), validade e disponibilidade, renderiza,
  grava o arquivo (`orcamentos/{id}/orcamento-v{n}.pdf`, nunca sobrescrito) e só então marca
  `gerado`; se o PDF falhar nada muda. Há conferência de alteração concorrente.
- **Aprovar** confere a disponibilidade de novo na mesma transação, grava
  `reserva_aprovacao_ate = hoje + dias` (configuração `reserva.dias_apos_aprovar`, padrão 7) e
  segue `aprovado` depois do prazo, só sem reserva. Recusar (inclusive um aprovado) termina a reserva.
- **Disponibilidade** vive em um único serviço (`modulos/estoque/disponibilidade.ts`), com a
  parte de contratos atrás da interface `EstoqueEmContratos` (a etapa 6 implementa).
- **Numeração** `ORC-AAAA-NNNN` pela tabela `sequencias`, dentro da transação.
- **Configurações** (`configuracoes`): `orcamento.validade_dias` (padrão 15) e
  `reserva.dias_apos_aprovar` (padrão 7); a tela de edição chega na etapa 8. A tabela `empresa`
  já existe (vazia); o PDF só mostra o cabeçalho da empresa se houver dados.
- **PDF**: HTML com a fonte Inter embutida, renderizado pelo Chromium (`playwright-core`) numa
  instância reaproveitada, com no máximo 2 gerações simultâneas. O Chromium é **instalado
  sozinho**: ao iniciar a API ele é conferido e, se faltar, baixado em segundo plano (~150 MB, só na primeira
  vez, precisa de internet). Se um PDF for pedido antes de acabar, usa o Edge ou o Chrome do computador
  (no Windows o Edge já vem instalado) ou espera o download; sem internet, a mensagem pede para conferir
  a conexão e o sistema tenta de novo a cada PDF pedido. `pnpm pdf:instalar` continua existindo para
  instalar à mão; `PDF_BROWSER_PATH` aponta para um Chrome/Edge específico.

**Modelos de contrato: como ficou implementado (etapa 5)**
- **Formato do texto**: texto simples com marcação mínima, **não HTML** (ninguém digita tag e nada vai cru para o
  PDF): `# título`, `## cláusula`, `- lista`, `**negrito**`; linha em branco separa parágrafos e a quebra simples
  é mantida. Campos entre chaves duplas (`{{cliente.nome}}`); `{{#se campo}} ... {{/se}}` mostra o trecho só se o
  campo estiver preenchido (não aninha); `{{tabela_itens}}` e `{{assinaturas}}` são blocos prontos, sozinhos numa
  linha. O catálogo de campos (chave, rótulo, grupo, exemplo) fica em `packages/shared/src/modelos-contrato.ts` e
  alimenta o menu "Inserir campo" e a validação.
- **Validação** (`analisarModelo`, no `shared`, igual no front e no servidor): campo desconhecido, chave mal
  fechada, `{{#se}}` sem fechar ou aninhado, bloco pronto fora de linha própria. Ao salvar, **só avisa** (o modelo é
  salvo e a lista mostra a contagem de avisos); a etapa 6 deve **recusar** gerar contrato com modelo que tenha aviso.
- **Renderização** (`modulos/modelos-contrato/render.ts`): valores entram **escapados** e nunca são lidos como
  marcação (marcadores internos de uso privado); campo desconhecido sai como texto, para a prévia mostrar o problema.
  `valoresDoContrato(DadosContrato)` calcula cada campo (valor e data por extenso, qualificação de cliente PF/PJ e da
  empresa, prazo em dias); a etapa 6 só monta o `DadosContrato` a partir do banco. O **código interno** nunca entra no
  texto; a tabela mostra o **patrimônio**. O layout do documento (`pdf/contrato-html.ts`) é um HTML único: serve de
  prévia na tela (iframe sem scripts) e vira PDF no Chromium, com rodapé "Página X de Y" (`OpcoesPdf.rodape`).
- **Modelo padrão** (`modelo-padrao.ts`): "Locação de equipamentos de obra (padrão)", instalado na inicialização se
  ainda não existir (`garantirModeloPadrao`, idempotente; não sobrescreve edição do cliente). Texto **provisório**,
  sujeito a revisão jurídica. Cláusulas e itens opcionais (caução, multa, juros, condições extras, observações) ficam
  dentro de `{{#se}}`, no fim da cláusula, para a numeração não ter buracos.
- **Prévia**: `POST /api/modelos-contrato/previa` (HTML) e `/previa-pdf` (PDF) usam um contrato **fictício** e a
  empresa real, se o cliente já a preencheu; marca d'água de pré-visualização em todas as páginas.
- **Regras**: nome único; duplicar cria cópia ativa ("... (cópia)"); o padrão não é excluído; modelo usado por
  contrato não é excluído (só desativado), via interface `VinculosModelo` que a etapa 6 implementa.

**Contratos: como ficou implementado (etapa 6)**
- **Passo a passo (tela)**: 1 Dados e equipamentos (cliente, período, itens, **escolha das unidades**), 2 Modelo,
  3 Condições, 4 Cliente e testemunhas, 5 Revisão e PDF. O passo 1 existe porque o contrato pode ser **direto**; vindo de um orçamento
  aprovado (`/contratos/novo?orcamentoId=`), ele já vem preenchido e editável. O rascunho é gravado ao concluir o
  passo 1; cada passo seguinte grava o seu. O assistente retoma no primeiro passo que falta (`proximoPasso`).
  O passo 4 mostra os dados do cadastro do cliente (só leitura, com atalho para editá-lo) e recebe até **duas testemunhas**
  (nome e CPF validado, ambos opcionais). Ficam na tabela `contrato_testemunhas` (`PUT /api/contratos/:id/testemunhas`,
  migration 0008) e `testemunhas_definidas_em` marca o passo como feito; no bloco `{{assinaturas}}` quem falta sai com
  linhas em branco para preencher à mão. Como as condições, alterar as testemunhas reabre um contrato já gerado.
- **Estoque** (`modulos/contratos/repositorio.ts`, `seguraEstoque`): só `gerado` e `ativo` seguram, com
  sobreposição inclusiva nas pontas. Um `ativo` **vencido e não encerrado segue segurando** (o equipamento ainda
  não voltou) até ser encerrado ou cancelado. Produto por quantidade: soma das quantidades. Produto por unidade:
  unidades **ativas** escolhidas (uma unidade que foi para manutenção deixa de contar como estoque). Uma unidade
  não entra em dois contratos que se sobrepõem. A implementação de `EstoqueEmContratos` é `ContratosEstoque`.
- **Gerar o PDF** (`gerarPdf`): confere pendências (itens, períodos e preços, unidades completas, modelo escolhido,
  condições salvas), recusa modelo com avisos (`analisarModelo`), confere a disponibilidade, renderiza
  (`renderizarCorpo` + `montarHtmlContrato`), grava `contratos/{id}/contrato-v{n}.pdf`, e **na mesma transação**
  reconfere o estoque, registra o documento, passa a `gerado`, grava o **retrato** do texto e a versão do modelo e
  encerra a reserva do orçamento de origem. Se algo falha depois do arquivo salvo, o arquivo é removido. Gerar de
  novo (a partir de `gerado`) refaz o PDF com o mesmo retrato.
- **Orçamento de origem**: precisa estar `aprovado`, ser do mesmo cliente e não ter outro contrato vigente (um
  cancelado libera). Enquanto o contrato é rascunho a reserva do orçamento continua; ao gerar, o contrato assume a
  retenção (a reserva do orçamento é marcada como liberada). A consulta de disponibilidade do contrato ignora a
  reserva do próprio orçamento de origem e o próprio contrato.
- **Editar**: só `rascunho` e `gerado`; salvar um `gerado` o devolve a rascunho (libera o estoque, descarta o
  retrato; os PDFs antigos ficam no histórico). `ativo`, `encerrado` e `cancelado` não se editam: para mudar o
  vencimento de um ativo, **renovar**.
- **Ativar e assinado**: `POST /contratos/:id/ativar` (manual) ou `PUT /contratos/:id/assinado` com o arquivo no
  corpo (PDF, JPG, PNG ou WebP, **conferido pelo conteúdo**; nome original no cabeçalho `x-nome-arquivo`; limite
  `ANEXO_MAX_MB`, padrão 15). Anexar a um `gerado` ativa (`ativado_via = pdf_assinado`); cada anexo é uma versão
  nova de `contrato_assinado`, sem sobrescrever. Download de qualquer versão: `GET /api/documentos/:id/arquivo`
  (orçamento, contrato e assinado), e `/api/contratos/:id/pdf` e `/assinado` para o mais recente.
- **Encerrar** (só `ativo`): o que voltou com problema vai para `manutencao` ou `baixa` (unidades: muda o estado da
  unidade; quantidade: lança `estoque_ajustes`, conferido contra o estoque livre), tudo na mesma transação; o resto
  volta ao estoque. **Cancelar**: de rascunho (com PDF), `gerado` ou `ativo`; libera o estoque. Rascunho que nunca
  gerou PDF se **exclui**.
- **Renovar** (só `ativo`): novo vencimento depois do atual; os mesmos equipamentos (e as mesmas unidades) precisam
  estar livres de vencimento atual até o novo; soma o valor adicional (opcional) ao total e grava em
  `contrato_renovacoes`.
- **Padrões das condições** (`configuracoes`, em pontos-base; o cliente edita na etapa 8): `contrato.multa_percentual_bp`
  = 5000, `contrato.juros_mora_bp` = 200, `contrato.caucao_percentual_bp` = 3000 (aceitam 0 = "sem"). A caução
  sugerida é o percentual sobre o total do contrato no momento em que as condições são abertas.
- **Texto**: os campos de condições viram frases prontas (`descreverMulta`, `descreverJuros`, `descreverCaucao`, com
  valor por extenso). Sem os dados da empresa, `{{empresa.qualificacao}}` sai como o marcador visível
  "[dados da LOCADORA não preenchidos]" e a tela avisa; não bloqueia.
- **Vínculos e pasta do cliente** (`modulos/integracoes.ts`): cliente, produto, unidade e modelo usados em contrato
  não são excluídos. A pasta mistura orçamentos e contratos (PDF gerado, PDF assinado anexado, ativação, encerramento
  e cancelamento), do mais recente ao mais antigo, paginada.
- **Numeração**: `CTR-AAAA-NNNN` pela mesma tabela `sequencias` dos orçamentos (`modulos/sistema/numeracao.ts`),
  reiniciando por ano.

**Configurações, empresa, aparência e auditoria: como ficou implementado (etapa 8)**
- **Quem acessa**: só o **administrador** vê e altera Configurações (aparência, padrões, empresa e auditoria). Os demais
  usuários leem os dados da empresa e a aparência (precisam para os PDFs e para a tela). Na API, `GET /api/aparencia`
  é **pública**, para a tela de login já nascer com a cor, a fonte e o arredondamento escolhidos.
- **Padrões do sistema** (`GET /api/configuracoes`, `PUT /api/configuracoes/padroes`): validade do orçamento, dias de
  reserva depois de aprovar, multa, juros e caução sugeridos no contrato (em pontos-base), marcos dos avisos de
  vencimento e prefixos de numeração. Tudo mora em `configuracoes` (chave/valor em texto); sem valor gravado valem os
  padrões de instalação (`PADROES_DE_INSTALACAO`, no `shared`). O prefixo da numeração vale para os documentos
  **novos**; cada prefixo tem a própria sequência por ano (`sequencias`), então trocar recomeça em 0001 e voltar ao
  antigo continua de onde parou, sem repetir número.
- **Aparência** (`PUT /api/configuracoes/aparencia`): cor de destaque `#RRGGBB`, fonte (Inter, Open Sans, Source Sans 3,
  Nunito Sans ou IBM Plex Sans, todas hospedadas no projeto, nada de CDN) e arredondamento (reto, pequeno, médio, grande).
  A cor é recusada se o texto branco sobre ela tiver contraste menor que **4,5:1** (WCAG AA); "restaurar o padrão" grava o
  padrão. A tela aplica três variáveis na raiz (`--cor-destaque`, `--fonte`, `--radius`); `--primary` e os tons suaves (`--accent`, `--ring`,
  sidebar) **derivam** dela por `color-mix`, então trocar a cor troca tudo. A última aparência fica em
  `localStorage` para a próxima abertura já nascer certa; a prévia na página de Aparência é ao vivo e some se sair sem salvar.
  **Imagem do login** (`fundoLogin`, na mesma aparência): `automatico` ou uma cena fixa (`padrao`, `obra`, `industria`, `comercio`, `agro`, `servicos`, arquivos em `apps/web/public/login/`). No automático vale o
  ramo da empresa: ao consultar o CNPJ, a divisão do CNAE principal (dois dígitos) é guardada em `empresa.cnae_divisao` (migration 0019) e `fundoDaDivisao` (`packages/shared/src/fundos-login.ts`) escolhe a cena:
  obra = 41 a 43 e 77; agro = 01 a 03; indústria = 05 a 33; comércio e logística = 45 a 53; serviços = 35 a 39 e 55 a 99; sem CNAE, a padrão. `GET /api/aparencia` (pública) devolve só `fundoLoginEfetivo`, nunca o CNAE.
  **Nos PDFs** (orçamento, contrato e prévia do modelo) valem a cor e a fonte: a fonte escolhida vai **embutida** em base64
  (`pdf/comum.ts`, `fonteEmbutida`).
- **Modo escuro** (por navegador, não é configuração do sistema): botão sol/lua no topo (`lib/modo.ts`); a escolha fica em
  `localStorage` (`locagest.modo`) e, sem escolha, segue o tema do sistema operacional. Aplica a classe `dark` na raiz, e o
  bloco `.dark` de `styles/tokens.css` redefine os tokens. No escuro a cor de destaque é **clareada** (55% misturada com branco,
  texto escuro sobre ela), então qualquer cor aceita no modo claro continua legível. PDFs e prévias de modelo continuam claros.
- **Empresa** (`/api/empresa`): registro único e opcional (razão social, CNPJ validado e guardado só com os caracteres,
  telefone só com dígitos, e-mail, endereço em uma linha, rodapé do orçamento) e **logotipo** (JPG, PNG ou WebP até 5 MB,
  conferido pelo conteúdo; chave nova a cada envio, a anterior é apagada). Os PDFs formatam CNPJ e telefone. Enquanto
  a razão social está vazia, a página inicial mostra um lembrete discreto ao administrador.
- **Auditoria** (`modulos/auditoria`): tabela `auditoria` e **um único gancho** (`preSerialization` guarda o corpo da
  resposta; `onResponse` grava), guiado por uma **tabela de regras** (`regras.ts`: método + rota do Fastify -> entidade,
  ação e frase). Só entram ações que mexem nos dados e deram certo (status abaixo de 400); consulta, prévia e tentativa
  que falhou não entram. Registra orçamento, contrato, usuário, modelo de contrato, empresa e configurações. A frase
  nunca leva senha nem dado pessoal de cliente (só número do documento, login e nome do modelo). Falhar ao gravar a
  auditoria **nunca** derruba a ação do usuário (o erro vai para o log). Consulta: `GET /api/auditoria` (administrador),
  paginada, com filtro por tipo. Um teste garante que toda regra aponta para uma rota que existe.

### Avisos e sistema
- **avisos_vencimento**: id, contrato_id, marco_dias, vencimento_considerado, **ignorado**,
  criado_em, lido_em, lido_por. Chave única (`contrato_id`, `marco_dias`, `vencimento_considerado`)
  garante um aviso por marco. `ignorado` marca o marco que já tinha passado quando o sistema o viu
  (só registrado, nunca mostrado). Ler um aviso vale para todos os usuários (fica registrado quem leu).
- **configuracoes**: chave, valor (marcos de aviso, validade padrão do orçamento, dias de reserva
  após aprovar, valores padrão de multa/juros/caução, prefixos, **aparência**: cor de destaque,
  fonte e arredondamento). Padrões provisórios de instalação: multa 50% do valor do contrato
  (`percentual`), juros 2% ao mês, caução 30% do valor do contrato. A caução padrão é um
  percentual; ao preencher as condições o sistema converte em `caucao_centavos`.
- **empresa**: registro único, **todos os campos opcionais** (razao_social, cnpj, endereço,
  telefone, e-mail, logotipo_caminho, logotipo_marca_dagua [logotipo como marca d'água nos contratos em PDF], rodapé). Vem vazio na instalação.
- **auditoria**: id, usuario_id, entidade, entidade_id, acao, resumo, em.

### Disponibilidade (consulta central)

Para produto por **quantidade** no período `[ini, fim]`:

```
disponivel = produto.quantidade_total
           - estoque_ajustes (manutenção em aberto + baixas)
           - soma(contrato_itens.quantidade)
             dos contratos 'gerado' ou 'ativo' cujo [inicio_em, vencimento_em] se sobrepõe a [ini, fim]
           - soma(orcamento_itens.quantidade)
             dos orçamentos aprovados com reserva ativa cujo [inicio_previsto, fim_previsto] se sobrepõe a [ini, fim]
```

Para produto por **unidade**, como o orçamento reserva só quantidade, a disponibilidade é uma
contagem: unidades com estado `ativo` que **não** estão em contrato `gerado`/`ativo` com período
sobreposto, **menos** a soma das quantidades de orçamentos aprovados com reserva ativa e período
sobreposto. As unidades específicas (e seus patrimônios) só são escolhidas ao gerar o contrato,
entre as livres, e a reserva do próprio orçamento é descontada nessa conferência.
Sobreposição: `inicio_a <= fim_b AND inicio_b <= fim_a`.

Ao consultar a disponibilidade **para editar um orçamento ou contrato existente**, o serviço
ignora o próprio registro (senão ele "bloquearia" a si mesmo). Ao converter orçamento em
contrato, a reserva do orçamento termina e o contrato assume a retenção na mesma transação.
Expiração de reserva é calculada pela data (`hoje <= reserva_aprovacao_ate`), sem depender de job.
Essa lógica fica em um único serviço, com testes cobrindo os casos de borda (mesmo dia,
contrato vencido não encerrado, renovação, reserva expirada, edição do próprio registro).

### Composição do período (automática)

Função pura em `packages/shared`, usada pelo front (para mostrar) e pela API (para validar):

1. Entrada: data inicial e data final escolhidas no calendário. A data final é o dia da
   **devolução** e **não conta** como diária: total de dias = final − inicial (1/4 a 16/4 =
   15 diárias). No contrato, `vencimento_em` é essa data final. A checagem de disponibilidade
   continua bloqueando o dia da devolução (sobreposição inclusiva), porque o equipamento
   precisa ser conferido ao voltar.
2. **Meses**: o mês vale sempre **30 dias** (não segue o calendário): total ÷ 30.
3. O que sobra vira **quinzenas** de 15 dias, depois **semanas** de 7 dias, e o resto vira **diárias**.
4. Exemplo: 45 dias a partir de 1/4 = 1 mensal (30) + 1 quinzenal (15).
5. **Mesma data inicial e final = 1 diária** (retirada e devolução no mesmo dia).
   `diasCobrados` (shared) dá o total de dias cobrados.
6. **Meia diária e hora** não entram na sugestão automática de vários dias, só no modo manual. A hora é
   só cobrança (quantidade de horas × valor da hora), sem horário e sem efeito no estoque.
7. **Meia diária em locação de 1 dia:** quando início e fim são o mesmo dia, a tela oferece "Meia diária" e a
   pessoa escolhe o período dentro das 24 horas, de hora em hora (`meia_diaria_de` / `meia_diaria_ate`, no orçamento
   e no contrato; `erroDaMeiaDiaria` valida). O modo automático passa a cobrar 1 meia diária no lugar da diária.
   O período aparece no PDF do orçamento, no detalhe e em `contrato.retirada`; não muda o estoque (que é por dia).
8. O resultado é só uma sugestão: no modo manual o usuário monta a composição à mão e, nos dois
   modos, edita os preços do item antes de gerar.

## 4. Avisos de vencimento (como funciona)

Implementado na etapa 7 (`modulos/avisos`).

1. Ao iniciar a API e **uma vez por dia**, roda `verificarVencimentos()`. O agendador (`agendador.ts`) confere a
   data a cada 10 minutos e roda quando o dia mudou; assim pega a virada da meia-noite e o computador que ficou
   dormindo, e se a verificação falhar tenta de novo na conferência seguinte.
2. Para cada contrato `ativo` (ativado pelo botão ou ao anexar o PDF assinado; contrato só `gerado` não avisa),
   calcula `dias = vencimento_em - hoje`.
3. Marcos configurados (padrão 30, 15, 7, 5, 3, 2, 1 e 0 = no dia; chave `avisos.marcos_dias`, valor ilegível volta ao
   padrão): os alcançados são os com `dias <= marco`. Entre os alcançados que ainda **não têm registro**, só o
   **mais urgente** (o menor) vira aviso visível; os outros são gravados com `ignorado = true`, para não inundar quando
   o sistema ficou desligado ou o contrato foi ativado perto do vencimento.
4. **Idempotente**: a chave única (`contrato_id`, `marco_dias`, `vencimento_considerado`) com `ON CONFLICT DO NOTHING`
   faz rodar duas vezes (ou em duas instâncias) não duplicar nada.
5. **Quando o aviso vale**: só enquanto o contrato está `ativo` e `vencimento_considerado` é o vencimento atual dele.
   Renovar muda o vencimento (os avisos antigos saem e os marcos contam de novo); encerrar ou cancelar esconde tudo.
6. O **texto é calculado na hora** ("vence em 2 dias", "vencido há 3 dias") a partir da data de hoje, não do dia em
   que o aviso nasceu. Contrato vencido e não encerrado fica sinalizado como vencido (aviso do marco 0, painel e lista).
7. O front: o **sino** (contador leve em `GET /api/avisos/contagem`, conferido a cada minuto e ao voltar o foco;
   lista em `GET /api/avisos`, não lidos primeiro e, no mesmo instante, vencimento mais próximo primeiro), ler um aviso
   ao abri-lo (`POST /api/avisos/:id/lido`) ou todos (`POST /api/avisos/lidos`), e o painel **Contratos a vencer** na
   página inicial (`GET /api/contratos?venceEmDias=30`, ativos que vencem na janela ou já venceram, mais urgente
   primeiro), com faixas de cor: vencido e no dia em vermelho, até 7 dias em âmbar, o resto neutro. A tela inicial tem três
   colunas sem repetição: **ativos**, **perto de vencer** (`venceEmDias=7`, inclui os vencidos sem encerrar) e **a vencer**
   (`venceEmDias=15&venceDepoisDeDias=7`, de 8 a 15 dias); o contrato que entra na faixa de 7 dias sai da de 15.
8. A tela para o administrador editar os marcos entra na etapa 8 (Configurações); a regra e a chave já existem.

## 5. Geração de PDF

- **Orçamento**: template fixo do sistema (cabeçalho com dados da empresa, tabela de itens,
  totais e validade; sem indicação de reserva, porque gerar o orçamento não reserva).
- **Contrato**: o `corpo` do modelo passa por substituição de `{{campos}}` com escape de HTML,
  é embrulhado no layout da empresa e convertido em PDF. `{{tabela_itens}}` expande para a tabela.
  Multa, juros e caução entram pelos campos `{{contrato.multa_atraso}}`, `{{contrato.juros_mora}}`
  e `{{contrato.caucao}}`, formatados a partir das condições preenchidas no passo a passo.
- **Empresa não preenchida**: o cabeçalho/rodapé da empresa sai omitido (ou com texto de exemplo
  marcado) e a tela mostra um lembrete; campo `{{empresa.*}}` vazio **não bloqueia** a geração.
- Campo desconhecido, ou campo obrigatório do contrato (cliente, itens, datas) ausente,
  **bloqueia a geração** com mensagem apontando o campo (nunca sai PDF com `{{campo}}` visível).
- Cada geração grava o arquivo em `storage/` e um registro em `documentos_gerados`. O PDF
  assinado anexado pelo usuário segue o mesmo caminho, como tipo `contrato_assinado`
  (aceita PDF e imagem; limite de tamanho configurável).
- `storage/` e o `.db` ficam fora do git. **Backup manual e, a pedido do cliente, automático em pasta escolhida** (ver §11)
  (tudo local, por enquanto; ele pode aderir depois); a pasta de dados fica num caminho único e fácil de localizar caso o cliente
  decida copiá-la manualmente.

## 6. Segurança e privacidade

- Senhas com `argon2`; sessão em cookie `httpOnly`, `sameSite=strict`; bloqueio após tentativas
  falhas.
- Todas as rotas exigem login; rotas de usuário e de configuração exigem `admin`.
- Validação de entrada no servidor com zod; consultas parametrizadas (ORM).
- Usuário administrador padrão criado na primeira execução, com senha provisória aleatória
  mostrada uma única vez no terminal e **troca obrigatória** no primeiro login (nada de senha
  fixa no código ou no repositório).
- LGPD: dados pessoais de clientes tratados como sensíveis operacionalmente; sem logs com
  documento completo; sem telemetria.

## 7. Testes

- Unidade: validação de CPF/CNPJ, dinheiro em centavos, substituição de campos de contrato,
  cálculo de marcos de aviso, composição automática do período (fevereiro, ano bissexto, meses
  de 31 dias, início no dia 31).
- Integração: disponibilidade (casos de borda), reserva de 7 dias ao aprovar o orçamento (e liberação ao vencer), fluxo
  orçamento → contrato → alocação, versões de PDF gerado e assinado.
- Dados de teste **fictícios** (CPF/CNPJ de geradores públicos de teste).

## 8. Licença do desktop (chave + até N computadores)

Só o instalado (Electron) exige licença; a versão web e o `pnpm dev` não. Código: servidor em `apps/licencas`
(Cloudflare Worker + D1) e cliente em `apps/desktop/src/licenca`.

- **Chave:** 12 caracteres aleatórios (`XXXX-XXXX-XXXX`, sem I/O/0/1), emitida por `pnpm --filter @locagest/licencas chave:gerar --cliente "Nome" --maquinas 5`.
  No D1 guarda-se só o hash (SHA-256) da chave, o cliente e o limite de computadores.
- **Ativação (única vez que usa a internet):** no primeiro acesso o app pede a chave e um nome para o computador e chama `POST /ativar`.
  O servidor identifica o computador por um hash do MachineGuid do Windows (o valor cru não sai da máquina).
  - Mesmo computador de novo (reinstalação): reaproveita a vaga.
  - Há vaga: registra e devolve um **token** assinado (Ed25519) preso àquele computador.
  - Sem vaga: responde 409 com a lista dos computadores; o usuário escolhe qual remover e o app repete o pedido com `substituir`.
    A troca (apagar + inserir) é uma única transação, e o INSERT só ocorre se ainda houver vaga, então ativações simultâneas não passam do limite.
- **Uso:** o token fica em `%APPDATA%LocaGestlicenca.json`. A cada abertura o app só confere a assinatura (chave pública embutida) e se o token é deste computador, sem internet.
- **E-mail do administrador e recuperação de senha:** a tela de boas-vindas da primeira abertura (sem usuário) exige login, senha e **e-mail** do administrador, antes da chave (não existe mais "sem login").
  Na primeira ativação da chave, o e-mail é enviado ao servidor e **vincula-se à chave** (as ativações seguintes não o alteram; `licencas.email`).
  "Esqueci a senha" (tela de login, só no desktop ativado): o app usa o token da licença para pedir um código de 6 dígitos ao Worker, que o envia por e-mail
  (Resend) ao e-mail vinculado; com o código certo, a API redefine a senha do administrador principal e encerra as sessões dele.
  **Qualquer usuário** recupera a própria senha: a tela pede o login e o código vai para o `usuarios.email` dele (cadastrado pelo administrador em Usuários);
  o Worker aceita um `email` de destino no `/recuperar/solicitar` e devolve o destino no `/recuperar/confirmar`, e a API só troca a senha se o código foi para o e-mail
  daquele usuário. O administrador principal sem e-mail próprio usa o da licença. Login inexistente, inativo ou sem e-mail recebe a mesma recusa.
  **O Worker precisa de novo deploy** (`apps/licencas`) para valer; sem ele, só o administrador sem e-mail próprio continua recuperando.
  Códigos valem 15 minutos, uso único, 5 tentativas cada e no máximo 5 pedidos por hora por licença; só o hash do código fica no banco (`codigos`).
- **Trocar o e-mail** (Configurações > E-mail de recuperação): o código de confirmação vai para o endereço **novo**, a troca só vale depois de digitá-lo,
  e o e-mail atual recebe um aviso. A cópia local fica em `usuarios.email` (administrador principal); a fonte da verdade é o servidor.
- **Chave e desativação (Configurações > Licença, só no desktop):** ao ativar, o app guarda a chave cifrada pelo Windows (`safeStorage`/DPAPI) em `licenca.json`;
  a tela mostra computador, data de ativação e a chave (escondida, com "Mostrar" e "Copiar"). "Desativar este computador" chama `POST /desativar` (vale o token
  assinado, é idempotente) e **só apaga a licença local se o servidor confirmar**; depois o app reinicia e volta a pedir a chave. A ponte é `window.locagestDesktop`
  (preload do Electron), aceita só da janela do próprio sistema; no navegador (web) a aba não aparece.
- **Limites assumidos:** licença perpétua; remover um computador da lista não o desativa (ele nunca mais consulta o servidor); revogar a chave só impede novas ativações.
  É dissuasão contra o compartilhamento casual, não proteção contra quem altera o app.
- **Segurança:** a chave privada de assinatura é segredo do Worker (`CHAVE_PRIVADA`) e fica fora do git; há limite de tentativas por IP contra adivinhação de chaves.
- **Privacidade (LGPD):** o servidor recebe o hash do computador, o nome dado a ele, o IP da requisição e o **e-mail do administrador** (dado pessoal, necessário à recuperação de senha); nenhum dado de cliente ou de locação.
  Segredos do Worker: `CHAVE_PRIVADA` e `RESEND_API_KEY`; o remetente (`EMAIL_REMETENTE`) precisa de domínio verificado no Resend.

## Versão do sistema

- A versão aparece na tela de login e no rodapé de todas as telas ("LocaGest versão X", "Desenvolvido por
  Nidus Soluções Digitais"), vinda de `GET /api/versao` (pública).
- No instalador desktop a versão segue o padrão semântico (`scripts/versao.mjs`): a base `M.m.p` é a `version` do `apps/desktop/package.json` (hoje 1.1.1). Depois de lançar a estável 1.1.0, a base sobe para 1.1.1, senão a beta 1.1.0-beta.N fica abaixo da 1.1.0 e o app oferece a estável como atualização.
  A **beta** é `M.m.p-beta.N` (1.0.0-beta.1, 1.0.0-beta.2, ...), com N = a próxima depois das betas dessa base já publicadas (conta as tags `v<base>-beta.N` do repositório de downloads);
  a **final** é a própria base (1.0.0). Correções depois do lançamento: edite o `package.json` para 1.0.1, 1.0.2... A numeração antiga (`0.1.N`) é anterior a qualquer 1.x.
- **Mudança de banco muda a linha de versão.** Quando uma versão precisar de migration nova, ela sobe a base (por exemplo 1.1.0) e as betas dela são `1.1.0-beta.N`; essa linha não oferece
  retorno automático para a anterior depois que o banco mudou. Enquanto não houver migration nova, betas e finais da mesma linha são intercambiáveis.
- Fora do desktop (`pnpm dev`) a versão mostrada é a do `package.json` da raiz com o sufixo `-dev`;
  a variável `APP_VERSION` sobrescreve.

## 9. Atualização automática do desktop

- **Publicação automática (`.github/workflows/publicar.yml`):** o GitHub Actions testa e publica Windows (`windows-latest`) e Linux (`ubuntu-latest`), cada um no seu repositório de releases. **Beta**: só pelo botão
  "Run workflow" na branch `desenvolvimento`. **Estável**: sozinho quando uma mudança em `apps/desktop/package.json` entra na `master` (se a versão já tem Release, não faz nada); também pode ser disparado à mão na `master`.
  Segredos do repositório: `TOKEN_RELEASES` (escrita nos dois repositórios de releases), `CHAVE_BETA`, `CHAVE_ESTAVEL_WINDOWS` e `CHAVE_ESTAVEL_LINUX` (o conteúdo dos `.chave-privada-atualizacao*.txt`). A chave vai para um arquivo temporário só durante o job.
- **Versão e chave do Linux:** a base da versão do Linux vem de `versaoBase.linux` no `apps/desktop/package.json` (hoje sem valor próprio: Windows e Linux seguem a mesma `version`, 1.1.1; se uma plataforma precisar de outra linha, volta a usar `versaoBase`). O Linux estável tem chave de
  assinatura própria (`.chave-privada-atualizacao-linux.txt`, gerada com `gerar-chave-atualizacao.mjs --linux`, fora do git); a beta é a mesma chave nos dois sistemas.
- **Boas-vindas (Windows e Linux):** o instalador do Windows não pergunta mais pelo administrador. Na primeira abertura, sem banco e sem `admin-inicial.txt`,
  a janela de ativação (`src/licenca/ativacao.html`) começa nas **boas-vindas**, segue para "Crie o usuário administrador" (login, senha e e-mail, regras em `src/conta-inicial.mjs`)
  e só então pede a chave de acesso. A conta vai para o `admin-inicial.txt` (modo 600) e a API o consome como antes (cria o administrador e apaga o arquivo); o e-mail segue
  na ativação. Se a janela for fechada no meio, ao reabrir volta ao passo que falta. Um `admin-inicial.txt` deixado por instalador antigo continua valendo (vai direto à chave).
  Com banco existente (atualização ou reinstalação) a tela de boas-vindas não aparece.
  A janela (940×640) tem duas colunas: à esquerda o painel azul da marca (wordmark que se desenha e três destaques do sistema), à direita a trilha de progresso
  (Boas-vindas, Administrador, Chave de acesso; só os passos que valem naquela abertura) e o passo atual, com transição e um selo animado em "Tudo pronto".
  Rodando do código-fonte (sem o argumento `--exigir-licenca`) as boas-vindas só criam o administrador: não há passo da chave.
  **Terminando de configurar:** depois da chave (ou de criar o administrador, no modo sem licença) a janela mostra "Terminando de configurar", com barra de progresso e a etapa atual
  (banco, sistema, entrando) enquanto o main cria o banco e sobe a API; fica no mínimo 3 s (`PREPARANDO_MIN_MS`) e só fecha com o sistema visível.
  **Login automático:** o main guarda o login e a senha do administrador recém-criado só na memória (`credenciaisIniciais`), entra na API (`src/login-automatico.mjs`) e coloca o cookie
  `locagest_sessao` na janela do sistema antes de carregar; depois apaga as credenciais. Falhou? O sistema abre na tela de login.
- **Configuração inicial (assistente):** `configuracoes` guarda `configuracao_inicial.estado` (`pendente` | `dispensada` | `concluida`). O servidor grava `pendente` quando cria o primeiro administrador
  (`marcarConfiguracaoInicialPendente`, em `main.ts`); banco sem esse valor (instalações anteriores) vale `concluida`. `GET /api/configuracoes` devolve o estado e
  `PUT /api/configuracoes/configuracao-inicial` aceita `dispensada` ou `concluida`. No front, o administrador cai em `paginas/configuracao-inicial/AssistenteInicial` quando está `pendente`
  (rota `/configuracao-inicial` reabre quando quiser): Empresa (CNPJ com consulta, dados, logotipo), Aparência (cor, cantos, tema), Padrões (validade, reserva, multa, juros, caução) e Pronto,
  com prévia ao vivo (papel do orçamento, o sistema e as condições). Cada passo salva ao continuar; pular pede confirmação e deixa o estado `dispensada` (lembrete no Início); só sem pulos vira `concluida`.
- **Abertura animada e marca:** a cada abertura do desktop, uma janela sem moldura (`src/abertura/abertura.html`, fundo azul) desenha a marca (anel do "o", letras e galpão) por cerca de 4 s
  enquanto o sistema carrega. A janela seguinte (boas-vindas/ativação ou o sistema) só aparece depois de 5 s (a marca pronta fica uns 1 s na tela) e então a abertura fecha (`mostrarAposAbertura` no `main.mjs`);
  com `prefers-reduced-motion` a marca já aparece pronta. A marca é o texto "LocaGest" (Inter 650) com um galpão (o do ícone) dentro do "o"; está no SVG da abertura e no componente
  `apps/web/src/componentes/Marca.tsx` (sidebar), com as mesmas medidas. O ícone do app (`build/icone.png`) e o `favicon.svg` são o anel aberto com o galpão sobre azul `#1d4ed8`.
  `LOCAGEST_PASTA_APP` troca a pasta do app (`%APPDATA%\LocaGest`) em testes manuais, para não tocar nos dados reais.
  Se o banco já existe, a tela não aparece.
- **Onde ficam as versões:** dois repositórios públicos na organização `zerox1b-dev`, só com Releases: `locagest-releases-windows` (instalador `.exe`, `.blockmap`,
  `latest.yml` e `assinatura.json`) e `locagest-releases-linux` (`.AppImage`, `latest-linux.yml` / `beta-linux.yml` e `assinatura.json`), sem código. Windows e Linux são dois aplicativos:
  cada um só enxerga o repositório do seu sistema (`repositorioDaPlataforma`). Cada Release é a tag `v<versão>` (a mesma versão do instalador).
- **Cliente:** `electron-updater` (provedor `github`), controlado por `apps/desktop/src/atualizacao/atualizador.mjs`. Só roda no app
  instalado (`app.isPackaged`). Procura 10 s depois de abrir e a cada 15 min; ao achar versão nova avisa na faixa do sistema e com um aviso do Windows (uma vez por versão); nunca baixa sozinho (`autoDownload` desligado): a pessoa
  clica em **Baixar atualização** (faixa no topo do sistema ou Configurações > Atualização) e depois em **Reiniciar e atualizar**
  (instalação silenciosa, o app reabre sozinho). Se ela não reiniciar, a versão baixada é instalada ao fechar o app.
- **Assinatura (chave nossa):** cada versão leva um `assinatura.json` `{ versao, sha512, assinatura }` (Ed25519 sobre
  `locagest-atualizacao\n<versão>\n<sha512 do instalador>`). Antes de permitir a instalação o app calcula o SHA-512 do instalador baixado,
  busca o `assinatura.json` da versão e confere com a chave pública embutida (`src/atualizacao/chave-publica.mjs`); se não bater, descarta
  o arquivo e não instala. Assim, quem só tem acesso ao repositório de downloads não consegue entregar um programa adulterado.
  A chave privada (`apps/desktop/.chave-privada-atualizacao.txt`, fora do git) é gerada por `scripts/gerar-chave-atualizacao.mjs`.
  **Se for perdida**, é preciso gerar outra e entregar um instalador novo manualmente (os apps só aceitam a chave embutida neles).
- **Canais (estável e beta):** a branch define o canal. `master` publica a versão **estável** (versão `1.0.0`, tag `v1.0.0`, Release "mais recente", assinada com `.chave-privada-atualizacao.txt`).
  `desenvolvimento` publica a versão **beta** (versão `1.0.0-beta.N`, tag `v1.0.0-beta.N`, título "Beta 1.0.0-beta.N", Release marcada como pré-lançamento, `beta.yml` no lugar de
  `latest.yml`, assinada com `.chave-privada-atualizacao-beta.txt`). Cada canal tem o seu par de chaves (`gerar-chave-atualizacao.mjs [--beta]`): o app beta embute a chave
  pública beta e só aceita atualizações beta; o app estável ignora pré-lançamentos (GitHub `releases/latest`) e só aceita a chave estável. O canal do app vem do sufixo da
  versão. Fluxo: publicar primeiro o beta a partir de `desenvolvimento`, testar e só então levar para `master` (merge) e publicar a estável.
- **Publicar:** `pnpm --filter @locagest/desktop publicar` (ensaio: gera o instalador e a assinatura, sem enviar) e
  `... publicar -- --enviar` (cria a Release com o `gh`). Exige árvore commitada (a versão vem da contagem de commits). As notas da
  Release vêm de `build/novidades.txt`.
- **Dados do usuário:** o instalador do electron-builder passa `--updated` ao desinstalar a versão antiga, e o `deleteAppDataOnUninstall`
  só vale sem essa marca; atualizar não apaga `%APPDATA%\LocaGest`. A tela customizada do instalador (resumo/atualização) não
  aparece na instalação silenciosa e o administrador não é recriado (o banco já existe).
- **Ponte:** `window.locagestDesktop.atualizacao` (`estado`, `verificar`, `baixar`, `instalar`, `aoMudar`), aceita só da janela do sistema.
- **Testes locais:** `LOCAGEST_ATUALIZACOES_URL` aponta o app para uma pasta/endereço próprio (com `latest.yml`, o instalador e
  `assinatura.json`) e `LOCAGEST_CHAVE_ATUALIZACAO` troca a chave pública conferida.
- **Instalações antigas** (sem o atualizador) precisam de uma instalação manual da primeira versão que o traz.

## 10. Tela inicial (blocos personalizáveis)

- **Blocos** (chave em `@locagest/shared`, `inicio.ts`): `contratos` (ativos, 8 a 15 dias e até 7 dias, com as mesmas consultas de antes),
  `resumo` (valor contratado no mês, orçamentos aprovados, em aberto e reservas a expirar, com variação sobre o mês anterior),
  `grafico` (contratos ativos no fim de cada um dos últimos 12 meses), `estoque` (disponível, locado, reservado e em manutenção hoje),
  `orcamentos` (5 mais recentes, com o prazo da reserva dos aprovados) e `manutencao` (unidades e produtos por quantidade fora de circulação).
- **API** (`apps/api/src/modulos/inicio`): `GET /api/inicio/resumo` devolve os números de todos os blocos de uma vez (os de contratos usam `/api/contratos`).
  "Contratos ativos" conta contratos ativados e ainda não encerrados nem cancelados em cada fim de mês. No estoque, "locado" é o que está em contratos
  hoje e "reservado" é a quantidade em orçamentos aprovados com reserva ativa (de qualquer período), limitada ao que ainda está livre hoje.
- **Arranjo por pessoa:** `GET/PUT/DELETE /api/inicio/layout` (grade de 12 colunas, cada bloco com `x, y, w, h`; tamanho mínimo por bloco, sem sobreposição,
  validado no servidor). O administrador define o padrão dos demais em `PUT/DELETE /api/inicio/layout-padrao`. Guardado em `configuracoes`
  (`inicio.layout.usuario.<id>` e `inicio.layout.padrao`), sem migration; valor estragado volta ao padrão em vez de quebrar a tela.
  Ordem de precedência: arranjo da pessoa, padrão do administrador, padrão de instalação.
- **Front:** `react-grid-layout` (arrastar e redimensionar, só no modo Personalizar; o arranjo é salvo ~0,6 s depois da última mexida) e os gráficos do shadcn/ui
  (`components/ui/chart.tsx`, sobre o Recharts, com as cores do tema). Abaixo de 640 px os blocos empilham em uma coluna e a personalização some.
  Cada bloco responde à própria largura (container queries), então continua legível ao ser redimensionado.

## 11. Dados, backup e ajustes deste computador

- **Backup** (`apps/api/src/modulos/backup`, só administrador): `GET /api/backup` devolve um zip em fluxo com `backup.json` (versão, data e número de migrations),
  o banco copiado pela API de backup do SQLite (consistente com o sistema em uso) e a pasta `storage` (PDFs, fotos, logotipo). Os arquivos já compactados entram sem recompressão.
- **Backup automático** (mesmo módulo): o administrador escolhe uma pasta (no desktop, numa janela do Windows; no navegador, digita o caminho), a frequência (`diaria`, `semanal` com dias, `mensal` com
  dia do mês; dia 31 vale o último dia em mês curto), o horário (do computador) e quantas cópias guardar. A agenda vive em `configuracoes` (chaves `backup.*`; pasta vazia = desligado) e as regras de
  "quando roda" são funções puras em `packages/shared/src/backup.ts` (`proximaOcorrencia`, `ocorrenciaAnterior`, `backupDevido`). `iniciarAgendadorDeBackup` confere a cada minuto: roda quando o último horário
  agendado que já passou é depois do último backup feito e depois de a agenda ser salva (computador desligado na hora recupera na próxima abertura; ligar o backup depois do horário de hoje não dispara o de ontem).
  Grava `locagest-backup-auto-AAAA-MM-DD-HHMM.zip` (o mesmo zip do backup manual) primeiro como `.parcial` e renomeia; só apaga as cópias `locagest-backup-auto-*` que passam do limite. A pasta precisa
  ser gravável e ficar fora da pasta dos dados. Falhou? Registra o erro (Configurações e aviso no Início) e só tenta de novo em 30 minutos. Rotas (admin): `GET/PUT /api/backup/agendamento` e
  `POST /api/backup/agendamento/executar` ("fazer agora"). O assistente de configuração inicial tem o passo "Backup" (só no desktop) antes de Empresa.
- **Restauração:** `POST /api/backup/restaurar` (corpo = o zip) descompacta em fluxo só o que um backup tem (ignora qualquer caminho fora da pasta), confere o cabeçalho,
  roda `integrity_check` e recusa banco que não é do LocaGest ou de uma versão mais nova (mais migrations que esta). Se estiver tudo certo, deixa pronto em `restauracao-pendente/`;
  `DELETE /api/backup/restauracao` cancela. O banco em uso nunca é trocado por baixo: na próxima inicialização, antes de abrir o banco, `aplicarRestauracaoPendente`
  guarda o que existe em `anteriores/antes-da-restauracao-<data>` (nada é apagado) e coloca o banco e os arquivos do backup no lugar (volta atrás se algo falhar). No desktop, o botão reinicia o app.
- **Ajustes só deste computador** (`apps/desktop/src/config-local.mjs`, arquivo `%APPDATA%\LocaGest\desktop.json`, fora do banco, que pode ser compartilhado ou trocado):
  `participarDoBeta` e `pastaDados`.
- **Participar do beta** (Configurações > Atualização): liga `allowPrerelease` no atualizador. Quem instalou uma versão beta já participa por padrão. A chave de assinatura é escolhida pela
  versão baixada (`-beta` usa a chave beta). Quem instalou uma beta e sai do beta recebe a **última versão final** (`allowDowngrade`), mesmo que o número dela seja menor que o da beta; a tela avisa que é um retorno e recomenda backup antes, porque uma beta pode ter mudado o banco. Na versão final nunca se volta para versão anterior.
- **Pasta dos dados** (Configurações > Dados e backup, só no desktop): escolhida numa janela do Windows. "Copiar" leva banco, log e arquivos para a pasta nova no próximo início (a antiga fica como cópia);
  "usar" passa a abrir um banco que já está na pasta. Se a cópia falhar, o app volta à pasta anterior. Caminho de rede (`\servidor\pasta`) abre o SQLite sem WAL (`SQLITE_JOURNAL_MODE=delete`).
- **Trava de uso:** o app cria `locagest.trava` na pasta dos dados (computador, processo e batida a cada 15 s). Outro computador não abre a mesma pasta enquanto a batida tiver menos de 60 s
  (mostra quem está usando). A trava é liberada ao fechar. Mesmo assim, vários computadores no mesmo banco por rede não são recomendados: o ideal é um computador com o sistema e os outros acessando pelo navegador.

## 12. Texto dos modelos de contrato (Markdown e HTML restrito)

- **Dois formatos, no próprio texto.** O texto de um modelo (`modelos_contrato.corpo`) e o retrato guardado em cada contrato (`contratos.corpo_retrato`) são Markdown (como sempre) ou **HTML restrito**,
  que começa com a marca `<!--locagest:html-->`. Sem a marca é Markdown. Não há coluna nem migration: modelos e contratos antigos continuam valendo sem conversão, e um contrato guarda o texto no formato em que foi gerado.
- **Editor com dois modos** (Configurações > Modelos de contrato): **Normal** (Tiptap, estilo Word: estilo do parágrafo, fonte, tamanho, cor, negrito, itálico, sublinhado, alinhamento, listas, campos destacados)
  e **Markdown** (caixa de texto, como antes). Um modelo abre no modo em que foi escrito; trocar de modo converte o texto (Markdown para Normal não perde nada; Normal para Markdown descarta fonte, cor, tamanho, alinhamento,
  itálico, sublinhado e listas numeradas e avisa antes). Salvar grava no formato do modo atual. A **pré-visualização** não é mais ao vivo: o botão "Pré-visualizar" abre o documento (dados fictícios, igual ao PDF) e o "PDF de teste" baixa o PDF.
- **Lista fechada** (`apps/api/src/modulos/modelos-contrato/html-restrito.ts`, `sanitize-html`): tags `p, h1-h3, strong, em, u, br, ul, ol, li, span`; estilos só `text-align` (esquerda, centro, direita, justificado),
  `color` (#rrggbb), `font-size` (9 a 24 pt, lista fixa) e `font-family` (três famílias genéricas, sem aspas). Scripts, eventos, links, imagens, iframes e qualquer outro estilo são descartados ao salvar **e** de novo ao gerar o PDF.
- **Campos** continuam sendo o texto `{{campo}}`; no HTML as marcas `{{#se campo}}`, `{{/se}}`, `{{tabela_itens}}` e `{{assinaturas}}` ficam em parágrafos próprios (ou no meio do texto, no caso do `#se`). Os valores entram escapados e só no fim
  da renderização, então um nome de cliente com `<b>` ou `{{outro.campo}}` aparece como texto. A análise de problemas (`analisarModelo`) lê o texto puro do HTML, uma linha por parágrafo.
- Código: conversões e marca em `packages/shared/src/formato-corpo.ts`; renderização em `render.ts` (`renderizarCorpo` escolhe o formato); editor em `apps/web/src/componentes/modelos-contrato/EditorDocumento.tsx`.

## 12. Perfis de acesso e permissões

- **Quem pode o quê:** o administrador (`usuarios.perfil = 'admin'`) tem todas as permissões, sempre. O usuário comum tem as do seu perfil de acesso. `GET /api/auth/me` e o login devolvem `perfilAcesso` e
  `permissoes` (para o administrador, todas); a sessão da tela reconfere ao voltar à janela.
- **No servidor:** a requisição carrega `req.permissoes` (lidas do banco a cada requisição, sem estado em memória: mudar um perfil vale na hora). `exigir('produtos.excluir')` / `exigirUma(...)` /
  `soAdministrador` (em `modulos/auth/permissoes.ts`) vão como `preHandler` das rotas. Mapa: produtos (criar, editar, excluir; fotos, unidades, ajustes e categorias seguem `editar`, e criar unidades
  também vale para quem tem `criar`), modelos de contrato (`editar` para criar, alterar e duplicar; `excluir`), `DELETE` de orçamento e de contrato (`orcamentos.excluir`, `contratos.excluir`). As áreas
  administrativas usam `admin.usuarios`, `admin.configuracoes` (inclui empresa), `admin.dados` (backup) e `admin.auditoria`. **Perfis de acesso** (`/api/perfis`): listar vale para quem tem `admin.usuarios`;
  criar, editar, excluir e escolher o padrão são só do administrador. Quem só tem `admin.usuarios` cria e edita usuários **comuns**, nunca administradores.
- **Regras dos perfis:** nome único (sem diferenciar maiúsculas); não se exclui o perfil padrão nem um perfil em uso; trocar o padrão deixa um só. Usuário comum sem escolher perfil recebe o padrão.
- **Exclusão só pelo arquivo morto:** `DELETE /api/orcamentos/:id` e `/api/contratos/:id` só aceitam item já arquivado e apagam junto os PDFs guardados (registros e arquivos). Rascunho também pode ser arquivado.
  Orçamento com contrato (mesmo cancelado) não é excluído até o contrato sair.
- **Na tela:** `usePode(permissao)` esconde botões; `Protegida` e `SemPermissao` cobrem telas inteiras; o menu e as seções de Configurações seguem as permissões; Usuários > Perfis de acesso edita
  os perfis (caixas de seleção por grupo); duplicar usuário abre "novo usuário" já com o mesmo tipo e perfil.

