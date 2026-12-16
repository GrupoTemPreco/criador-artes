import { SEED_LAYOUTS, SEED_LOGOS } from '../src/lib/seed.ts';
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const linhas = [
  '-- Carga inicial (idempotente): bandeiras, logos e os 6 layouts.',
  `insert into artes.bandeiras (id, nome, instagram) values ('tempreco', 'Drogarias Tempreço', '@drogariastempreco'), ('ultra', 'Ultra Popular', '@ultrapopular.rio') on conflict (id) do nothing;`,
  ...SEED_LOGOS.map((l) => `insert into artes.logos (bandeira_id, nome, url, fundo) select ${q(l.bandeira_id)}, ${q(l.nome)}, ${q(l.url)}, ${q(l.fundo)} where not exists (select 1 from artes.logos where url = ${q(l.url)});`),
  ...SEED_LAYOUTS.map((l) => `insert into artes.layouts (slug, nome, tema, bandeira_id, fundo_url, max_produtos, config) values (${q(l.slug)}, ${q(l.nome)}, ${q(l.tema)}, ${q(l.bandeira_id)}, ${q('/layouts/' + l.slug + '.png')}, ${l.max_produtos}, ${q(JSON.stringify(l.config))}::jsonb) on conflict (slug) do nothing;`),
];
console.log(linhas.join('\n'));
