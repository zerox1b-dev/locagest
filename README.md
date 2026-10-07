# LocaGest

Sistema interno de **gestão de locação**: cadastra produtos e clientes (CPF ou CNPJ, com consulta
automática do CNPJ), emite orçamentos e contratos em PDF a partir de modelos, e avisa quando os
contratos estão perto de vencer.

- Roda na rede interna da empresa (sem domínio, sem exposição à internet)
- Só web (React + API Node); se o cliente decidir, instala como serviço do Windows, sem versão desktop
- Feito para escalar: hoje 1 usuário, mas pronto para mais usuários, mais dados e outro banco
- Banco SQLite local; estrutura preparada para migrar para Postgres/Supabase no futuro
- Dois perfis: administrador e usuário
- Orçamento que reserva estoque por 7 dias ao ser aprovado, período pelo calendário (com cálculo automático),
  pasta com o histórico de cada cliente, contrato em passo a passo (modelo, multa/atraso/caução)
  e PDF assinado como anexo opcional (anexar ativa o contrato; há também o botão de ativar)

> Status: **etapa 8 concluída** (login e usuários; produtos; clientes; orçamentos com disponibilidade, aprovação com reserva e PDF; modelos de contrato; contratos com passo a passo, estoque por unidade, PDF assinado, encerramento e renovação; avisos de vencimento; configurações com dados da empresa, aparência, padrões e auditoria; modo claro/escuro). Próxima: etapa 9, homologação com o cliente.

## Como rodar (desenvolvimento)

Precisa de Node 22+ e pnpm.

```bash
pnpm install
pnpm dev
```

O Chromium usado nos PDFs é conferido ao iniciar e baixado sozinho se faltar (uma vez por computador, cerca de
150 MB e internet; enquanto baixa, o PDF usa o Edge ou o Chrome do computador, se houver). Ninguém precisa instalar nada.

Isso sobe a API em `localhost:3333` e o front em `http://localhost:5173`. Para mudar porta ou
pasta de dados, copie `.env.example` para `.env`.

Na primeira execução a API cria o banco em `apps/api/data/` e o **administrador padrão** (login
`admin`), mostrando a senha provisória **uma única vez** no terminal; a troca é obrigatória no
primeiro acesso.

**Os dados persistem.** Desligar e ligar o servidor não apaga nada: o banco existente é reaproveitado e
o administrador padrão não é recriado. A pasta de dados é sempre a mesma, de onde quer que o
comando seja executado (caminhos relativos de `DATA_DIR` partem de `apps/api`), e o terminal mostra
qual é ao iniciar. Para recomeçar do zero de propósito, pare o servidor e apague a pasta `apps/api/data`. Outros comandos: `pnpm test`, `pnpm typecheck`, `pnpm build`.

## Documentos

- [Plano do produto](docs/plano.md): escopo, fluxo, módulos, regras e decisões em aberto
- [Arquitetura e modelo de dados](docs/arquitetura.md): stack, entidades, integrações, roadmap
- [Regras do projeto](CLAUDE.md): commits, banco de dados, LGPD
