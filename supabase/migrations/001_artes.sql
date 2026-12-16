-- Criador de artes: schema próprio no Bd central.
-- Só cria objetos do schema artes, o bucket "artes" e políticas desse bucket. Idempotente.

create schema if not exists artes;
grant usage on schema artes to authenticated;

-- Acesso: usuário aprovado no Hub que é admin ou tem a permissão marketing/artes.
create or replace function artes.tem_acesso()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from shell.usuarios u
    where u.id = auth.uid()
      and u.status = 'aprovado'
      and (u.is_admin or exists (
        select 1 from shell.permissoes p
        where p.user_id = u.id and p.modulo = 'marketing' and p.item = 'artes'))
  );
$$;
revoke all on function artes.tem_acesso() from public;
grant execute on function artes.tem_acesso() to authenticated;

create table if not exists artes.bandeiras (
  id text primary key,
  nome text not null,
  instagram text,
  created_at timestamptz not null default now()
);

create table if not exists artes.logos (
  id uuid primary key default gen_random_uuid(),
  bandeira_id text not null references artes.bandeiras(id),
  nome text not null,
  url text not null,
  -- em que fundo essa versão funciona: claro (fundo branco/claro) ou escuro (vermelho, azul, verde...)
  fundo text not null default 'claro' check (fundo in ('claro', 'escuro')),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists artes.layouts (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  nome text not null,
  tema text,
  bandeira_id text not null references artes.bandeiras(id),
  fundo_url text not null,
  largura int not null default 900,
  altura int not null default 1600,
  max_produtos int not null default 4 check (max_produtos between 1 and 6),
  config jsonb not null default '{}'::jsonb,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists artes.produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  foto_original_url text,
  foto_url text,
  foto_origem text not null default 'original' check (foto_origem in ('original', 'sem_fundo', 'ia')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists artes.criativos (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid references artes.layouts(id) on delete set null,
  lote uuid,
  itens jsonb not null default '[]'::jsonb,
  validade text,
  imagem_url text,
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists criativos_created_idx on artes.criativos (created_at desc);

create table if not exists artes.uso_ia (
  id bigint generated always as identity primary key,
  tipo text not null,
  modelo text,
  custo_estimado_usd numeric(10, 4),
  usuario uuid default auth.uid(),
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['bandeiras','logos','layouts','produtos','criativos','uso_ia'] loop
    execute format('alter table artes.%I enable row level security', t);
    execute format('grant select, insert, update, delete on artes.%I to authenticated', t);
    execute format('drop policy if exists acesso_artes on artes.%I', t);
    execute format('create policy acesso_artes on artes.%I for all to authenticated using (artes.tem_acesso()) with check (artes.tem_acesso())', t);
  end loop;
end $$;
grant usage on sequence artes.uso_ia_id_seq to authenticated;

-- Bucket público para leitura (as artes e fotos precisam abrir no canvas); escrita só com acesso.
insert into storage.buckets (id, name, public)
values ('artes', 'artes', true)
on conflict (id) do nothing;

drop policy if exists artes_insert on storage.objects;
drop policy if exists artes_update on storage.objects;
drop policy if exists artes_delete on storage.objects;
create policy artes_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'artes' and artes.tem_acesso());
create policy artes_update on storage.objects for update to authenticated
  using (bucket_id = 'artes' and artes.tem_acesso());
create policy artes_delete on storage.objects for delete to authenticated
  using (bucket_id = 'artes' and artes.tem_acesso());
