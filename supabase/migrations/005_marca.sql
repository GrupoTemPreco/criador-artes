-- Troca de bandeira por arte (logo, posição e @ desenhados por cima do layout). Idempotente.
alter table artes.criativos add column if not exists marca jsonb;
