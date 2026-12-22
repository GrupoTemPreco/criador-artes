import type { Rect } from './types.ts';

/** "5,99", "5.99", "R$ 5,9", "5" -> 5.99 / 5.9 / 5. Vazio ou inválido -> null. */
export function lerPreco(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.]/g, '');
  if (!limpo) return null;
  // último separador é o decimal; os outros são milhar
  const ultimo = Math.max(limpo.lastIndexOf(','), limpo.lastIndexOf('.'));
  let n: number;
  if (ultimo >= 0 && limpo.length - ultimo - 1 <= 2) {
    const inteiro = limpo.slice(0, ultimo).replace(/[.,]/g, '');
    n = Number(`${inteiro || '0'}.${limpo.slice(ultimo + 1)}`);
  } else {
    n = Number(limpo.replace(/[.,]/g, ''));
  }
  return Number.isFinite(n) ? n : null;
}

export function formatarPreco(texto: string): string {
  const n = lerPreco(texto);
  if (n === null) return '';
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

/** data no formato yyyy-mm-dd (input type=date). */
export function textoValidade(modelo: string, data: string): string {
  const [a, m, d] = data.split('-').map(Number);
  if (!a || !m || !d) return modelo;
  const dt = new Date(a, m - 1, d);
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return modelo
    .replaceAll('{dia}', DIAS[dt.getDay()])
    .replaceAll('{data_completa}', `${dd}/${mm}/${a}`)
    .replaceAll('{data}', `${dd}/${mm}`);
}

function diaMes(data: string) {
  const [, m, d] = data.split('-');
  return `${d}/${m}`;
}

/** Texto de validade para um período (datas yyyy-mm-dd). */
export function textoPeriodo(de: string, ate: string): string {
  return `Ofertas válidas de **${diaMes(de)} a ${diaMes(ate)}** ou enquanto durarem os nossos estoques.`;
}

export type Trecho = { texto: string; negrito: boolean };

/** Divide "a **b** c" em trechos normais e em negrito. */
export function trechos(linha: string): Trecho[] {
  const partes = linha.split('**');
  return partes
    .map((texto, i) => ({ texto, negrito: i % 2 === 1 }))
    .filter((t) => t.texto.length > 0);
}

/** Células para n produtos dentro da área: 1 grande; 2 lado a lado; 3-4 em grade 2x2 (3 = dois em cima, um embaixo); 5-6 em 2x3. */
export function celulas(area: Rect, n: number): Rect[] {
  if (n <= 0) return [];
  if (n === 1) return [area];
  if (n === 2) {
    const w = area.w / 2;
    return [0, 1].map((i) => ({ x: area.x + i * w, y: area.y, w, h: area.h }));
  }
  const linhas = n <= 4 ? 2 : 3;
  const w = area.w / 2;
  const h = area.h / linhas;
  const out: Rect[] = [];
  for (let i = 0; i < n; i++) {
    const lin = Math.floor(i / 2);
    const col = i % 2;
    const sozinho = i === n - 1 && n % 2 === 1;
    out.push({ x: sozinho ? area.x + w / 2 : area.x + col * w, y: area.y + lin * h, w, h });
  }
  return out;
}

/** Quebra a lista em grupos de "porArte". */
export function agrupar<T>(lista: T[], porArte: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < lista.length; i += porArte) out.push(lista.slice(i, i + porArte));
  return out;
}
