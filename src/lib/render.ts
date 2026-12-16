import { celulas, formatarPreco, trechos } from './formato.ts';
import type { ItemArte, Layout, Rect } from './types.ts';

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
      for (const w of [400, 600, 700, 800]) pedidos.push(document.fonts.load(`${w} 20px "${f}"`));
    fontesProntas = Promise.all(pedidos);
  }
  return fontesProntas;
}

export type Caixas = { foto: Rect | null; texto: Rect | null }[];

export type DadosRender = {
  layout: Layout;
  fundo: HTMLImageElement;
  fotos: Map<string, HTMLImageElement>;
  itens: ItemArte[];
  validade: string;
  logo?: HTMLImageElement | null;
  selecionado?: { item: number; parte: 'foto' | 'texto' } | null;
};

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
    linhas.push(atual);
  }
  return linhas;
}

/** Texto com tamanho reduzido até caber em maxLinhas. */
function ajustarTexto(
  ctx: CanvasRenderingContext2D, texto: string, larg: number, tam: number, peso: number, familia: string, maxLinhas: number,
) {
  let t = tam;
  for (;;) {
    ctx.font = fonte(peso, t, familia);
    const linhas = quebrar(ctx, texto, larg);
    if (linhas.length <= maxLinhas || t < tam * 0.55) return { linhas, tam: t };
    t *= 0.92;
  }
}

/** Escreve texto com **negrito** centralizado na caixa, com rotação opcional. */
function textoRico(ctx: CanvasRenderingContext2D, texto: string, caixa: Rect, tam: number, cor: string, rotacao = 0) {
  const familia = 'Montserrat';
  ctx.save();
  ctx.translate(caixa.x + caixa.w / 2, caixa.y + caixa.h / 2);
  if (rotacao) ctx.rotate((rotacao * Math.PI) / 180);
  ctx.fillStyle = cor;
  ctx.textBaseline = 'middle';
  // quebra por palavras, mantendo o estilo de cada palavra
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

function etiqueta(
  ctx: CanvasRenderingContext2D, r: Rect, cor: string, dobra: string,
) {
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

/** Escreve o preço dentro da etiqueta. Retorna nada; o texto encolhe para caber. */
function precoNaEtiqueta(ctx: CanvasRenderingContext2D, r: Rect, item: ItemArte, k: number, grande: boolean) {
  const de = formatarPreco(item.precoDe);
  const por = formatarPreco(item.precoPor) || 'R$ 0,00';
  const padX = r.w * 0.06;
  const largUtil = r.w - padX * 2 - r.h * 0.1;
  ctx.textBaseline = 'alphabetic';
  // linha de cima: "de" riscado ou "Por apenas:"
  const tamTopo = (grande ? 30 : 13) * k;
  const yTopo = r.y + r.h * 0.28;
  if (de) {
    ctx.font = fonte(600, tamTopo, 'Montserrat');
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'left';
    ctx.fillText(de, r.x + padX, yTopo);
    const w = ctx.measureText(de).width;
    ctx.fillRect(r.x + padX, yTopo - tamTopo * 0.35, w, Math.max(1, tamTopo * 0.09));
  } else {
    ctx.font = fonte(800, tamTopo, 'Montserrat');
    ctx.fillStyle = '#ffe600';
    ctx.textAlign = 'left';
    ctx.fillText('Por apenas:', r.x + padX, yTopo);
  }
  // preço principal
  let tam = (grande ? 84 : 30) * k;
  ctx.font = fonte(800, tam, 'Montserrat');
  while (ctx.measureText(por).width > largUtil && tam > 8) {
    tam *= 0.94;
    ctx.font = fonte(800, tam, 'Montserrat');
  }
  ctx.fillStyle = '#ffffff';
  const yPor = r.y + r.h * (grande ? 0.74 : 0.73);
  ctx.fillText(por, r.x + padX, yPor);
  const wPor = ctx.measureText(por).width;
  ctx.font = fonte(500, (grande ? 26 : 9.5) * k, 'Montserrat');
  ctx.textAlign = 'right';
  ctx.fillText('cada', r.x + padX + wPor, yPor + (grande ? 30 : 11) * k);
  ctx.textAlign = 'left';
}

function desenharFoto(
  ctx: CanvasRenderingContext2D, img: HTMLImageElement | undefined, caixa: Rect, escala: number,
): Rect {
  if (!img) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(caixa.x, caixa.y, caixa.w, caixa.h);
    return caixa;
  }
  const s = Math.min(caixa.w / img.naturalWidth, caixa.h / img.naturalHeight) * escala;
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  const r = { x: caixa.x + (caixa.w - w) / 2, y: caixa.y + (caixa.h - h) / 2, w, h };
  ctx.drawImage(img, r.x, r.y, r.w, r.h);
  return r;
}

function contorno(ctx: CanvasRenderingContext2D, r: Rect) {
  ctx.save();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
  ctx.restore();
}

/** Desenha a arte no canvas (no tamanho do layout × escala). Retorna as caixas de cada produto para arrastar. */
export function desenharArte(canvas: HTMLCanvasElement, d: DadosRender, escalaSaida = 1): Caixas {
  const { layout, fundo } = d;
  const cfg = layout.config;
  canvas.width = Math.round(layout.largura * escalaSaida);
  canvas.height = Math.round(layout.altura * escalaSaida);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(escalaSaida, 0, 0, escalaSaida, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fundo, 0, 0, layout.largura, layout.altura);

  if (cfg.logo && d.logo) {
    const l = cfg.logo;
    const s = Math.min(l.w / d.logo.naturalWidth, l.h / d.logo.naturalHeight);
    const w = d.logo.naturalWidth * s;
    const h = d.logo.naturalHeight * s;
    ctx.drawImage(d.logo, l.x + (l.w - w) / 2, l.y + (l.h - h) / 2, w, h);
  }

  if (cfg.validade && d.validade.trim()) {
    const v = cfg.validade;
    textoRico(ctx, d.validade, v, v.tamanho, v.cor, v.rotacao ?? 0);
  }

  const n = d.itens.length;
  const cels = celulas(cfg.area, n);
  const caixas: Caixas = [];
  d.itens.forEach((item, i) => {
    let cel = cels[i];
    const img = item.fotoUrl ? d.fotos.get(item.fotoUrl) : undefined;
    const aj = item.ajuste;
    const nomeTxt = cfg.nome.maiusculo ? item.nome.toUpperCase() : item.nome;
    const desc = item.descricao;
    if (n === 1) {
      const k = cel.w / 820;
      const larg = cel.w * 0.92;
      ctx.save();
      ctx.translate(aj.tdx, aj.tdy);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const cx = cel.x + cel.w / 2;
      let y = cel.y + 30 * k;
      const nm = ajustarTexto(ctx, nomeTxt, larg, 46 * k, 700, cfg.nome.fonte, 2);
      ctx.font = fonte(700, nm.tam, cfg.nome.fonte);
      ctx.fillStyle = cfg.nome.cor;
      for (const l of nm.linhas) { ctx.fillText(l, cx, y); y += nm.tam * 1.15; }
      if (desc) {
        const ds = ajustarTexto(ctx, desc, larg, 42 * k, 400, cfg.nome.fonte, 2);
        ctx.font = fonte(400, ds.tam, cfg.nome.fonte);
        ctx.fillStyle = cfg.descricaoCor;
        for (const l of ds.linhas) { ctx.fillText(l, cx, y); y += ds.tam * 1.15; }
      }
      const topoFoto = y + 40 * k;
      ctx.restore();
      const tag: Rect = { x: cel.x + cel.w - 380 * k + aj.tdx, y: cel.y + cel.h - 200 * k + aj.tdy, w: 380 * k, h: 190 * k };
      const caixaFoto = { x: cel.x + aj.fdx, y: topoFoto + aj.fdy, w: cel.w * 0.8, h: cel.y + cel.h - topoFoto - 20 * k };
      const rFoto = desenharFoto(ctx, img, caixaFoto, aj.escala);
      etiqueta(ctx, tag, cfg.precoCor, cfg.precoDobraCor);
      precoNaEtiqueta(ctx, tag, item, k, true);
      if (item.observacao) {
        ctx.font = fonte(500, 20 * k, 'Montserrat');
        ctx.fillStyle = cfg.descricaoCor;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(item.observacao, tag.x + tag.w, tag.y + tag.h + 6 * k);
        ctx.textAlign = 'left';
      }
      // no layout de 1 produto, arrastar a etiqueta move nome + etiqueta juntos
      caixas.push({ foto: rFoto, texto: { ...tag } });
    } else {
      // com 2 produtos (um por linha) o cartão fica centralizado e um pouco maior
      if (n === 2) {
        const w = Math.min(cel.w, cel.h * 1.6);
        cel = { ...cel, x: cel.x + (cel.w - w) / 2, w };
      }
      const k = Math.min(cel.w / 410, cel.h / 300) * (n === 2 ? 1.1 : 1);
      const pad = cel.w * 0.035;
      const largFoto = cel.w * 0.44;
      const caixaFoto = { x: cel.x + pad + aj.fdx, y: cel.y + pad + aj.fdy, w: largFoto, h: cel.h - pad * 2 };
      const tx = cel.x + pad + largFoto + cel.w * 0.04;
      const tw = Math.min(cel.x + cel.w - pad - tx, 175 * k);
      // mede o bloco de texto para centralizar na vertical
      const nm = ajustarTexto(ctx, nomeTxt, tw, 15 * k, 800, cfg.nome.fonte, 3);
      ctx.font = fonte(400, 14 * k, cfg.nome.fonte);
      const ds = desc ? quebrar(ctx, desc, tw) : [];
      const altNome = nm.linhas.length * nm.tam * 1.12;
      const altDesc = ds.length * 14 * k * 1.15;
      const tagH = 72 * k;
      const gap = 14 * k;
      const altObs = item.observacao ? 16 * k : 0;
      const total = altNome + altDesc + gap + tagH + altObs;
      let y = cel.y + (cel.h - total) / 2 + aj.tdy;
      const x = tx + aj.tdx;
      const topoTexto = y;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = fonte(800, nm.tam, cfg.nome.fonte);
      ctx.fillStyle = cfg.nome.cor;
      for (const l of nm.linhas) { ctx.fillText(l, x, y); y += nm.tam * 1.12; }
      ctx.font = fonte(400, 14 * k, cfg.nome.fonte);
      ctx.fillStyle = cfg.descricaoCor;
      for (const l of ds) { ctx.fillText(l, x, y); y += 14 * k * 1.15; }
      y += gap;
      const tag = { x, y, w: tw, h: tagH };
      const rFoto = desenharFoto(ctx, img, caixaFoto, aj.escala);
      etiqueta(ctx, tag, cfg.precoCor, cfg.precoDobraCor);
      precoNaEtiqueta(ctx, tag, item, k, false);
      if (item.observacao) {
        ctx.font = fonte(500, 11.5 * k, 'Montserrat');
        ctx.fillStyle = cfg.descricaoCor;
        ctx.textBaseline = 'top';
        ctx.fillText(item.observacao, x, y + tagH + 4 * k);
      }
      caixas.push({ foto: rFoto, texto: { x, y: topoTexto, w: tw, h: total } });
    }
  });

  if (d.selecionado) {
    const c = caixas[d.selecionado.item];
    const r = c && (d.selecionado.parte === 'foto' ? c.foto : c.texto);
    if (r) contorno(ctx, r);
  }
  return caixas;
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
