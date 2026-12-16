-- Upload com upsert exige leitura no bucket (aplicado em 16/12/2026).
drop policy if exists artes_select on storage.objects;
create policy artes_select on storage.objects for select to authenticated
  using (bucket_id = 'artes' and artes.tem_acesso());
