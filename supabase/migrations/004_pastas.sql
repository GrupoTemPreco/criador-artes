-- Pastas da galeria (ex.: Festival do Bebê, Dia do Idoso). Idempotente.
create table if not exists artes.pastas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  created_at timestamptz not null default now()
);
alter table artes.criativos add column if not exists pasta_id uuid references artes.pastas(id) on delete set null;
alter table artes.criativos add column if not exists updated_at timestamptz;
create index if not exists criativos_pasta_idx on artes.criativos (pasta_id);

alter table artes.pastas enable row level security;
grant select, insert, update, delete on artes.pastas to authenticated;
drop policy if exists acesso_artes on artes.pastas;
create policy acesso_artes on artes.pastas for all to authenticated
  using (artes.tem_acesso()) with check (artes.tem_acesso());
