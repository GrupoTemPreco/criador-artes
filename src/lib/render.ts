import { celulas, formatarPreco, trechos } from './formato.ts';
import { ajusteZero, normalizarAjuste, type Desloc, type ItemArte, type Layout, type LayoutConfig, type Parte, type Rect } from './types.ts';

const cache = new Map<string, Promise<HTMLImageElement>>();

export function carregarImagem(url: string): Promise<HTMLImageElement> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      if (!url.startsWith('blob:') && !url.startsWith('data:')) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => {
        cache.delete(url);
        reject(new Error('Não consegui abrir a imagem: ' + url));
      };
      img.src = url;
    });
    cache.set(url, p);
  }
  return p;
}

let fontesProntas: Promise<unknown> | null = null;
export function carregarFontes() {
  if (!fontesProntas) {
    const pedidos: Promise<unknown>[] = [];
    for (const f of ['Montserrat', 'Poppins'])
      for (const w of [400, 500, 600, 700, 800]) pedidos.push(document.fonts.load(`${w} 20px "${f}"`));
    fontesProntas = Promise.all(pedidos);
  }
  return fontesProntas;
}

/** Caixas de cada parte de cada produto, para clicar e arrastar. */
export type Caixas = Partial<Record<Parte, Rect>>[];

export type DadosRender = {
  layout: Layout;
  fundo: HTMLImageElement;
  fotos: Map<string, HTMLImageElement>;
  itens: ItemArte[];
  validade: string;
  logo?: HTMLImageElement | null;
  selecionado?: { item: number; parte: Parte } | null;
  /** Mostra as áreas sugeridas (Produto, Nome, Descrição, Preço) por baixo do que foi movido. */
  mostrarGuias?: boolean;
  /** Linhas de alinhamento que aparecem enquanto arrasta. */
  linhas?: Linhas | null;
};

export type Linhas = { x: number[]; y: number[] };

/** Duas passadas: primeiro todas as fotos, depois textos e preços (assim um preço nunca fica embaixo da foto vizinha). */
let camada: 'fotos' | 'textos' | 'medir' = 'textos';

function fonte(peso: number, tam: number, familia: string) {
  return `${peso} ${Math.round(tam * 10) / 10}px "${familia}"`;
}

function quebrar(ctx: CanvasRenderingContext2D, texto: string, larg: number): string[] {
  const linhas: string[] = [];
  for (const par of texto.split('\n')) {
    let atual = '';
    for (const palavra of par.split(/\s+/).filter(Boolean)) {
      const teste = atual ? atual + ' ' + palavra : palavra;
      if (ctx.measureText(teste).width <= larg || !atual) atual = teste;
      else {
        linhas.push(atual);
        atual = palavra;
      }
    }
    if (atual) linhas.push(atual);
  }
  return linhas;
}

type Medida = { linhas: string[]; tam: number; altura: number; largura: number };

/** Quebra o texto e reduz a fonte até caber em maxLinhas. */
function medir(
  ctx: CanvasRenderingContext2D, texto: string, larg: number, tam: number, peso: number, familia: string, maxLinhas: number, entre = 1.15,
): Medida {
  let t = tam;
  for (;;) {
    ctx.font = fonte(peso, t, familia);
    const linhas = quebrar(ctx, texto, larg);
    if (linhas.length <= maxLinhas || t < tam * 0.55) {
      const largura = Math.max(0, ...linhas.map((l) => ctx.measureText(l).width));
      return { linhas, tam: t, altura: linhas.length * t * entre, largura };
    }
    t *= 0.92;
  }
}

type EstiloBloco = { peso: number; familia: string; cor: string; alinhar: 'left' | 'center' | 'right'; entre?: number };

/** Desenha um bloco de texto já medido, com deslocamento e escala. (x = esquerda, centro ou direita conforme alinhar) */
function bloco(ctx: CanvasRenderingContext2D, m: Medida, x: number, y: number, e: EstiloBloco, d: Desloc): Rect | undefined {
  if (!m.linhas.length) return undefined;
  const tam = m.tam * d.s;
  const entre = (e.entre ?? 1.15) * tam;
  const px = x + d.dx;
  const py = y + d.dy;
  ctx.font = fonte(e.peso, tam, e.familia);
  ctx.fillStyle = e.cor;
  ctx.textAlign = e.alinhar;
  ctx.textBaseline = 'top';
  if (camada === 'textos') m.linhas.forEach((l, i) => ctx.fillText(l, px, py + i * entre));
  const w = m.largura * d.s;
  const left = e.alinhar === 'left' ? px : e.alinhar === 'center' ? px - w / 2 : px - w;
  return { x: left, y: py, w, h: m.linhas.length * entre };
}

/** Escreve texto com **negrito** centralizado na caixa, com rotação opcional. */
function textoRico(ctx: CanvasRenderingContext2D, texto: string, caixa: Rect, tam: number, cor: string, rotacao = 0) {
  const familia = 'Montserrat';
  ctx.save();
  ctx.translate(caixa.x + caixa.w / 2, caixa.y + caixa.h / 2);
  if (rotacao) ctx.rotate((rotacao * Math.PI) / 180);
  ctx.fillStyle = cor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  type Palavra = { t: string; b: boolean };
  const linhas: Palavra[][] = [];
  for (const par of texto.split('\n')) {
    const palavras: Palavra[] = [];
    for (const tr of trechos(par))
      for (const p of tr.texto.split(/(\s+)/)) if (p) palavras.push({ t: p, b: tr.negrito });
    let atual: Palavra[] = [];
    let larg = 0;
    for (const p of palavras) {
      ctx.font = fonte(p.b ? 700 : 400, tam, familia);
      const w = ctx.measureText(p.t).width;
      if (larg + w > caixa.w && atual.length && p.t.trim()) {
        linhas.push(atual);
        atual = [];
        larg = 0;
      }
      if (!atual.length && !p.t.trim()) continue;
      atual.push(p);
      larg += w;
    }
    linhas.push(atual);
  }
  const alt = tam * 1.3;
  let y = -((linhas.length - 1) * alt) / 2;
  for (const linha of linhas) {
    const medidas = linha.map((p) => {
      ctx.font = fonte(p.b ? 700 : 400, tam, familia);
      return ctx.measureText(p.t).width;
    });
    let x = -medidas.reduce((a, b) => a + b, 0) / 2;
    linha.forEach((p, i) => {
      ctx.font = fonte(p.b ? 700 : 400, tam, familia);
      ctx.fillText(p.t, x, y);
      x += medidas[i];
    });
    y += alt;
  }
  ctx.restore();
}

function etiqueta(ctx: CanvasRenderingContext2D, r: Rect, cor: string, dobra: string) {
  const c = r.h * 0.3;
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(r.x, r.y);
  ctx.lineTo(r.x + r.w - c, r.y);
  ctx.lineTo(r.x + r.w, r.y + c);
  ctx.lineTo(r.x + r.w, r.y + r.h);
  ctx.lineTo(r.x, r.y + r.h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dobra;
  ctx.beginPath();
  ctx.moveTo(r.x + r.w - c, r.y);
  ctx.lineTo(r.x + r.w - c, r.y + c);
  ctx.lineTo(r.x + r.w, r.y + c);
  ctx.closePath();
  ctx.fill();
}

/** Etiqueta de preço completa. base = posição/tamanho padrão; d = ajuste do usuário. */
function preco(ctx: CanvasRenderingContext2D, base: Rect, d: Desloc, item: ItemArte, k: number, grande: boolean, cfg: LayoutConfig): Rect {
  const r = { x: base.x + d.dx, y: base.y + d.dy, w: base.w * d.s, h: base.h * d.s };
  const kk = k * d.s;
  if (camada !== 'textos') return r;
  etiqueta(ctx, r, cfg.precoCor, cfg.precoDobraCor);
  const de = formatarPreco(item.precoDe);
  const por = formatarPreco(item.precoPor) || 'R$ 0,00';
  const padX = r.w * 0.06;
  const largUtil = r.w - padX * 2 - r.h * 0.1;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const tamTopo = (grande ? 30 : 13) * kk;
  const yTopo = r.y + r.h * 0.28;
  if (de) {
    ctx.font = fonte(600, tamTopo, 'Montserrat');
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(de, r.x + padX, yTopo);
    const w = ctx.measureText(de).width;
    ctx.fillRect(r.x + padX, yTopo - tamTopo * 0.35, w, Math.max(1, tamTopo * 0.09));
  } else {
    ctx.font = fonte(800, tamTopo, 'Montserrat');
    ctx.fillStyle = '#ffe600';
    ctx.fillText('Por apenas:', r.x + padX, yTopo);
  }
  let tam = (grande ? 84 : 30) * kk;
  ctx.font = fonte(800, tam, 'Montserrat');
  while (ctx.measureText(por).width > largUtil && tam > 8) {
    tam *= 0.94;
    ctx.font = fonte(800, tam, 'Montserrat');
  }
  ctx.fillStyle = '#ffffff';
  const yPor = r.y + r.h * (grande ? 0.74 : 0.73);
  ctx.fillText(por, r.x + padX, yPor);
  const wPor = ctx.measureText(por).width;
  ctx.font = fonte(500, (grande ? 26 : 9.5) * kk, 'Montserrat');
  ctx.textAlign = 'right';
  ctx.fillText('cada', r.x + padX + wPor, yPor + (grande ? 30 : 11) * kk);
  ctx.textAlign = 'left';
  return r;
}

function foto(ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, caixa: Rect, d: Desloc): Rect {
  const c = { x: caixa.x + d.dx, y: caixa.y + d.dy, w: caixa.w, h: caixa.h };
  if (!img) {
    if (camada === 'fotos') {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(c.x, c.y, c.w, c.h);
    }
    return c;
  }
  const s = Math.min(c.w / img.naturalWidth, c.h / img.naturalHeight) * d.s;
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  const r = { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
  if (camada === 'fotos') ctx.drawImage(img, r.x, r.y, r.w, r.h);
  return r;
}

function contorno(ctx: CanvasRenderingContext2D, r: Rect) {
  ctx.save();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(r.x - 5, r.y - 5, r.w + 10, r.h + 10);
  ctx.restore();
}

type Partes = Partial<Record<Parte, Rect>>;

/** Produto sozinho na arte: nome no topo, foto grande, etiqueta grande no canto. */
function umProduto(ctx: CanvasRenderingContext2D, cfg: LayoutConfig, cel: Rect, item: ItemArte, img: HTMLImageElement | undefined): Partes {
  const aj = normalizarAjuste(item.ajuste);
  const k = cel.w / 820;
  const larg = cel.w * 0.92;
  const cx = cel.x + cel.w / 2;
  const fam = cfg.nome.fonte;
  const nomeTxt = cfg.nome.maiusculo ? item.nome.toUpperCase() : item.nome;
  const y0 = cel.y + 30 * k;
  const mNome = medir(ctx, nomeTxt, larg, 46 * k, 700, fam, 2);
  const mDesc = medir(ctx, item.descricao, larg, 42 * k, 400, fam, 2);
  const yDesc = y0 + mNome.altura + 4 * k;
  const topoFoto = yDesc + mDesc.altura + 36 * k;
  const out: Partes = {};
  out.foto = foto(ctx, img, { x: cel.x, y: topoFoto, w: cel.w * 0.8, h: cel.y + cel.h - topoFoto - 20 * k }, aj.foto);
  out.nome = bloco(ctx, mNome, cx, y0, { peso: 700, familia: fam, cor: cfg.nome.cor, alinhar: 'center' }, aj.nome);
  out.descricao = bloco(ctx, mDesc, cx, yDesc, { peso: 400, familia: fam, cor: cfg.descricaoCor, alinhar: 'center' }, aj.descricao);
  const tag = { x: cel.x + cel.w - 380 * k, y: cel.y + cel.h - 200 * k, w: 380 * k, h: 190 * k };
  out.preco = preco(ctx, tag, aj.preco, item, k, true, cfg);
  if (item.observacao) {
    const mObs = medir(ctx, item.observacao, cel.w * 0.6, 20 * k, 500, 'Montserrat', 2);
    out.obs = bloco(ctx, mObs, tag.x + tag.w, tag.y + tag.h + 8 * k, { peso: 500, familia: 'Montserrat', cor: cfg.descricaoCor, alinhar: 'right' }, aj.obs);
  }
  return out;
}

/** Produto numa grade. Foto larga (fralda, pacote): texto embaixo. Foto alta ou quadrada: texto ao lado. */
function produtoNaGrade(
  ctx: CanvasRenderingContext2D, cfg: LayoutConfig, celula: Rect, n: number, item: ItemArte, img: HTMLImageElement | undefined,
): Partes {
  const aj = normalizarAjuste(item.ajuste);
  let cel = celula;
  if (n === 2) {
    // lado a lado: cartão com a proporção da grade de 4, centralizado na coluna
    const h = Math.min(cel.h, cel.w * 0.95);
    cel = { ...cel, y: cel.y + (cel.h - h) / 2, h };
  }
  const k = Math.min(cel.w / 410, cel.h / 300);
  const pad = cel.w * 0.035;
  const fam = cfg.nome.fonte;
  const nomeTxt = cfg.nome.maiusculo ? item.nome.toUpperCase() : item.nome;
  const tagH = 72 * k;
  const gap = 12 * k;
  const larga = !!img && img.naturalWidth / img.naturalHeight > 1.3;
  const out: Partes = {};
  let tag: Rect;

  if (larga) {
    // foto em cima ocupando a largura; nome à esquerda e preço à direita, embaixo
    const caixaFoto = { x: cel.x + pad, y: cel.y + pad, w: cel.w - 2 * pad, h: (cel.h - 2 * pad) * 0.5 };
    const yBaixo = caixaFoto.y + caixaFoto.h + gap;
    const tagW = Math.min((cel.w - 2 * pad) * 0.48, 175 * k);
    const largTexto = cel.w - 2 * pad - tagW - gap;
    const x = cel.x + pad;
    tag = { x: cel.x + cel.w - pad - tagW, y: yBaixo, w: tagW, h: tagH };
    const mNome = medir(ctx, nomeTxt, largTexto, 15 * k, 800, fam, 3, 1.12);
    const mDesc = medir(ctx, item.descricao, largTexto, 14 * k, 400, fam, 2);
    out.foto = foto(ctx, img, caixaFoto, aj.foto);
    out.nome = bloco(ctx, mNome, x, yBaixo, { peso: 800, familia: fam, cor: cfg.nome.cor, alinhar: 'left', entre: 1.12 }, aj.nome);
    out.descricao = bloco(ctx, mDesc, x, yBaixo + mNome.altura, { peso: 400, familia: fam, cor: cfg.descricaoCor, alinhar: 'left' }, aj.descricao);
  } else {
    const largFoto = cel.w * 0.44;
    const caixaFoto = { x: cel.x + pad, y: cel.y + pad, w: largFoto, h: cel.h - pad * 2 };
    const x = cel.x + pad + largFoto + cel.w * 0.04;
    const largTexto = Math.min(cel.x + cel.w - pad - x, 175 * k);
    const mNome = medir(ctx, nomeTxt, largTexto, 15 * k, 800, fam, 3, 1.12);
    const mDesc = medir(ctx, item.descricao, largTexto, 14 * k, 400, fam, 2);
    const altObs = item.observacao ? 16 * k : 0;
    const total = mNome.altura + mDesc.altura + gap + tagH + altObs;
    const y = cel.y + (cel.h - total) / 2;
    tag = { x, y: y + mNome.altura + mDesc.altura + gap, w: largTexto, h: tagH };
    out.foto = foto(ctx, img, caixaFoto, aj.foto);
    out.nome = bloco(ctx, mNome, x, y, { peso: 800, familia: fam, cor: cfg.nome.cor, alinhar: 'left', entre: 1.12 }, aj.nome);
    out.descricao = bloco(ctx, mDesc, x, y + mNome.altura, { peso: 400, familia: fam, cor: cfg.descricaoCor, alinhar: 'left' }, aj.descricao);
  }
  out.preco = preco(ctx, tag, aj.preco, item, k, false, cfg);
  if (item.observacao) {
    const mObs = medir(ctx, item.observacao, tag.w * 1.3, 11.5 * k, 500, 'Montserrat', 2);
    out.obs = bloco(ctx, mObs, tag.x, tag.y + tag.h + 4 * k, { peso: 500, familia: 'Montserrat', cor: cfg.descricaoCor, alinhar: 'left' }, aj.obs);
  }
  return out;
}

/** Desenha a arte no canvas (no tamanho do layout × escala). Retorna as caixas de cada parte para arrastar. */
export function desenharArte(canvas: HTMLCanvasElement, d: DadosRender, escalaSaida = 1): Caixas {
  const { layout, fundo } = d;
  const cfg = layout.config;
  const w = Math.round(layout.largura * escalaSaida);
  const h = Math.round(layout.altura * escalaSaida);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(escalaSaida, 0, 0, escalaSaida, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fundo, 0, 0, layout.largura, layout.altura);

  if (cfg.logo && d.logo) {
    const l = cfg.logo;
    const s = Math.min(l.w / d.logo.naturalWidth, l.h / d.logo.naturalHeight);
    const lw = d.logo.naturalWidth * s;
    const lh = d.logo.naturalHeight * s;
    ctx.drawImage(d.logo, l.x + (l.w - lw) / 2, l.y + (l.h - lh) / 2, lw, lh);
  }

  if (cfg.validade && d.validade.trim()) {
    const v = cfg.validade;
    textoRico(ctx, d.validade, v, v.tamanho, v.cor, v.rotacao ?? 0);
  }

  const n = d.itens.length;
  const cels = celulas(cfg.area, n);
  const passada = () =>
    d.itens.map((item, i) => {
      const img = item.fotoUrl ? d.fotos.get(item.fotoUrl) : undefined;
      return n === 1 ? umProduto(ctx, cfg, cels[i], item, img) : produtoNaGrade(ctx, cfg, cels[i], n, item, img);
    });
  camada = 'fotos';
  passada();
  camada = 'textos';
  const caixas: Caixas = passada();

  if (d.mostrarGuias) {
    camada = 'medir';
    const originais = d.itens;
    d.itens = originais.map((i) => ({ ...i, ajuste: ajusteZero() }));
    const padrao = passada();
    d.itens = originais;
    camada = 'textos';
    desenharGuias(ctx, padrao);
  }
  if (d.linhas) desenharLinhas(ctx, d.linhas, layout.largura, layout.altura);

  if (d.selecionado) {
    const r = caixas[d.selecionado.item]?.[d.selecionado.parte];
    if (r) contorno(ctx, r);
  }
  return caixas;
}

const COR_GUIA: Record<Parte, string> = {
  foto: '#0ea5e9', nome: '#a855f7', descricao: '#8b5cf6', preco: '#f97316', obs: '#64748b',
};
const ROTULO_GUIA: Record<Parte, string> = { foto: 'Produto', nome: 'Nome', descricao: 'Descrição', preco: 'Preço', obs: 'Obs.' };

/** Caixas tracejadas com o nome de cada área no lugar sugerido. */
function desenharGuias(ctx: CanvasRenderingContext2D, caixas: Caixas) {
  ctx.save();
  for (const c of caixas) {
    for (const parte of ['foto', 'nome', 'descricao', 'preco', 'obs'] as Parte[]) {
      const r = c[parte];
      if (!r) continue;
      const cor = COR_GUIA[parte];
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = cor;
      ctx.fillStyle = cor + '14';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.setLineDash([]);
      const rotulo = ROTULO_GUIA[parte];
      ctx.font = '600 11px Arial';
      const w = ctx.measureText(rotulo).width + 8;
      ctx.fillStyle = cor;
      ctx.fillRect(r.x, r.y - 15, w, 15);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(rotulo, r.x + 4, r.y - 7.5);
    }
  }
  ctx.restore();
}

/** Linhas de alinhamento (estilo Canva) enquanto arrasta. */
function desenharLinhas(ctx: CanvasRenderingContext2D, l: Linhas, largura: number, altura: number) {
  ctx.save();
  ctx.strokeStyle = '#ec4899';
  ctx.lineWidth = 1.5;
  for (const x of l.x) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, altura);
    ctx.stroke();
  }
  for (const y of l.y) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(largura, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Luminância média (0-1) do fundo dentro de um retângulo: decide logo clara ou escura. */
export function luminancia(fundo: HTMLImageElement, r: Rect, largura: number, altura: number): number {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const sx = fundo.naturalWidth / largura;
  const sy = fundo.naturalHeight / altura;
  ctx.drawImage(fundo, r.x * sx, r.y * sy, r.w * sx, r.h * sy, 0, 0, 32, 32);
  const px = ctx.getImageData(0, 0, 32, 32).data;
  let soma = 0;
  for (let i = 0; i < px.length; i += 4) soma += (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
  return soma / (px.length / 4);
}
