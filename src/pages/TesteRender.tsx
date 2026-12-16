import PreviewArte from '../components/PreviewArte.tsx';
import { SEED_LAYOUTS, SEED_LOGOS } from '../lib/seed.ts';
import { ajusteZero, type ItemArte, type Layout, type Logo } from '../lib/types.ts';

/** Só em desenvolvimento (?teste): mostra os layouts com produtos de exemplo, sem banco. */
const FOTOS = ['/teste/p1.png', '/teste/p2.png', '/teste/p3.png', '/teste/p4.png'];
const NOMES: [string, string, string, string][] = [
  ['Sabonete Granado Bebê', '90G', '8,99', '5,99'],
  ['Termômetro Digital G-Tech', 'Branco', '18,99', '12,99'],
  ['Fralda Plenitud Classic com nome bem comprido', 'C/16 Unidades', '', '48,99'],
  ['Vitamina C 1g', 'Vitaxon C C/10 Compr. Eferv.', '', '3,99'],
];
const itens = (n: number): ItemArte[] =>
  NOMES.slice(0, n).map(([nome, descricao, precoDe, precoPor], i) => ({
    chave: String(i), produtoId: null, nome, descricao, precoDe, precoPor, observacao: i === 1 ? 'Limite de 2 por cliente' : '',
    fotoUrl: FOTOS[i], fotoOriginalUrl: null, fotoOrigem: 'sem_fundo', ajuste: ajusteZero(),
  }));
const logos: Logo[] = SEED_LOGOS.map((l, i) => ({ ...l, id: String(i), ativo: true }));

export default function TesteRender() {
  const qtd = Number(new URLSearchParams(location.search).get('qtd') ?? 4);
  return (
    <div className="flex flex-wrap gap-4 p-4">
      {SEED_LAYOUTS.map((s) => {
        const layout: Layout = { ...s, id: s.slug, fundo_url: `/layouts/${s.slug}.png`, largura: 900, altura: 1600, ativo: true };
        const n = s.config.produtosPadrao ?? qtd;
        return <PreviewArte key={s.slug} layout={layout} itens={itens(Math.min(n, qtd))} validade={s.config.validadeModelo.replaceAll('{dia}', 'quarta-feira').replaceAll('{data}', '14/10').replaceAll('{data_completa}', '14/10/2026')} logos={logos} largura={450} />;
      })}
    </div>
  );
}
