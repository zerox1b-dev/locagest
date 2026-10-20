# Estudo: perfis de acesso personalizados (permissões)

Estudo de 2026-10-20 a pedido do cliente. **Implementado na `desenvolvimento`** (migration 0018, travas no servidor e telas), seguindo as decisões do §9 e do §10;
as permissões finais estão em `packages/shared/src/permissoes.ts`.

## 1. O pedido

1. O usuário que não é administrador **não pode**: excluir produto, alterar produto, alterar modelos de contrato, excluir contrato.
2. Isso fica a cargo do administrador: ele **cria perfis personalizados** (ex.: perfil 1 edita produto mas não exclui; perfil 2 altera modelos de
   contrato mas não os exclui).
3. Ao criar o usuário, o administrador escolhe **qual perfil** ele terá.

Isto muda uma regra de produto do `CLAUDE.md` ("dois perfis apenas… nada de permissões granulares por enquanto"). Se aprovado, a regra e o
`docs/plano.md` §3.1 / `docs/arquitetura.md` precisam ser atualizados junto.

## 2. Como é hoje (lido no código)

- `usuarios.perfil` é um texto fixo: `admin` | `usuario` (`apps/api/src/db/schema.ts`). Sessão e DTO levam só o perfil (`SessaoDto.usuario.perfil`).
- A trava é feita **por módulo**, com um gancho `onRequest` que confere `req.usuario?.perfil !== 'admin'` e lança `semPermissao()`:
  `usuarios`, `auditoria`, `backup`, `configuracoes`, `empresa` (só escrita) e parte de `inicio`. Não há nenhuma trava para `produtos`,
  `modelos-contrato`, `contratos`, `orcamentos` ou `clientes`: qualquer usuário logado faz tudo neles.
- No front, a trava é só de **visibilidade**: `usuario.perfil === 'admin'` em `App.tsx` (rotas), `Layout.tsx` (menu `soAdmin`) e `Inicio.tsx`.
- Mudar o perfil de um usuário encerra as sessões dele (`usuarios/servico.ts`); o último administrador ativo não pode ser rebaixado/desativado.
- Já existe uma tabela declarativa rota → ação para a auditoria (`modulos/auditoria/regras.ts`), um bom modelo para um mapa de permissões.

Rotas atingidas pelo pedido (todas hoje abertas):

| Pedido | Rotas |
|---|---|
| Excluir produto | `DELETE /api/produtos/:id` |
| Alterar produto | `PUT /api/produtos/:id` e, a decidir, foto (`PUT/DELETE …/foto`), unidades (`POST/PUT/DELETE`, `…/unidades/excluir`), ajustes de estoque (`POST …/ajustes`) |
| Alterar modelos de contrato | `POST /api/modelos-contrato`, `PUT …/:id`, `POST …/:id/duplicar` (a prévia é leitura) |
| Excluir modelo de contrato | `DELETE /api/modelos-contrato/:id` |
| Excluir contrato | `DELETE /api/contratos/:id` |

## 3. Opções

- **A. Perfis com permissões (recomendada).** Perfil = nome + conjunto de permissões; usuário aponta para um perfil. Atende o pedido (perfis
  reutilizáveis, criados pelo administrador) e cresce sem mexer no modelo.
- **B. Permissões marcadas direto em cada usuário.** Mais simples, mas o administrador repete a mesma marcação a cada usuário e não há "perfil 1".
- **C. Manter dois perfis e restringir fixo o usuário comum.** Resolve só o item 1 do pedido; não permite o resto.

## 4. Modelo proposto (opção A)

**Administrador continua especial.** `usuarios.perfil = 'admin'` segue valendo tudo, não é editável e mantém as áreas só de admin (usuários,
perfis, backup, configurações, auditoria, empresa). Essas permissões de administração **não** entram nos perfis personalizados (fase 1).

**Perfis de acesso** valem para quem não é administrador:

- `perfis_acesso`: id, nome (único), descricao, `sistema` (true para o perfil padrão, que não se exclui), criado_em, atualizado_em.
- `perfil_permissoes`: perfil_id, permissao (texto), chave primária composta.
- `usuarios.perfil_acesso_id` (FK, obrigatório para `perfil = 'usuario'`, nulo para `admin`).
- Mudança de schema = **migration nova** (a próxima, sem editar as já commitadas). Datas em ISO, sem SQL específico de SQLite fora da camada de dados.

**Permissões** como texto `recurso.acao`. Catálogo inicial mínimo (o que o cliente pediu) e extensível:

| Permissão | O que libera |
|---|---|
| `produtos.editar` | alterar produto (e, a decidir, foto, unidades, ajustes) |
| `produtos.excluir` | excluir produto |
| `modelos_contrato.editar` | criar, alterar e duplicar modelos |
| `modelos_contrato.excluir` | excluir modelo |
| `contratos.excluir` | excluir contrato |

Ler/listar continua liberado a qualquer usuário logado. Depois dá para acrescentar o mesmo padrão a orçamentos, clientes, etc. sem mudar a estrutura.

**Perfil padrão na migração.** Os usuários atuais (todos `usuario`) precisam apontar para algum perfil: ver decisão 3 abaixo.

## 5. Onde aplicar

- **Servidor (obrigatório; o front não protege nada):** um `preHandler` por rota, declarativo, tipo `{ preHandler: exigir('produtos.excluir') }`,
  que lança `semPermissao()` (403, mensagem em pt-BR). Administrador passa sempre. As permissões do usuário vêm do banco a cada requisição
  (join leve), sem estado em memória: vale também com mais de uma instância.
- **Sessão/DTO:** `SessaoDto.usuario` ganha `permissoes: string[]` e o nome do perfil, para a interface.
- **Front:** hook `usePode('produtos.excluir')`; esconder (ou desabilitar com explicação) os botões Excluir e Editar nas telas de produto, modelo e
  contrato, e proteger as rotas de edição. Em desktop e web é o mesmo código.
- **Tela do administrador:** em Configurações (ou dentro de Usuários), "Perfis de acesso": lista, criar/editar/duplicar, checkboxes agrupados por
  recurso. No cadastro e edição de usuário, o seletor atual (Administrador/Usuário) vira: Administrador + os perfis criados.
- **Regras:** perfil em uso não é excluído (ou pede para trocar os usuários antes); nome único; mudar as permissões de um perfil vale na próxima
  requisição (não precisa encerrar sessão); o último administrador continua protegido.
- **Auditoria:** registrar criar/editar/excluir perfil e troca de perfil do usuário em `auditoria/regras.ts`.
- **Backup/licença/LGPD:** as tabelas novas entram no backup (o zip leva o banco inteiro); nada muda na licença; nenhum dado pessoal novo.

## 6. Testes necessários

- API: para cada rota protegida, 403 sem a permissão e sucesso com ela e como administrador (matriz permissão × rota).
- Migration: usuários existentes mantêm acesso conforme a decisão 3; banco novo nasce com o perfil padrão.
- Perfis: não excluir perfil em uso, nome único, perfil padrão intocável, último administrador.
- Front: botões e rotas conforme `permissoes` (teste de componente) e o fluxo de criar perfil e atribuir a um usuário.

## 7. Plano em etapas (uma branch cada, a partir da `desenvolvimento`)

1. **Base:** migration, repositório e serviço de perfis, catálogo de permissões, `exigir()` nas 5 rotas pedidas, `permissoes` na sessão. Testes de API.
2. **Interface do administrador:** tela de perfis e seletor de perfil em usuários; auditoria.
3. **Interface do usuário comum:** `usePode`, botões e rotas conforme a permissão.
4. **Docs e novidades:** `CLAUDE.md`, `docs/plano.md`, `docs/arquitetura.md`, `novidades.txt`.
5. **(Opcional)** ampliar o catálogo (orçamentos, clientes, anexos etc.) se o cliente pedir.

Esforço relativo: a etapa 1 é a mais delicada (migration e travas); 2 e 3 são telas; 4 é pequena. Nenhuma depende de nuvem ou de mudança na licença.

## 8. Decisões em aberto (para o cliente)

1. **Granularidade:** "alterar produto" cobre também foto, unidades (patrimônio) e ajustes de estoque, ou só os dados do cadastro? E "alterar modelos"
   inclui criar e duplicar?
2. **Criar:** criar produto e criar modelo ficam livres para todos, ou também viram permissão?
3. **Usuários que já existem:** ao atualizar, continuam com tudo (perfil "Acesso total") ou já ficam restritos conforme o pedido (sem as 4 permissões)?
   Recomendação: restritos só depois de o administrador revisar, então migrar como "Acesso total" e o administrador reduz.
4. **Excluir contrato:** hoje a exclusão já depende do status; a permissão vale além dessa regra, nunca no lugar dela.
5. **Perfis com poder administrativo:** algum perfil poderá ver usuários, backup ou configurações? Recomendação: não na primeira fase.
6. **Quantidade de perfis esperada:** poucos (2 a 5) basta uma tela simples; se forem dezenas, vale busca e duplicar.
7. **Um usuário, um perfil:** assumido; confirmar que não é preciso combinar perfis.

## 9. Decisões tomadas (2026-10-20)

Respostas do usuário às decisões acima; valem para a implementação.

1. **Perfis criados pelo administrador com caixas de seleção** (checkboxes) por permissão; cada usuário tem **um perfil só**.
2. **Usuários atuais migram com acesso total** ("Acesso total"); o administrador restringe depois, se quiser.
3. **Áreas administrativas** (configurações, backup, auditoria, gestão de usuários etc.) continuam **exclusivas do administrador**, a menos que o perfil as libere de forma explícita.
   O administrador real continua o único que cria e edita perfis.
4. **Contrato e orçamento não se excluem direto:** não há botão de excluir na tela normal. Há **arquivar**, e a exclusão só existe **dentro de "Arquivados"**
   (e só com a permissão de excluir). Isso muda a regra atual, em que só se arquiva em estado final (ver §10).
5. **Duplicar usuário:** novo usuário já com o mesmo perfil de um existente. (Duplicar perfil não foi pedido.)
6. O cliente falou em dois perfis; o desenho fica flexível, mas a tela e os perfis iniciais ficam simples e equilibrados.
7. "Alterar modelos" vale para o modelo de contrato (não existe modelo de orçamento no sistema hoje).

## 10. Exclusão passa a ser só pelo arquivo morto

- Orçamento e contrato: excluir só a partir de "Arquivados"; sem botão de excluir na lista nem no detalhe.
- Hoje arquivar só vale em estado final (orçamento recusado, expirado ou aprovado já convertido; contrato encerrado ou cancelado). Para que o rascunho também possa ser descartado,
  proposta: **rascunho pode ser arquivado** (e então excluído); os demais estados continuam precisando chegar ao estado final antes (a reserva de estoque nunca é perdida sem querer).
- Permissões: `orcamentos.excluir` e `contratos.excluir` valem para excluir um item arquivado.

