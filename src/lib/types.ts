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
  /** Quantos produtos por arte vêm marcados ao escolher o layout. */
  produtosPadrao?: number;
  /** Logo desenhada pelo código (opcional; os layouts atuais já têm a logo na arte). */
  logo?: (Rect & { logoId: string | 'auto' }) | null;
};

export type Layout = {
  id: string;
  slug: string | null;
  nome: string;
  tema: string | null;
  bandeira_id: string;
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

/** Ajuste manual feito arrastando na prévia (em pixels do layout). */
export type Ajuste = { fdx: number; fdy: number; escala: number; tdx: number; tdy: number };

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
  ajuste: Ajuste;
};

export type Criativo = {
  id: string;
  layout_id: string | null;
  lote: string | null;
  itens: ItemArte[];
  validade: string | null;
  imagem_url: string | null;
  created_at: string;
};

export const AJUSTE_ZERO: Ajuste = { fdx: 0, fdy: 0, escala: 1, tdx: 0, tdy: 0 };
