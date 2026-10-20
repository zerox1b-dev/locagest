# Roadmap da versão 2.0 (planejamento)

Anotações de 2026-10-20. **Nada aqui está implementado nem será começado na 1.x**: é só o registro do que o usuário planeja para a 2.0, para discutir depois.

## Banco de dados na nuvem (opcional)

Hoje o sistema usa SQLite local (`docs/arquitetura.md` §1.1). Na 2.0, o cliente poderá escolher onde ficam os dados.

### Como o usuário enxerga

- **Não é obrigatório.** Quem quiser continua com o banco local, como na 1.x.
- Logo depois de liberar a chave de acesso (primeiro acesso, antes do restante da configuração), aparece a escolha: **banco de dados local** ou **banco de dados em nuvem**.
- No caso da nuvem, a pessoa informa a conexão de um serviço de banco: ou o endereço de conexão do banco (como se passa hoje um endereço), ou uma integração direta com o **Supabase**, com um link que dá ao programa o acesso de que precisa.

### Primeira versão da integração

- **Só os dados do banco** (tabelas); por enquanto fica de fora mover os arquivos (PDFs, fotos, logotipo, anexos) para a nuvem.
- **Somente Postgres** no começo. Outros bancos podem vir depois.
- No código: uma camada de acesso a dados **genérica** (um ORM), pensada primeiro para Postgres e aberta a outros bancos depois. Isso já é coerente com as regras atuais:
  toda regra de negócio na camada de serviço, todo acesso a dados por repositórios, sem SQL específico de SQLite fora da camada de dados, valores em centavos e datas em ISO 8601.

### Pontos para discutir quando chegar a hora

- Migrations: hoje são versionadas para SQLite; precisariam existir também para Postgres (um conjunto por dialeto, ou geração a partir de um esquema único).
- Armazenamento dos arquivos (`ArmazenamentoEmDisco` já fica atrás de uma interface): continuar em disco local, ou também na nuvem (por exemplo, o armazenamento do Supabase).
- Vários computadores usando o mesmo banco na nuvem: hoje "um só computador por vez abre o mesmo banco"; a 2.0 muda isso e traz conflitos de edição, sessões e a licença por computador.
- Segurança da conexão: onde guardar a credencial do banco na nuvem (nunca em texto no repositório), e dados pessoais (LGPD) fora do computador do cliente.
- Backup automático e restauração com banco na nuvem (o backup atual copia o arquivo SQLite).
- Migração de quem já usa banco local para a nuvem (e o caminho de volta).
- Recuperação de senha, licença e atualização: como ficam com o banco fora do computador.
