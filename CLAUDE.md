# LocaGest — regras do projeto

Sistema interno de gestão de locação: cadastro de produtos, clientes (CPF/CNPJ), orçamentos,
contratos em PDF e controle de vencimento. Roda na rede interna da empresa do cliente.
Plano completo em `docs/plano.md`; arquitetura e modelo de dados em `docs/arquitetura.md`.

## Commits

- Conventional Commits em pt-BR (`feat:`, `fix:`, `chore:`, `docs:`), um commit por etapa:
  sempre que alterar algo, já commitar.
- **Nunca** adicionar `Co-Authored-By` nem qualquer atribuição ao Claude (vale também para PRs).
- Branches: o trabalho e as versões em teste vão na branch `desenvolvimento`; a `master` recebe (merge)
  só o que já foi testado e é o que vira versão estável. O instalador sai sempre primeiro como **beta**
  (publicar a partir de `desenvolvimento`; versão `1.0.0-beta.N`, tag `v1.0.0-beta.N`, pré-lançamento, chave de assinatura própria);
  a versão estável é publicada a partir da `master`. Detalhes em `docs/arquitetura.md` §9.
- Push: HTTPS com o `gh` como credential helper (SSH não funciona no shell do Claude), conta
  `jbug0x` (admin da organização `zerox1b-dev`, dona do repositório principal, que é privado e sem fork):
  `git -c credential.helper= -c credential.helper='!gh auth git-credential' push https://github.com/zerox1b-dev/locagest.git master`
- O usuário trabalha em **dois computadores** (serviço e casa). **Antes de qualquer alteração**,
  em toda sessão: ver `git status`, buscar o remoto
  (`git -c credential.helper= -c credential.helper='!gh auth git-credential' fetch https://github.com/zerox1b-dev/locagest.git master`),
  comparar com o `HEAD` local e trazer o que veio de lá (`git merge --ff-only FETCH_HEAD`, ou
  avisar o usuário se houver divergência ou alterações locais não commitadas). Só então começar.
  Ao terminar a sessão, commitar e dar push.
- Rodar o desktop em desenvolvimento: `pnpm --filter @locagest/desktop dev` (dados no temp, sem licença; a tela atualiza ao salvar, a API/Electron reiniciam sozinhos e o console abre junto; `-- --zerar` volta ao primeiro acesso).
- Dados fictícios para desenvolvimento (empresa de TI, catálogo, clientes, 4 usuários, orçamentos e contratos): `DATA_DIR=<pasta de teste> pnpm --filter @locagest/api exec tsx scripts/dados-demo.ts` (recusa pastas de dados reais e não duplica).
- Desktop: ao mudar algo que o usuário percebe, atualizar `apps/desktop/build/novidades.txt`
  (lista curta, até 900 caracteres, do que mudou desde o último instalador entregue ao cliente). O
  instalador mostra esse texto na tela de atualização.
- Nunca apagar `apps/api/data` (banco do usuário); testes manuais usam `DATA_DIR` e porta próprios.

## Graphify

- O grafo do código fica em `graphify-out/` (ignorado pelo git, então cada computador tem o seu).
- **Consultar primeiro, sempre**: toda consulta, alteração ou qualquer tarefa que envolva o código (perguntas, buscas, correções, novas funções, refatoração, análise de impacto)
  começa pelo grafo (`/graphify query`, `path`, `explain` ou `graphify-out/GRAPH_REPORT.md`). Só depois abrir os arquivos que o grafo apontar.
- **Atualizar sempre**: a cada mudança (código ou docs), atualizar o grafo antes de encerrar a etapa: `/graphify . --update`.
- Se não houver `graphify-out/graph.json` naquele computador, gerar o grafo completo (`/graphify .`).
- Se o graphify não estiver instalado, instalar (`uv tool install graphifyy`, ou `pip install graphifyy` se não houver `uv`) e só então gerar.

## Produto

- Login sempre obrigatório (sem modo "sem login"). O instalador não cria usuário: na primeira abertura (sem usuário), uma tela de boas-vindas pede login, senha e **e-mail** do
  administrador e depois a chave de acesso; o e-mail vincula-se à chave de licença e recebe o código de "Esqueci a senha" (ver `docs/arquitetura.md` §8).
- **Administrador** (pode tudo, único que cria perfis de acesso e outros administradores) e **usuário comum**, que só faz o que o seu **perfil de acesso** marca.
  O administrador cria os perfis marcando permissões (produtos, modelos de contrato, excluir orçamento e contrato arquivados, e áreas administrativas: usuários,
  configurações, dados e backup, auditoria); cada usuário tem um perfil só. A trava vale no servidor (`exigir`), a tela só esconde. Ver `docs/estudo-perfis-permissoes.md`.
- Sem emissão de nota fiscal. Contrato é gerado em PDF e assinado **fora** do sistema.
- Avisos de vencimento só dentro do sistema (sem e-mail/WhatsApp).
- Primeiro acesso: o desktop pede o administrador e a chave, mostra "terminando de configurar", entra sozinho e abre o **assistente de configuração inicial** (empresa, aparência, padrões; dá para pular com confirmação).
- Orçamento e contrato têm **deslocamento de entrega e retirada** (só o valor, editável; total = subtotal − desconto + entrega) e a **marca** do equipamento em coluna própria; o orçamento em PDF leva assinaturas (empresa e cliente).
- Orçamento só é **gerado** (PDF), nunca enviado. Gerar o orçamento **não reserva**
  estoque; a reserva acontece ao **aprovar** (7 dias corridos). O orçamento tem só produto e
  quantidade, sem unidade nem patrimônio. No contrato, a reserva acontece ao gerar o PDF, e o
  contrato pode ser criado direto, sem orçamento.
- Multa, atraso, caução e o **horário da retirada** do material (hora cheia, opcional) são definidos **antes** de gerar o contrato (passo a passo: modelo →
  condições → revisão → PDF). O modelo é escolhido nesse momento; vem um padrão de
  equipamentos de obra instalado.
- PDF assinado é anexo opcional; sempre manter a versão sem assinatura e a assinada, sem
  sobrescrever nada (nova versão a cada geração/anexo). Contrato `gerado` vira `ativo` pelo
  botão **Ativar contrato** ou ao anexar o PDF assinado; só `ativo` gera aviso de vencimento.
- Orçamentos e contratos **não se excluem direto**: não há botão de excluir na tela normal. Primeiro se **arquiva** (some da lista normal e fica em "Arquivados",
  com desarquivar): orçamento em rascunho, recusado, expirado ou aprovado já convertido; contrato em rascunho, encerrado ou cancelado. Só dentro de "Arquivados" há
  "Excluir" (com a permissão do perfil), que apaga também os PDFs guardados. Orçamento que deu origem a contrato só sai depois do contrato. Arquivar não muda o status.
- Cada cliente tem uma pasta com o histórico completo (orçamentos, contratos, anexos).
- Dados da empresa (logotipo, razão social etc.) são opcionais e preenchidos pelo cliente. O logotipo também sai como
  marca d'água esmaecida no contrato em PDF (opção em Configurações > Empresa, ligada por padrão).
- Sem nuvem: tudo local. Backup **manual** (o administrador baixa e restaura em Configurações > Dados e backup, zip com banco e arquivos) e
  **automático** numa pasta escolhida (agenda diária, semanal ou mensal, com horário e número de cópias guardadas; o assistente de configuração inicial oferece); no desktop também escolhe a pasta dos dados, e um só computador por vez abre o mesmo banco.
  Ajustes só do computador (participar do beta, pasta dos dados) ficam em `%APPDATA%\LocaGest\desktop.json`, não no banco.
- Produto controlado **por unidade** (com patrimônio) **ou por quantidade**; todo produto tem
  código interno curto gerado pelo sistema (prefixo + número, ex.: `NOT01`), só para controle e
  busca, que **não vai no contrato**. Produto "patrimoniado" exige o patrimônio da empresa por
  unidade (vai no contrato); os demais, opcional. Estados: ativo, manutenção e baixa.
- Manutenção e baixa mantêm o item no inventário; item vinculado a orçamento/contrato não pode
  ser excluído, mas pode ser editado normalmente.
- Prazo da reserva ao aprovar: 7 dias corridos, editável em Configurações; sem contrato nesse
  prazo, a reserva é liberada.
- Período sempre pelo calendário (data inicial e final), podendo misturar mensal (30 dias fixos),
  quinzenal (15), semanal, diária, meia diária e hora; mesmo dia de retirada e devolução vale 1 diária.
  Há modo **automático** (só mensal a diária) e **manual** (meia diária e hora, só cobrança, sem
  horário), e a tabela de preços é editável por item. Em locação de 1 dia dá para marcar **meia diária** e escolher
  o período (de hora em hora) dentro das 24 horas; ele vai no orçamento e no contrato.
- CNPJ: preenchimento automático via API pública; CPF: digitação manual com validação de dígitos.

## Licença (desktop)

- Só o desktop instalado exige licença: chave de 12 caracteres + limite de computadores (padrão 5), ativada
  uma vez pela internet num Cloudflare Worker + D1 (`apps/licencas`); depois o app confere um token assinado
  offline. Detalhes em `docs/arquitetura.md` §8. A chave privada de assinatura (`.chave-privada.txt`) nunca vai
  para o git.

## Plataforma e escala

- **Web + desktop (Electron).** O sistema continua web; a versão desktop instalável para Windows
  (Electron) é desenvolvida junto, na `desenvolvimento` e na `master` (a branch `desktop` foi encerrada), reaproveitando front e API sem duplicar código.
  Código específico de desktop fica isolado em `apps/desktop`.
- PDF de orçamento e contrato via **Chromium (Playwright)**, para ficar igual à tela.
- Hoje há 1 usuário, mas **sempre projetar pensando em escala**: API sem estado em memória,
  listagens paginadas com índices, transação única para operações de estoque, arquivos atrás
  de uma interface, configuração por variável de ambiente. Detalhes em `docs/arquitetura.md` §1.1.

## Banco de dados

- SQLite local por enquanto. Toda regra de negócio fica na camada de serviço e todo acesso a
  dados passa pelo ORM/repositórios, para permitir migrar para Postgres/Supabase depois.
- Nada de SQL específico de SQLite fora da camada de dados. Datas em ISO 8601 (texto), valores
  monetários em **centavos** (inteiro).
- Mudança de schema = nova migration versionada; nunca editar migration já commitada.
- Planejado para a **2.0** (não implementar na 1.x): banco de dados em nuvem opcional, só Postgres no começo, escolhido logo após a chave de acesso. Ver `docs/roadmap-2.0.md`.

## Dados pessoais (LGPD)

- CPF, CNPJ de MEI/empresário individual, endereço e contatos são dados pessoais: nunca logar
  documento completo, nunca commitar dados reais de cliente, usar dados fictícios em seeds e testes.
- `.env`, banco `.db` e PDFs gerados ficam fora do git.

## Código

- TypeScript estrito. Textos da interface e mensagens de erro em pt-BR.
- Validar toda entrada no servidor (a validação do front é só conveniência).
- Interface: Tailwind + shadcn/ui, ícones **Lucide**. Visual **Nativo Windows** descrito em `DESIGN.md` (fonte do sistema como padrão,
  Inter hospedada no projeto como substituta e opção, sem CDN). **Nunca emoji** em tela, PDF ou mensagem: sempre ícone da biblioteca.
- Cores, fonte e arredondamento ficam em tokens centralizados (variáveis CSS num único arquivo),
  nunca valores soltos nos componentes. O cliente edita cor de destaque, fonte e arredondamento
  no painel (Configurações > Aparência), com validação de contraste e botão de restaurar o padrão.
