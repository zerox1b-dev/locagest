# LocaGest — plano do produto

## 1. Contexto

Cliente com negócio de **locação de produtos** que precisa de controle interno: o que tem para
alugar, o que já está alugado, para quem, por quanto tempo e quando cada contrato vence. Hoje
isso não tem sistema. O programa roda **internamente** na empresa, então não há preocupação com
domínio, hospedagem pública ou acesso externo.

## 2. Fluxo principal

1. **Produtos**: o cliente cadastra tudo o que tem para locação.
2. **Cliente**: quando alguém quer alugar, busca pelo CPF/CNPJ. Se não existe, cadastra na hora
   (CNPJ preenche sozinho via API pública).
3. **Orçamento**: escolhe os produtos, vê quantos estão **disponíveis** no período, define
   quantidade e valores e **emite o PDF** do orçamento.
4. **Contrato**: orçamento aprovado vira contrato a partir de um **modelo**; o sistema só
   substitui os campos variáveis (dados do cliente, itens, valores, datas) e **emite o PDF**.
5. **Assinatura**: feita **fora** do sistema (impressa ou ferramenta externa).
6. **Acompanhamento**: o contrato fica ativo e o sistema **avisa** quando se aproxima do
   vencimento.

Fora de escopo (por enquanto): emissão de nota fiscal, assinatura eletrônica dentro do sistema,
pagamento/cobrança, acesso externo de clientes, integração com e-mail/WhatsApp.

## 3. Módulos

### 3.1 Acesso e usuários
- Login com usuário e senha.
- Dois perfis: **administrador** e **usuário**. Os dois enxergam e operam tudo igual, exceto
  que **só o administrador cria, edita, desativa usuários** e redefine senhas.
- Sempre existe ao menos um administrador ativo (o primeiro é criado na instalação).

### 3.2 Produtos
- Categoria, nome, descrição, foto opcional, observações.
- **Código interno** gerado pelo sistema, sequencial (ex.: `P-0001`), imutável.
- Dois modos de controle, definidos no cadastro do produto:
  - **Por unidade**: cada item físico é uma *unidade* com código interno próprio
    (ex.: `P-0001-003`), **patrimônio opcional** (nem todo produto tem), estado
    (disponível, locada, manutenção, baixada).
  - **Por quantidade**: o produto tem uma quantidade total em estoque; disponível = total
    menos o que está em contratos ativos.
- **Preços por período** (diária, semanal, mensal) opcionais: servem de **sugestão** no
  orçamento, sempre editável.
- Produto inativo não aparece em orçamento novo, mas mantém histórico.

### 3.3 Clientes
- Tipo **PF** (CPF) ou **PJ** (CNPJ); documento único no sistema.
- **PJ**: informa o CNPJ e o sistema busca razão social, nome fantasia, situação cadastral,
  CNAE, endereço, telefone, e-mail e quadro societário (quando a API devolver). Tudo fica
  editável e o usuário confirma antes de salvar. Se a API falhar ou estiver sem internet,
  cadastro manual segue funcionando.
- **PF**: nome, CPF (validação dos dígitos, **sem consulta externa**: não existe API pública
  gratuita para isso), RG opcional, endereço, telefone, e-mail.
- Contatos adicionais e observações. Histórico de orçamentos e contratos do cliente.
- Cliente com contrato ou orçamento vinculado não é excluído, só desativado.

### 3.4 Orçamentos
- Cliente, validade do orçamento, período de locação (início e fim previstos), observações.
- Itens: produto, quantidade (ou unidades específicas, nos produtos por unidade), período,
  valor unitário (sugerido pela tabela, editável), desconto opcional.
- **Disponibilidade na hora**: ao adicionar um produto o sistema mostra quantos estão livres
  no período escolhido, considerando os contratos ativos. Não deixa passar da disponibilidade.
- Totais calculados pelo sistema (centavos, sem erro de arredondamento).
- Status: `rascunho` → `emitido` → `aprovado` | `recusado` | `expirado`.
- **PDF do orçamento** com identidade da empresa (logotipo e dados configuráveis).
- Orçamento aprovado pode ser **convertido em contrato** com um clique.

### 3.5 Modelos de contrato
- Cadastro de **modelos** (texto formatado) com **campos variáveis** entre marcadores,
  por exemplo `{{cliente.nome}}`, `{{cliente.documento}}`, `{{cliente.endereco}}`,
  `{{contrato.data_inicio}}`, `{{contrato.data_fim}}`, `{{contrato.valor_total}}`,
  `{{tabela_itens}}`, `{{empresa.razao_social}}`.
- Editor com inserção de campos por menu (ninguém precisa decorar a sintaxe) e **pré-visualização**
  com dados fictícios.
- Validação ao salvar: avisa de campo desconhecido ou mal fechado.
- Modelos podem ser duplicados e desativados; o contrato guarda um **retrato** do texto usado,
  então editar o modelo depois **não altera** contratos já emitidos.

### 3.6 Contratos
- Criado a partir de um orçamento aprovado (ou direto, sem orçamento) + um modelo.
- Dados do contrato: cliente, itens alocados, período (início e **vencimento**), valor,
  observações.
- **PDF do contrato** gerado a partir do modelo, com os campos substituídos.
- Status: `rascunho` → `emitido` (PDF gerado, aguardando assinatura) → `ativo` → `encerrado`
  | `cancelado`. Só contratos `ativo` seguram estoque.
- **Alocação de estoque**: ao ativar, as unidades/quantidades ficam indisponíveis no período.
  Ao encerrar ou cancelar, voltam a ficar disponíveis.
- Renovação: cria novo período no mesmo contrato (ou novo contrato derivado) mantendo histórico.

### 3.7 Avisos de vencimento
- Todo dia o sistema verifica os contratos `ativo` e gera um aviso em cada **marco** de
  antecedência. Marcos padrão: **30, 15, 7, 5, 3, 2 e 1 dias antes**, e **no dia** do vencimento.
  Contrato vencido e não encerrado continua sinalizado como **vencido**.
- Os marcos são **configuráveis** pelo administrador.
- Os avisos aparecem **só dentro do sistema**: sino de notificações no topo, contador de não
  lidas e um painel "Contratos a vencer" ordenado por urgência (cores por faixa).
- Cada marco gera **um único aviso** por contrato (sem repetir a cada abertura do sistema).
  Se o vencimento muda (renovação), os marcos são recalculados.
- Se o sistema ficou desligado em algum marco, na próxima abertura mostra o aviso do marco
  mais urgente que passou, sem inundar de avisos atrasados.

### 3.8 Configurações da empresa
- Dados que saem nos PDFs: razão social, CNPJ, endereço, telefone, e-mail, logotipo, rodapé.
- Marcos de aviso, validade padrão de orçamento, prefixos de numeração.

### 3.9 Auditoria simples
- Registro de quem criou/alterou orçamento, contrato e usuário e quando (para apuração futura).

## 4. Regras de negócio importantes

- **Disponibilidade** = estoque total (ou unidades não baixadas/em manutenção) menos o alocado
  em contratos `ativo` que **se sobrepõem** ao período consultado.
- Orçamento **não reserva** estoque (ver decisões em aberto).
- Numeração sequencial e legível: `ORC-2026-0001`, `CTR-2026-0001`, reiniciando por ano.
- PDF emitido é **imutável**: se mudar algo, gera nova versão e mantém a anterior.
- Valores sempre em **centavos** no banco e formatados em R$ na tela e no PDF.
- Documentos (CPF/CNPJ) guardados só com dígitos e exibidos com máscara.

## 5. Decisões já tomadas

| Tema | Decisão |
| --- | --- |
| Plataforma | Web (React) primeiro; Electron só se for preciso virar desktop |
| Rede | Uso interno, sem preocupação com domínio ou exposição pública |
| Banco | SQLite local; estrutura pensada para migrar para Postgres/Supabase depois |
| Perfis | Administrador e usuário; só o administrador gerencia usuários |
| Estoque | Por unidade **e** por quantidade; todo produto com código interno |
| Preço | Tabela por período como sugestão, editável no orçamento |
| Avisos | Só dentro do sistema |
| Assinatura | Fora do sistema; sem nota fiscal |
| Consulta CNPJ | API pública (ver `arquitetura.md`); CPF só validação local |

## 6. Decisões em aberto

1. **Orçamento reserva estoque?** Proposta atual: não; só o contrato `ativo` segura estoque,
   e o orçamento mostra a disponibilidade no momento. Se o cliente quiser reserva, vira uma
   etapa "reservado" com prazo.
2. **Guardar o PDF assinado?** Proposta: permitir anexar o PDF/foto do contrato assinado ao
   contrato (fica em pasta local, fora do git).
3. **Multa/atraso, caução e cobrança** entram em algum momento? Hoje estão fora.
4. **Logotipo e dados da empresa** do cliente: aguardando o material.
5. **Texto dos contratos**: o cliente já tem modelos em Word/PDF? Eles viram a base dos
   modelos iniciais (e o jurídico dele deve revisar).
6. **Backup**: onde fica a cópia do banco SQLite (pasta de rede, pen drive, nuvem)?
   Precisa de rotina automática.

## 7. Roadmap

| Etapa | Entrega |
| --- | --- |
| 0 | Planejamento e documentos (esta etapa) |
| 1 | Esqueleto: monorepo, API, front, banco e migrations, login, perfis e usuários |
| 2 | Cadastro de produtos (unidade/quantidade, preços, códigos internos) |
| 3 | Cadastro de clientes + consulta de CNPJ + validação de CPF |
| 4 | Orçamentos: itens, disponibilidade, totais e PDF |
| 5 | Modelos de contrato e geração do PDF do contrato |
| 6 | Contratos: status, alocação de estoque, renovação, anexo do assinado |
| 7 | Avisos de vencimento: agendador, sino e painel |
| 8 | Configurações da empresa, auditoria, backup |
| 9 | Empacotamento (instalador/serviço no Windows ou Electron) e homologação com o cliente |
