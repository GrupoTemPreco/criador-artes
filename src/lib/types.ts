export type Rect = { x: number; y: number; w: number; h: number };

export type Bandeira = { id: string; nome: string; instagram: string | null };

export type Logo = {
  id: string;
  bandeira_id: string;
  nome: string;
  url: string;
  fundo: 'claro' | 'escuro';
  ativo: boolean;
};

export type EstiloTexto = {
  fonte: 'Montserrat' | 'Poppins';
  cor: string;
  maiusculo: boolean;
};

/** al = alinhamento padrão do texto nesta caixa. segue = desce quando o texto de cima cresce (até a pessoa mover a caixa). */
export type CaixaGuia = Rect & { al?: 'left' | 'center' | 'right'; segue?: boolean };
/** Caixas de uma vaga de produto (onde ficam foto, nome, descrição, preço e observação). */
export type Zona = Partial<Record<'foto' | 'nome' | 'descricao' | 'preco' | 'obs', CaixaGuia>>;

/** Guias usadas por uma arte salva (zonas null = montagem automática). Assim, mudar as guias do layout não mexe nas artes prontas. */
export type GuiasArte = { zonas: Zona[] | null };

export type LayoutConfig = {
  /** Área onde os produtos são distribuídos. */
  area: Rect;
  /** Caixa do texto de validade (null = layout sem validade). */
  validade: (Rect & { cor: string; tamanho: number; rotacao?: number }) | null;
  /** Texto padrão da validade: {dia} = quarta-feira, {data} = 14/10, {data_completa} = 14/10/2026. **negrito** e quebra de linha permitidos. */
  validadeModelo: string;
  nome: EstiloTexto;
  descricaoCor: string;
  precoCor: string;
  precoDobraCor: string;
  /** Guias mudadas pela usuária: posição de cada parte por quantidade de produtos ("1".."6") e por produto. */
  zonas?: Record<string, Zona[]>;
  /** Quantos produtos por arte vêm marcados ao escolher o layout. */
  produtosPadrao?: number;
  /** Logo desenhada pelo código (opcional; os layouts atuais já têm a logo na arte). */
  logo?: (Rect & { logoId: string | 'auto' }) | null;
  /** Bloco "Nos siga nas redes sociais" desenhado pelo código (só quando a bandeira da arte foi trocada). */
  instagram?: BlocoInstagram | null;
};

/** cor = cor do fundo atrás do bloco (usada dentro dos ícones). */
export type BlocoInstagram = Rect & { cor: string; texto: string };

/** Troca de bandeira feita numa arte: vale só para ela, o layout não muda. */
export type Marca = {
  bandeira_id: string;
  logoId: string | 'auto';
  logo: Rect;
  instagram: BlocoInstagram | null;
};

export type Layout = {
  id: string;
  slug: string | null;
  nome: string;
  tema: string | null;
  /** null = layout sem bandeira (serve para qualquer loja). */
  bandeira_id: string | null;
  fundo_url: string;
  largura: number;
  altura: number;
  max_produtos: number;
  config: LayoutConfig;
  ativo: boolean;
};

export type Produto = {
  id: string;
  nome: string;
  descricao: string | null;
  foto_original_url: string | null;
  foto_url: string | null;
  foto_origem: 'original' | 'sem_fundo' | 'ia';
  created_at: string;
};

/** Partes da arte que se movem soltas. */
export type Parte = 'foto' | 'nome' | 'descricao' | 'preco' | 'obs';
/** Deslocamento (px do layout) e escala de uma parte. */
export type Alinhamento = 'left' | 'center' | 'right';
/** al = alinhamento do texto escolhido na mão (sem ele, vale o do modelo). r = giro em graus (só a foto). */
export type Desloc = { dx: number; dy: number; s: number; al?: Alinhamento; r?: number };
/** Ajuste manual feito arrastando na prévia. */
export type Ajuste = Record<Parte, Desloc>;

export type ItemArte = {
  chave: string;
  produtoId: string | null;
  nome: string;
  descricao: string;
  precoDe: string;
  precoPor: string;
  observacao: string;
  /** Foto usada na arte (URL pública ou blob:). */
  fotoUrl: string | null;
  fotoOriginalUrl: string | null;
  fotoOrigem: Produto['foto_origem'];
  /** Foto ainda não enviada ao Storage. */
  fotoBlob?: Blob | null;
  fotoOriginalBlob?: Blob | null;
  /** Versões já calculadas, para alternar sem refazer. */
  fotoSemFundoUrl?: string | null;
  fotoSemFundoBlob?: Blob | null;
  fotoIaUrl?: string | null;
  fotoIaBlob?: Blob | null;
  ajuste: Ajuste;
};

export type Pasta = { id: string; nome: string; created_at: string };

export type Criativo = {
  id: string;
  layout_id: string | null;
  pasta_id: string | null;
  lote: string | null;
  itens: ItemArte[];
  validade: string | null;
  imagem_url: string | null;
  marca?: Marca | null;
  guias?: GuiasArte | null;
  created_at: string;
};

export const DESLOC_ZERO: Desloc = { dx: 0, dy: 0, s: 1 };
export const PARTES: Parte[] = ['foto', 'nome', 'descricao', 'preco', 'obs'];

export function ajusteZero(): Ajuste {
  return { foto: { ...DESLOC_ZERO }, nome: { ...DESLOC_ZERO }, descricao: { ...DESLOC_ZERO }, preco: { ...DESLOC_ZERO }, obs: { ...DESLOC_ZERO } };
}

/** Aceita o formato antigo (fdx/fdy/escala/tdx/tdy) das artes já salvas. */
export function normalizarAjuste(a: unknown): Ajuste {
  const z = ajusteZero();
  if (!a || typeof a !== 'object') return z;
  const o = a as Record<string, unknown>;
  if ('fdx' in o) {
    const n = (k: string, p = 0) => (typeof o[k] === 'number' ? (o[k] as number) : p);
    z.foto = { dx: n('fdx'), dy: n('fdy'), s: n('escala', 1) };
    for (const p of ['nome', 'descricao', 'preco', 'obs'] as const) z[p] = { dx: n('tdx'), dy: n('tdy'), s: 1 };
    return z;
  }
  for (const p of PARTES) {
    const d = o[p] as Partial<Desloc> | undefined;
    if (d) z[p] = { dx: d.dx ?? 0, dy: d.dy ?? 0, s: d.s ?? 1, ...(d.al ? { al: d.al } : {}), ...(d.r ? { r: d.r } : {}) };
  }
  return z;
}

/** Volta as peças ao lugar sugerido, mantendo o alinhamento de texto e o giro da foto. */
export function zerarPosicoes(a: unknown): Ajuste {
  const atual = normalizarAjuste(a);
  const z = ajusteZero();
  for (const p of PARTES) {
    if (atual[p].al) z[p].al = atual[p].al;
    if (atual[p].r) z[p].r = atual[p].r;
  }
  return z;
}
