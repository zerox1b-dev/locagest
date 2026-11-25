# LocaGest — plano do produto

## 1. Contexto

Cliente com negócio de **locação de equipamentos** (a maioria, equipamentos de obra) que precisa
de controle interno: o que tem para alugar, o que já está alugado, para quem, por quanto tempo e
quando cada contrato vence. Hoje isso não tem sistema. O programa roda **internamente** na
empresa, então não há preocupação com domínio, hospedagem pública ou acesso externo. Tudo é
**local** (SQLite); sem nuvem. Backup manual e, depois, automático numa pasta escolhida (agenda diária, semanal ou mensal), a pedido do cliente.

## 2. Fluxo principal

1. **Produtos**: o cliente cadastra tudo o que tem para locação.
2. **Cliente**: quando alguém quer alugar, busca pelo CPF/CNPJ. Se não existe, cadastra na hora
   (CNPJ preenche sozinho via API pública). Cada cliente tem sua **pasta** com todo o histórico.
3. **Orçamento**: escolhe o período num **calendário** e os produtos, vê quantos estão
   **disponíveis**, define quantidade e valores (com cálculo de período automático, se quiser) e
   **gera o PDF**. Gerar o orçamento **não reserva** nada: a reserva só acontece quando o
   orçamento é **aprovado**. O orçamento é só *gerado* (baixado/impresso); o sistema não envia nada.
4. **Contrato**: se o cliente seguir, o orçamento vira contrato num passo a passo: escolhe o
   **modelo**, define **multa, atraso e caução**, revisa e **gera o PDF**. O contrato também pode
   ser criado **direto, sem orçamento**. Ao gerar o PDF, o estoque já fica **reservado**.
5. **Assinatura e ativação**: a assinatura é feita **fora** do sistema. Depois, o contrato é
   **ativado**: anexar o **PDF assinado** ativa sozinho; como o anexo é opcional, também há o
   botão **Ativar contrato**.
6. **Acompanhamento**: o contrato fica ativo e o sistema **avisa** quando se aproxima do
   vencimento.

Fora de escopo (por enquanto): emissão de nota fiscal, assinatura eletrônica dentro do sistema,
cobrança/pagamento, acesso externo de clientes, e-mail/WhatsApp, nuvem e **backup** (o cliente optou por não ter backup por enquanto; pode ser
revisto).

## 3. Módulos

### 3.1 Acesso e usuários
- Login com usuário e senha.
- **Administrador** (pode tudo) e **usuário comum**, que faz só o que o seu **perfil de acesso** marca. O administrador cria os perfis em Usuários > Perfis de acesso,
  com caixas de seleção (cadastrar, alterar e excluir produtos; alterar e excluir modelos de contrato; excluir orçamentos e contratos arquivados; e as áreas
  administrativas: usuários, configurações, dados e backup, auditoria). Cada usuário tem um perfil. Perfis só o administrador cria e edita. Duplicar usuário
  cria outro com o mesmo acesso. Ver e consultar é sempre livre.
- Contrato e orçamento **não se excluem direto**: arquivam-se, e só em "Arquivados" há o excluir.
- A instalação já vem com **um administrador padrão** (senha provisória, troca obrigatória no
  primeiro acesso). Sempre existe ao menos um administrador ativo.

### 3.2 Produtos
- Categoria, nome, descrição, foto opcional, observações.
- **Código interno**: curto e legível, só para uso do sistema e para facilitar a busca. O
  sistema sugere um **prefixo** a partir do nome do produto (ex.: "Notebook" → `NOT`), editável
  até a primeira unidade ser criada e único por produto. Cada unidade recebe prefixo + número
  sequencial: `NOT01`, `NOT02`, `NOT03`... O código interno **não aparece no contrato**.
- Dois modos de controle, definidos no cadastro do produto:
  - **Por unidade**: cada item físico é uma *unidade* com código interno próprio (`NOT01`),
    gerado pelo sistema assim que o equipamento entra. Estado: **ativo**, **manutenção** ou
    **baixa**.
  - **Por quantidade**: o produto tem uma quantidade total em estoque, com lançamentos de
    manutenção e baixa por quantidade; disponível = total menos manutenção, baixa, reservado e
    locado. O código interno é só o prefixo do produto.
- **Patrimônio** (só produtos por unidade): no cadastro, a empresa marca se o produto é
  **patrimoniado** ou não. Se for, o **patrimônio de cada unidade é obrigatório**; se não for,
  é opcional. É o número da própria empresa, **vai para o contrato** (na lista de equipamentos) e
  não substitui o código interno.
- **Manutenção e baixa**: ao receber o equipamento de volta, o usuário pode mandá-lo para
  **manutenção** (aparece assim no inventário até voltar a **ativo**) ou dar **baixa** (não
  existe mais). Baixa **não apaga** nada: o item continua no inventário como "baixa" e no
  histórico.
- **Excluir**: existe a opção de excluir equipamento, mas **não** quando ele está vinculado a
  orçamento ou contrato; nesse caso só dá para dar baixa, para não quebrar documentos antigos.
  Equipamento vinculado pode ser **editado normalmente**; o que não pode é ser excluído.
- **Preços por período** (hora, meia diária, diária, semanal, quinzenal, mensal) opcionais, definidos no cadastro: são a
  **tabela base** do equipamento. Ao montar orçamento ou contrato, a tabela é copiada para o
  item e pode ser **editada ali**, só para aquele documento (não altera o cadastro).
- Produto inativo não aparece em orçamento novo, mas mantém histórico.

### 3.3 Clientes e a pasta do cliente
- Tipo **PF** (CPF) ou **PJ** (CNPJ); documento único no sistema.
- **PJ**: informa o CNPJ e o sistema busca razão social, nome fantasia, situação cadastral,
  CNAE, endereço, telefone, e-mail e quadro societário (quando a API devolver). Tudo fica
  editável e o usuário confirma antes de salvar. Se a API falhar ou estiver sem internet,
  o cadastro manual segue funcionando.
- **PF**: nome, CPF (validação dos dígitos, **sem consulta externa**: não existe API pública
  gratuita), RG opcional, endereço, telefone, e-mail.
- Contatos adicionais e observações.
- **Pasta do cliente** (tela do cliente): linha do tempo com todo o histórico, por exemplo
  "Orçamento ORC-2026-0007 gerado em 12/10/2026", "Contrato CTR-2026-0003 gerado em 20/10/2026",
  "PDF assinado anexado em 22/10/2026", com acesso direto aos PDFs de cada item. É daqui que o
  usuário inicia um novo orçamento para aquele cliente.
- Cliente com orçamento ou contrato vinculado não é excluído, só desativado.

### 3.4 Orçamentos
- Cliente, validade do orçamento, período de locação (início e fim previstos) escolhido num
  **calendário** ("de tal dia até tal dia"), observações.
- Itens: produto e **quantidade** (o orçamento não escolhe unidade nem patrimônio; isso fica
  para o contrato), **composição
  do período** com seus valores e desconto opcional. O período pode **misturar** mensal (30 dias),
  quinzenal (15), semanal, diária, meia diária e hora (ex.: 45 dias = 1 mês + 1 quinzena). Dois modos:
  - **Período automático** (botão): o sistema divide o intervalo do calendário em meses de
    30 dias, quinzenas de 15, semanas de 7 e dias avulsos, e calcula o valor com a tabela de
    preços do item. Retirar e devolver no mesmo dia vale 1 diária.
  - **Manual**: o usuário escolhe quantos meses, quinzenas, semanas, dias, **meias diárias** e **horas** cobrar,
    partindo dos valores da tabela base (meia diária e hora só existem no modo manual; a hora é só
    cobrança: quantidade de horas × valor da hora, sem horário nem efeito no estoque).
  Nos dois modos a tabela de preços do item é **editável** antes de gerar.
- **Disponibilidade na hora**: ao adicionar um produto o sistema mostra quantos estão livres
  no período escolhido e não deixa passar da disponibilidade.
- **Filtro de disponibilidade na lista de produtos**: uma faixa com data inicial e final mostra
  a quantidade disponível em cada produto para aquele calendário. A faixa é inclusiva nas pontas.
  Produtos por unidade contam somente unidades ativas que não estejam reservadas no período;
  produtos por quantidade descontam reservas vigentes de orçamentos aprovados e contratos
  `gerado`/`ativo` sobrepostos. Reserva aprovada vencida ou liberada não bloqueia.
- **Gerar o orçamento não reserva estoque.** Orçamento `gerado` só mostra a disponibilidade do
  momento e não segura nada.
- **Aprovar o orçamento reserva** as quantidades, por tempo limitado: **7 dias corridos** a
  partir da aprovação (valor padrão, **editável** em Configurações). Nesse tempo, as
  quantidades ficam indisponíveis para outros orçamentos e contratos no período. Se o contrato
  não for gerado no prazo, a reserva é liberada e o equipamento volta a ficar disponível. A
  reserva também termina se o orçamento for cancelado ou virar contrato (o contrato assume a
  retenção), e o usuário pode liberá-la manualmente.
- O orçamento continua `aprovado` depois que a reserva acaba; ao converter em contrato, o
  sistema confere a disponibilidade de novo. Ao aprovar, o sistema confere a disponibilidade e
  avisa se a quantidade já foi reservada por outro documento.
- **Deslocamento de entrega e retirada** opcional, editável por orçamento (só o valor; vira o contrato junto): entra como linha própria
  "Deslocamento de entrega e retirada" e o total é subtotal − desconto + entrega. Tabela automática (taxa fixa na cidade, valor por distância fora dela) fica para uma fase 2.
- Totais calculados pelo sistema (centavos, sem erro de arredondamento).
- Status: `rascunho` → `gerado` → `aprovado` | `recusado` | `expirado`.
- **PDF do orçamento** com os dados da empresa (se preenchidos), a **marca do equipamento em coluna própria** e o bloco de
  **assinaturas** no estilo do contrato (empresa e cliente, com local e data; o orçamento só é gerado, sem assinatura eletrônica nem anexo assinado). Gerar de novo cria uma nova
  versão; a mais recente fica disponível para download e as anteriores ficam no histórico.
- Orçamento aprovado pode ser **convertido em contrato** com um clique.

### 3.5 Modelos de contrato
- **Modelo padrão que já vem instalado**: contrato de **locação de equipamentos de obra**,
  genérico e básico (partes, objeto e lista de equipamentos, prazo, valor e forma de pagamento,
  obrigações do locador e do locatário, uso e conservação, devolução, multa por atraso, caução,
  responsabilidade por danos/perda/roubo, rescisão, foro e assinaturas). O texto é uma base
  genérica e deve passar por **revisão jurídica** do cliente antes do uso real.
- O usuário pode **criar quantos modelos quiser** (do zero ou duplicando outro) e desativar
  os que não usa. O modelo é **escolhido no momento de gerar o contrato**.
- Modelos têm **campos variáveis** entre marcadores, por exemplo `{{cliente.nome}}`,
  `{{cliente.documento}}`, `{{cliente.endereco}}`, `{{contrato.data_inicio}}`,
  `{{contrato.data_fim}}`, `{{contrato.valor_total}}`, `{{contrato.multa_atraso}}`,
  `{{contrato.caucao}}`, `{{tabela_itens}}`, `{{empresa.razao_social}}`.
- Editor com inserção de campos por menu (ninguém decora a sintaxe) e **pré-visualização** com
  dados fictícios (na tela e em PDF de teste). Avisa ao salvar sobre campo desconhecido ou mal
  fechado. O texto usa marcação mínima (título, cláusula, lista, negrito) e trechos que só
  aparecem quando o campo está preenchido, como a caução.
- O contrato guarda um **retrato** do texto do modelo usado: editar o modelo depois **não
  altera** contratos já gerados.

### 3.6 Contratos
- Criado a partir de um orçamento aprovado ou **direto, sem orçamento** (o orçamento não é
  obrigatório), num **passo a passo** antes de gerar o PDF. O período segue o calendário e a
  composição de itens e valores funciona como no orçamento (automática ou manual, editável).
  Na tela são 5 passos (o primeiro existe porque o contrato pode ser direto; vindo de um
  orçamento aprovado ele já vem preenchido):
  1. **Dados e equipamentos**: cliente, período, itens e valores, e a **escolha das unidades**
     dos produtos por unidade.
  2. **Modelo**: escolher qual modelo usar.
  3. **Condições**: preencher **multa por atraso** (percentual ou valor), **juros** de mora,
     **caução** (valor e forma de devolução) e outras condições/observações. Tudo opcional,
     com valores padrão sugeridos que a empresa pode configurar.
  4. **Cliente e testemunhas**: conferir os dados do cliente que entram no contrato e informar
     até duas **testemunhas** (nome e CPF, opcionais; o que faltar sai em branco para preencher à mão).
  5. **Revisão e PDF**: conferir cliente, itens, período, valores e a pré-visualização do
     texto, e **gerar o PDF** (é aqui que o estoque fica reservado).
- A lista de equipamentos do contrato mostra o **patrimônio** da empresa de cada unidade (quando
  houver). Por isso, nos produtos por unidade, as **unidades específicas precisam estar
  escolhidas** antes de gerar o contrato; no orçamento basta a quantidade.
- Dados do contrato: cliente, itens alocados, período (início e **vencimento**), valor,
  condições (multa, juros, caução), observações.
- Status: `rascunho` → `gerado` (PDF pronto, aguardando assinatura) → `ativo` (assinado, em
  vigor) → `encerrado` | `cancelado`. Contratos `gerado` e `ativo` seguram estoque: a reserva
  acontece **ao gerar o PDF**; encerrar ou cancelar libera.
- **Ativação**: depois de gerado, aparece a opção de ativar. Anexar o PDF assinado ativa o
  contrato automaticamente; como o anexo é opcional, também existe o botão **Ativar contrato**.
  Só contratos `ativo` geram aviso de vencimento.
- Ao **encerrar** (equipamento devolvido), o usuário pode marcar os itens que precisam de
  manutenção ou baixa.
- **PDFs do contrato**:
  - O PDF **sem assinatura** é gerado pelo sistema; a versão mais recente fica sempre
    disponível para download (versões anteriores no histórico).
  - Anexar o **PDF assinado é opcional**. Pode anexar mais de uma vez (por exemplo, se refizer
    a assinatura): o sistema mantém **os dois lados**, a versão sem assinatura e a assinada, e
    a assinada mais recente fica em destaque, com as anteriores no histórico.
- Renovação: cria novo período no mesmo contrato mantendo histórico.

### 3.7 Avisos de vencimento
- Todo dia o sistema verifica os contratos `ativo` e gera um aviso em cada **marco** de
  antecedência. Marcos padrão: **30, 15, 7, 5, 3, 2 e 1 dias antes**, e **no dia** do vencimento.
  Contrato vencido e não encerrado continua sinalizado como **vencido**.
- Os marcos são **configuráveis** pelo administrador.
- Os avisos aparecem **só dentro do sistema**: sino de notificações no topo, contador de não
  lidas e um painel "Contratos a vencer" ordenado por urgência (cores por faixa).
- Cada marco gera **um único aviso** por contrato. Se o vencimento muda (renovação), os marcos
  são recalculados.
- Se o sistema ficou desligado em algum marco, na próxima abertura mostra só o aviso do marco
  mais urgente que passou, sem inundar de avisos atrasados.

### 3.8 Dados da empresa (opcional)

> O administrador preenche empresa, aparência e padrões num **assistente de configuração inicial** logo no primeiro acesso de uma instalação nova (cada passo pode ser pulado, com aviso; o que ficar pendente
> vira lembrete no Início). Detalhes em `docs/arquitetura.md` §9.
- A empresa do cliente **não é obrigada** a preencher nada para usar o sistema. A instalação
  vem **"crua"**: campos vazios com texto de exemplo (placeholder) e sem logotipo.
- Em **Configurações**, o cliente preenche por conta própria: razão social, CNPJ, endereço,
  telefone, e-mail, **logotipo** e rodapé dos PDFs. Pode ajudar na implantação, mas a
  responsabilidade é do cliente.
- Enquanto não preenchido, o PDF sai sem cabeçalho de empresa (ou com o texto de exemplo
  claramente marcado) e o sistema mostra um lembrete discreto para completar os dados.
- **Aparência**: o cliente escolhe no painel a **cor de destaque**, a **fonte** (entre as
  incluídas no sistema), o arredondamento dos cantos e demais ajustes de tema. Vale para a tela
  e para os PDFs, com pré-visualização, validação de contraste e botão **restaurar o padrão**.
- Outras configurações: marcos de aviso, validade padrão de orçamento, **dias de reserva após
  aprovar o orçamento** (padrão 7 corridos), valores padrão de multa/juros/caução, prefixos de
  numeração.
- **Valores padrão de multa, juros e caução** (provisórios, para testes; o cliente define os
  definitivos em Configurações, e o administrador pode editá-los a qualquer momento):
  - **Multa por atraso**: 50% do valor do contrato.
  - **Juros de mora**: 2% ao mês.
  - **Caução**: 30% do valor do contrato (o sistema converte em reais ao preencher as
    condições; o usuário ainda pode ajustar no contrato).

### 3.9 Auditoria simples
- Registro de quem criou/alterou orçamento, contrato e usuário e quando.

## 4. Regras de negócio importantes

- **Estoque indisponível** num período = o que está em contratos `gerado`/`ativo` **mais** o que
  está em orçamentos `aprovado` com **reserva ativa** (dentro dos dias de reserva da aprovação),
  desde que o período se sobreponha.
- **Período** sempre segue o calendário: escolhido por data inicial e final, e dividido em
  meses de 30 dias, quinzenas de 15, semanas de 7 e dias avulsos (ver `arquitetura.md`).
- Orçamento `rascunho` ou `gerado` não segura nada: só mostra a disponibilidade do momento.
- Numeração sequencial e legível: `ORC-2026-0001`, `CTR-2026-0001`, reiniciando por ano.
- PDF gerado é **imutável**: gerar de novo cria nova versão e mantém a anterior.
- Valores sempre em **centavos** no banco, formatados em R$ na tela e no PDF.
- Documentos (CPF/CNPJ) guardados sem pontuação e exibidos com máscara (o CNPJ novo pode ter letras).
- Multa, juros e caução são definidos **antes** de gerar o contrato e viram campos do texto.

## 5. Decisões tomadas

| Tema | Decisão |
| --- | --- |
| Plataforma | **Web (React + API Node) e desktop instalável para Windows (Electron)**, na branch `desktop`; servidor na rede interna + navegador continua possível |
| Escala | Hoje 1 usuário (administrador), mas tudo é projetado para crescer (multiusuário, mais dados, outro banco) |
| PDF | Chromium (Playwright): precisa ficar idêntico à tela |
| Rede | Uso interno, sem preocupação com domínio ou exposição pública |
| Banco | SQLite local; estrutura pensada para migrar para Postgres/Supabase depois |
| Backup / nuvem | Sem nuvem; tudo local. Backup manual (download/restauração) e automático em pasta escolhida pelo administrador, com agenda (diária, semanal, mensal) |
| Perfis | Administrador e usuário; só o administrador gerencia usuários |
| Estoque | Por unidade **e** por quantidade; todo produto com código interno |
| Preço | Tabela por período como sugestão, editável no orçamento |
| Reserva de estoque | Gerar orçamento **não reserva**; aprovar reserva por 7 dias; no contrato, reserva ao gerar o PDF |
| Itens do orçamento | Só produto e quantidade; unidade e patrimônio ficam para o contrato |
| Ativação do contrato | Botão **Ativar contrato** ou anexar o PDF assinado (ativa sozinho) |
| Período e preço | Calendário (data inicial e final); mistura de mensal/semanal/diária; modo automático ou manual; tabela de preços editável por item |
| Contagem de dias | A data final é o dia da **devolução** e **não conta** como diária (1/4 a 16/4 = 15 diárias); o dia da devolução continua bloqueado na disponibilidade |
| Reserva após aprovar | Orçamento aprovado reserva por **7 dias corridos** (editável); sem contrato nesse prazo, libera |
| Patrimônio | Produto marcado como patrimoniado exige patrimônio por unidade (vai no contrato); senão é opcional |
| Código interno | Curto, só para o sistema e a busca: prefixo do produto + número (`NOT01`); não vai no contrato |
| Estado do equipamento | Ativo, manutenção ou baixa |
| Stack | Confirmada (ver `arquitetura.md` §1), incluindo UI: Tailwind + shadcn/ui |
| Visual | Painel administrativo convencional, com acabamento no nível do Conta Azul e do Bling |
| Cores e fonte | Padrão: destaque azul e fonte Inter, em tokens centralizados. **O cliente edita no painel** (Configurações > Aparência): cor de destaque, fonte, arredondamento e afins, com botão de restaurar o padrão |
| Menu lateral | Retrátil no computador (largo ou só ícones, com dica no ícone); a escolha fica salva no navegador. No celular vira a barra de cima |
| Ícone da aba | Favicon em SVG (armazém branco sobre azul), o mesmo ícone do logotipo do menu |
| Ícones e emoji | Ícones da biblioteca Lucide; **nunca emoji** na interface, nos PDFs ou nas mensagens |
| Manutenção / baixa / exclusão | Manutenção e baixa mantêm o item no inventário; item vinculado a orçamento/contrato não é excluído, mas pode ser editado |
| Contrato sem orçamento | Permitido; orçamento não é obrigatório |
| Orçamento | Só é **gerado** (PDF); o sistema não envia |
| Pasta do cliente | Histórico completo de orçamentos, contratos e anexos por cliente |
| Contrato | Passo a passo: dados e equipamentos → modelo → multa/atraso/caução → cliente e testemunhas → revisão e PDF |
| Contrato vencido | Contrato **ativo vencido e não encerrado continua segurando o estoque** até ser encerrado ou cancelado (o equipamento ainda não voltou) |
| Encerrar contrato | O usuário marca o que voltou com problema (manutenção ou baixa); o resto volta ao estoque |
| Renovação | Novo vencimento no mesmo contrato, com valor adicional opcional e histórico guardado |
| Modelos | Um padrão de **equipamentos de obra** instalado + quantos outros o usuário criar |
| PDF assinado | Anexo **opcional**; guarda a versão sem assinatura e a assinada |
| Dados da empresa | Opcionais; instalação crua com placeholders; cliente preenche |
| Condições padrão | Provisórias: multa 50% do contrato, juros 2% ao mês, caução 30% do contrato; editáveis em Configurações, o cliente define os finais |
| Configurações | Só o **administrador** vê e altera: empresa e logotipo, aparência, padrões do sistema (validade, reserva, multa/juros/caução sugeridos, marcos de aviso, prefixos de numeração) e auditoria. Os demais usuários só leem a empresa e a aparência |
| Aparência | Cor de destaque (recusada se o texto branco ficar com contraste menor que 4,5:1), uma de 5 fontes hospedadas (Inter, Open Sans, Source Sans 3, Nunito Sans, IBM Plex Sans) e arredondamento; vale na tela e nos PDFs, com prévia ao vivo e botão de restaurar o padrão |
| Numeração | Prefixos de orçamento e contrato configuráveis (padrão ORC e CTR); cada prefixo tem a sua sequência por ano |
| Auditoria | Registro de quem criou ou alterou orçamento, contrato, usuário, modelo de contrato, dados da empresa e configurações, e quando; sem senhas nem dados pessoais de clientes |
| Avisos | Só dentro do sistema: sino com contador no topo e painel "Contratos a vencer" na página inicial; um aviso por marco, só o mais urgente se o sistema ficou desligado |
| Assinatura | Fora do sistema; sem nota fiscal |
| Consulta CNPJ | API pública (ver `arquitetura.md`); CPF só validação local |

## 6. Pendências

1. **Texto do modelo padrão**: a etapa 5 entregou um contrato genérico de equipamentos de obra
   como **base provisória**; o cliente decide o texto final, de preferência com revisão
   por advogado.
2. **Valores padrão** de multa, juros e caução: já definidos como provisórios (ver §3.8); o
   cliente decide os finais e edita em Configurações.
3. **Logotipo e dados da empresa**: ficam com placeholders; o cliente preenche em Configurações.

## 7. Roadmap

| Etapa | Entrega |
| --- | --- |
| 0 | Planejamento e documentos |
| 1 | Esqueleto: monorepo, API, front (shadcn/ui, tema em tokens, fonte e ícones instalados), banco e migrations, login, administrador padrão, usuários |
| 2 | Cadastro de produtos (unidade/quantidade, preços, códigos internos) |
| 3 | Clientes: cadastro, consulta de CNPJ, validação de CPF e pasta do cliente |
| 4 | Orçamentos: itens, disponibilidade, aprovação com reserva de 7 dias, totais e PDF |
| 5 | Modelos de contrato (padrão de equipamentos de obra + editor) e geração do PDF |
| 6 | Contratos: passo a passo, condições, status, estoque, PDF assinado |
| 7 | Avisos de vencimento: agendador, sino e painel |
| 8 | Dados da empresa, configurações padrão, aparência (cores e fonte) e auditoria |
| 9 | Homologação com o cliente. Instalação como serviço do Windows **só se o cliente decidir** |
