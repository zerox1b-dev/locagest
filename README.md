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

> Status: **etapa 2 concluída** (esqueleto, login e usuários; produtos com unidades, estoque por quantidade, preços e foto). Próxima: etapa 3, clientes.

## Como rodar (desenvolvimento)

Precisa de Node 22+ e pnpm.

```bash
pnpm install
pnpm dev
```

Isso sobe a API em `localhost:3333` e o front em `http://localhost:5173`. Para mudar porta ou
pasta de dados, copie `.env.example` para `.env`.

Na primeira execução a API cria o banco em `apps/api/data/` e o **administrador padrão** (login
`admin`), mostrando a senha provisória **uma única vez** no terminal; a troca é obrigatória no
primeiro acesso. Outros comandos: `pnpm test`, `pnpm typecheck`, `pnpm build`.

## Documentos

- [Plano do produto](docs/plano.md): escopo, fluxo, módulos, regras e decisões em aberto
- [Arquitetura e modelo de dados](docs/arquitetura.md): stack, entidades, integrações, roadmap
- [Regras do projeto](CLAUDE.md): commits, banco de dados, LGPD
