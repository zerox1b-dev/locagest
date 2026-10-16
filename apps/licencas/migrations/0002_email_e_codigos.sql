-- E-mail vinculado à licença (o da primeira ativação). Serve para recuperar a senha do administrador.
ALTER TABLE licencas ADD COLUMN email TEXT;

-- Códigos de confirmação enviados por e-mail (recuperação de senha e troca de e-mail).
-- O código em si nunca é guardado, só o hash.
CREATE TABLE codigos (
  id TEXT PRIMARY KEY,
  licenca_id TEXT NOT NULL REFERENCES licencas (id),
  tipo TEXT NOT NULL CHECK (tipo IN ('recuperacao', 'troca_email')),
  codigo_hash TEXT NOT NULL,
  -- Para onde o código foi enviado; na troca de e-mail, é o endereço novo.
  email_destino TEXT NOT NULL,
  expira_em TEXT NOT NULL,
  tentativas INTEGER NOT NULL DEFAULT 0,
  usado INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL
);
CREATE INDEX codigos_licenca ON codigos (licenca_id, tipo, criado_em);
