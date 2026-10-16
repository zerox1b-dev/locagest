-- Licenças emitidas. A chave em si nunca é guardada, só o hash (SHA-256) dela.
CREATE TABLE licencas (
  id TEXT PRIMARY KEY,
  chave_hash TEXT NOT NULL UNIQUE,
  cliente TEXT NOT NULL,
  max_maquinas INTEGER NOT NULL DEFAULT 5 CHECK (max_maquinas > 0),
  status TEXT NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'revogada')),
  criada_em TEXT NOT NULL
);

-- Computadores vinculados a cada licença. `maquina` é um hash do identificador do Windows, nunca o valor cru.
CREATE TABLE ativacoes (
  id TEXT PRIMARY KEY,
  licenca_id TEXT NOT NULL REFERENCES licencas (id),
  maquina TEXT NOT NULL,
  nome TEXT NOT NULL,
  ativada_em TEXT NOT NULL,
  UNIQUE (licenca_id, maquina)
);

-- Limite de tentativas por endereço (janela de 1 hora), contra tentativa de adivinhar chaves.
CREATE TABLE tentativas (
  ip TEXT NOT NULL,
  janela INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (ip, janela)
);
