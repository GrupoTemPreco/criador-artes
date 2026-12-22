-- Layout sem bandeira e guias gravadas em cada arte. Idempotente.
alter table artes.layouts alter column bandeira_id drop not null;
alter table artes.criativos add column if not exists guias jsonb;
-- artes já salvas ficam com as guias de hoje: mudar o layout depois não mexe nelas
update artes.criativos c
set guias = jsonb_build_object('zonas', l.config -> 'zonas' -> (jsonb_array_length(c.itens))::text)
from artes.layouts l
where l.id = c.layout_id and c.guias is null;
