# LocaGest — arquitetura e modelo de dados

Proposta inicial; ajustar conforme as etapas do roadmap (`plano.md`).

## 1. Stack proposta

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
| Front | React + Vite + TS, React Router, TanStack Query | Padrão, fácil de empacotar no Electron depois |
| UI | Tailwind + componentes próprios (ou shadcn/ui) | Interface administrativa rápida de fazer |
| API | Fastify + zod | Leve, validação tipada ponta a ponta |
| Dados | SQLite (`better-sqlite3`) + **Drizzle ORM** + migrations | Arquivo único, sem servidor; Drizzle também fala Postgres, o que facilita migrar |
| PDF | HTML/CSS renderizado em PDF (Chromium via Playwright, ou `pdfmake`) | Contratos e orçamentos são texto formatado; decidir na etapa 4 |
| Agendador | `node-cron` dentro da API | Roda os avisos uma vez por dia e ao iniciar |
| Auth | Sessão em cookie `httpOnly` + senha com `argon2` | Simples e seguro para rede interna |

**Por que o SQLite exige uma API**: o navegador não acessa o arquivo do banco. A API Node é a
dona do `.db`; o front só fala com ela por HTTP. Em rede interna basta um computador da empresa
rodar a API e os demais abrirem o endereço no navegador.

**Caminho para desktop**: o Electron sobe a mesma API em processo local e abre o front numa
janela; nada precisa ser reescrito. Alternativa mais simples: instalar a API como serviço do
Windows e usar o navegador.

**Caminho para Postgres/Supabase**: a regra de negócio fica em serviços que usam repositórios;
trocar o driver do Drizzle e rodar as migrations no Postgres. Evitar recursos exclusivos do SQLite.

## 2. Consulta de CNPJ

- Fonte: **BrasilAPI**, `GET https://brasilapi.com.br/api/cnpj/v1/{cnpj}` (gratuita, sem chave,
  dados da Receita Federal; testada em 2026-10-06).
- Campos usados (conferir nomes na implementação): razão social, nome fantasia, situação
  cadastral, CNAE principal, logradouro, número, complemento, bairro, município, UF, CEP,
  telefone, e-mail, quadro societário.
- A chamada parte **do servidor** (não do navegador), com timeout curto, cache por CNPJ
  (ex.: 24 h) e limite de requisições. Se falhar: mensagem clara e cadastro manual.
- Plano B se a BrasilAPI cair ou limitar: ReceitaWS ou publica.cnpj.ws (mesma interface interna
  `ConsultaCnpj`, trocável por configuração).
- **Precisa de internet** só nessa consulta; o resto do sistema funciona offline na rede interna.
- **CPF**: não existe consulta pública; só validação dos dígitos verificadores.
- Validar os dígitos do CNPJ **antes** de chamar a API.

## 3. Modelo de dados (SQLite)

Convenções: chaves `id` inteiras, `criado_em`/`atualizado_em` em ISO 8601, valores em centavos,
documentos só com dígitos, exclusão lógica (`ativo`) em vez de apagar.

### Acesso
- **usuarios**: id, nome, login (único), senha_hash, perfil (`admin` | `usuario`), ativo,
  ultimo_acesso_em.
- **sessoes**: id, usuario_id, expira_em.

### Cadastros
- **categorias**: id, nome.
- **produtos**: id, codigo (`P-0001`, único), categoria_id, nome, descricao, foto_caminho,
  controle (`unidade` | `quantidade`), quantidade_total (usado só em `quantidade`), ativo.
- **produto_precos**: id, produto_id, periodo (`diaria` | `semanal` | `mensal`), valor_centavos.
- **unidades**: id, produto_id, codigo (`P-0001-003`, único), patrimonio (opcional, único
  quando preenchido), estado (`disponivel` | `manutencao` | `baixada`), observacoes.
  As condições "reservada" e "locada" **não são gravadas**: são derivadas de orçamentos com
  reserva ativa e de contratos `gerado`/`ativo`.
- **clientes**: id, tipo (`PF` | `PJ`), documento (único), nome_razao_social, nome_fantasia,
  rg, situacao_cadastral, cnae, dados_cnpj_json (resposta original), consultado_em,
  email, telefone, ativo, observacoes.
- **cliente_enderecos**: id, cliente_id, cep, logradouro, numero, complemento, bairro, cidade, uf.
- **cliente_contatos**: id, cliente_id, nome, cargo, telefone, email.

### Comercial
- **orcamentos**: id, numero (`ORC-2026-0001`), cliente_id, status (`rascunho` | `gerado` |
  `aprovado` | `recusado` | `expirado`), validade_ate, inicio_previsto, fim_previsto,
  observacoes, subtotal_centavos, desconto_centavos, total_centavos, criado_por,
  **reserva_estoque** (booleano, escolhido ao gerar), **reserva_liberada_em** (liberação manual).
  A reserva está ativa quando `status = 'gerado'`, `reserva_estoque = 1`, `reserva_liberada_em`
  é nulo e `hoje <= validade_ate`.
- **orcamento_itens**: id, orcamento_id, produto_id, quantidade, periodo, valor_unitario_centavos,
  desconto_centavos. Para produtos por unidade, **orcamento_item_unidades** (item_id, unidade_id)
  quando o usuário escolhe unidades específicas.
- **modelos_contrato**: id, nome, corpo (HTML com `{{campos}}`), ativo, versao.
- **contratos**: id, numero (`CTR-2026-0001`), cliente_id, orcamento_id (opcional), modelo_id,
  corpo_retrato (texto do modelo no momento da geração), status (`rascunho` | `gerado` |
  `ativo` | `encerrado` | `cancelado`), inicio_em, vencimento_em, total_centavos, observacoes,
  criado_por. **Condições**, preenchidas antes de gerar: multa_atraso_tipo (`percentual` |
  `valor`), multa_atraso_valor, juros_mora_percentual_mes, caucao_centavos, caucao_condicoes,
  condicoes_extras.
- **contrato_itens**: id, contrato_id, produto_id, quantidade, valor_unitario_centavos,
  periodo, + **contrato_item_unidades** (contrato_item_id, unidade_id).
- **documentos_gerados**: id, tipo (`orcamento` | `contrato` | `contrato_assinado`),
  referencia_id, versao, caminho, nome_original (anexos), hash, gerado_em, gerado_por.
  Arquivo gerado ou anexado **nunca é sobrescrito**: cada novo vira uma nova versão do mesmo
  tipo. A versão mais recente de cada tipo é a "atual"; as anteriores ficam no histórico.
  O contrato tem, portanto, uma linha `contrato` (sem assinatura) e, se anexado, uma ou mais
  linhas `contrato_assinado`.
- **historico_cliente** (não é tabela): a pasta do cliente é uma **consulta** que une
  orcamentos, contratos e documentos_gerados do cliente, ordenados por data.

### Avisos e sistema
- **avisos_vencimento**: id, contrato_id, marco_dias, vencimento_considerado, criado_em,
  lido_em, lido_por. Chave única (`contrato_id`, `marco_dias`, `vencimento_considerado`)
  garante um aviso por marco.
- **configuracoes**: chave, valor (marcos de aviso, validade padrão do orçamento, valores padrão
  de multa/juros/caução, prefixos).
- **empresa**: registro único, **todos os campos opcionais** (razao_social, cnpj, endereço,
  telefone, e-mail, logotipo_caminho, rodapé). Vem vazio na instalação.
- **auditoria**: id, usuario_id, entidade, entidade_id, acao, resumo, em.

### Disponibilidade (consulta central)

Para produto por **quantidade** no período `[ini, fim]`:

```
disponivel = produto.quantidade_total
           - soma(contrato_itens.quantidade)
             dos contratos 'gerado' ou 'ativo' cujo [inicio_em, vencimento_em] se sobrepõe a [ini, fim]
           - soma(orcamento_itens.quantidade)
             dos orçamentos com reserva ativa cujo [inicio_previsto, fim_previsto] se sobrepõe a [ini, fim]
```

Para produto por **unidade**: unidades com estado `disponivel` que **não** estão em nenhum
contrato `gerado`/`ativo` nem em orçamento com reserva ativa com período sobreposto.
Sobreposição: `inicio_a <= fim_b AND inicio_b <= fim_a`.

Ao consultar a disponibilidade **para editar um orçamento ou contrato existente**, o serviço
ignora o próprio registro (senão ele "bloquearia" a si mesmo). Ao converter orçamento em
contrato, a reserva do orçamento termina e o contrato assume a retenção na mesma transação.
Expiração de reserva é calculada pela data (`hoje <= validade_ate`), sem depender de job.
Essa lógica fica em um único serviço, com testes cobrindo os casos de borda (mesmo dia,
contrato vencido não encerrado, renovação, reserva expirada, edição do próprio registro).

## 4. Avisos de vencimento (como funciona)

1. Ao iniciar a API e **uma vez por dia** (ex.: 06:00), roda `verificarVencimentos()`.
2. Para cada contrato `ativo`, calcula `dias_restantes = vencimento_em - hoje`.
3. Para cada marco configurado (30, 15, 7, 5, 3, 2, 1, 0) ainda **não gerado**:
   se `dias_restantes <= marco`, insere um registro em `avisos_vencimento`. Se vários marcos
   ficaram para trás (sistema desligado), grava só o mais urgente e marca os anteriores como
   atendidos, para não inundar.
4. O front consulta a contagem de avisos não lidos para o sino e lista o painel.
5. Renovou o contrato (novo `vencimento_em`)? Os marcos valem para o novo vencimento
   (a chave única inclui `vencimento_considerado`).

## 5. Geração de PDF

- **Orçamento**: template fixo do sistema (cabeçalho com dados da empresa, tabela de itens,
  totais, validade, e a indicação "estoque reservado até dd/mm" quando houver reserva).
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
- `storage/` e o `.db` ficam fora do git. **Sem rotina de backup** por decisão do cliente
  (tudo local); a pasta de dados fica num caminho único e fácil de localizar caso o cliente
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
  cálculo de marcos de aviso.
- Integração: disponibilidade (casos de borda), reserva opcional do orçamento, fluxo
  orçamento → contrato → alocação, versões de PDF gerado e assinado.
- Dados de teste **fictícios** (CPF/CNPJ de geradores públicos de teste).
