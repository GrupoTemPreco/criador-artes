import type { Bandeira, GuiasArte, Layout, Marca, Rect, Zona } from './types.ts';

type SemMarca = { fundo: string; logo: Rect; instagram: (Rect & { cor: string }) | null };

/** Layouts que vieram com a logo dentro da arte: fundo sem logo e sem @, e onde eles ficavam. */
const SEM_MARCA: Record<string, SemMarca> = Object.fromEntries(
  (
    [
      ['dia-bebe-ultra', { x: 300, y: 1308, w: 300, h: 74 }, null],
      ['festival-bebe-tempreco', { x: 217, y: 1438, w: 466, h: 120 }, { x: 260, y: 602, w: 380, h: 70, cor: '#009dfa' }],
      ['oferta-dia-tempreco', { x: 190, y: 1426, w: 520, h: 132 }, { x: 280, y: 414, w: 310, h: 60, cor: '#fd0710' }],
      ['oferta-especial-ultra', { x: 230, y: 45, w: 440, h: 166 }, { x: 300, y: 578, w: 300, h: 62, cor: '#ff030e' }],
      ['quarta-idoso-tempreco', { x: 275, y: 1492, w: 350, h: 90 }, { x: 260, y: 556, w: 380, h: 70, cor: '#0c115c' }],
      ['quarta-idoso-ultra', { x: 275, y: 1492, w: 350, h: 90 }, { x: 260, y: 556, w: 380, h: 70, cor: '#f30d16' }],
    ] as [string, Rect, SemMarca['instagram']][]
  ).map(([slug, logo, instagram]) => [`/layouts/${slug}.png`, { fundo: `/layouts/sem-marca/${slug}.jpg`, logo, instagram }]),
);

/** O fundo tem a logo antiga colada nele e não há versão limpa: a nova ficaria junto com a antiga. */
export function logoPresaNoFundo(layout: Layout) {
  return !!layout.bandeira_id && !SEM_MARCA[layout.fundo_url] && !layout.config.logo;
}

/** Posição de partida da logo (e do @) ao trocar a bandeira de um layout. */
export function marcaPadrao(layout: Layout, bandeira: Bandeira): Marca {
  const limpo = SEM_MARCA[layout.fundo_url];
  let logo: Rect;
  if (limpo) logo = limpo.logo;
  else if (layout.config.logo) {
    // caixa larga demais faz uma logo comprida estourar a moldura: limita a largura, sem sair do centro
    const { x, y, w, h } = layout.config.logo;
    const larg = Math.min(w, layout.largura * 0.6);
    logo = { x: x + (w - larg) / 2, y, w: larg, h };
  } else logo = { x: layout.largura * 0.3, y: layout.altura * 0.91, w: layout.largura * 0.4, h: layout.altura * 0.06 };
  return {
    bandeira_id: bandeira.id,
    logoId: 'auto',
    logo,
    instagram: limpo?.instagram && bandeira.instagram ? { ...limpo.instagram, texto: bandeira.instagram } : null,
  };
}

/** Layout como deve ser desenhado para uma arte com a bandeira trocada. O layout salvo não muda. */
export function aplicarMarca(layout: Layout, marca: Marca | null | undefined): Layout {
  if (!marca) return layout;
  return {
    ...layout,
    bandeira_id: marca.bandeira_id,
    fundo_url: SEM_MARCA[layout.fundo_url]?.fundo ?? layout.fundo_url,
    config: { ...layout.config, logo: { ...marca.logo, logoId: marca.logoId }, instagram: marca.instagram },
  };
}

/** Layout com as guias próprias de uma arte (null numa quantidade = montagem automática). */
export function aplicarGuias(layout: Layout, guias: Record<string, Zona[] | null> | null | undefined): Layout {
  if (!guias || !Object.keys(guias).length) return layout;
  const zonas = { ...(layout.config.zonas ?? {}) };
  for (const [n, z] of Object.entries(guias)) {
    if (z) zonas[n] = z;
    else delete zonas[n];
  }
  return { ...layout, config: { ...layout.config, zonas } };
}

/** Guias que uma arte com n produtos está usando neste layout (para gravar junto com ela). */
export function guiasEmUso(layout: Layout, n: number): GuiasArte {
  return { zonas: layout.config.zonas?.[String(n)] ?? null };
}

const chaveNome = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Layout de mesmo nome na outra bandeira (ex.: Quarta do Idoso Tempreço -> Ultra). */
export function layoutEquivalente(layout: Layout, bandeiraId: string, layouts: Layout[]) {
  return layouts.find((l) => l.ativo && l.bandeira_id === bandeiraId && chaveNome(l.nome) === chaveNome(layout.nome)) ?? null;
}
