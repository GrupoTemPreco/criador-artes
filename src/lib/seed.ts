import type { LayoutConfig } from './types.ts';

/** Layouts iniciais (a partir das artes enviadas). Usado para gerar o SQL de carga e a página de teste. */
const base = {
  nome: { fonte: 'Montserrat', cor: '#3a2e2a', maiusculo: true },
  descricaoCor: '#3a2e2a',
  precoCor: '#e30613',
  precoDobraCor: '#a3000d',
  logo: null,
} as const;

const modelo = 'Ofertas válidas somente **{dia} ({data})** ou enquanto durarem os nossos estoques.';

export const SEED_LAYOUTS: { slug: string; nome: string; tema: string; bandeira_id: string; max_produtos: number; config: LayoutConfig }[] = [
  {
    slug: 'festival-bebe-tempreco', nome: 'Festival do Bebê', tema: 'Dia do Bebê', bandeira_id: 'tempreco', max_produtos: 4,
    config: { ...base, nome: { ...base.nome }, area: { x: 40, y: 730, w: 820, h: 590 }, validade: { x: 20, y: 1330, w: 860, h: 36, cor: '#222222', tamanho: 19 }, validadeModelo: modelo },
  },
  {
    slug: 'dia-bebe-ultra', nome: 'Dia do Bebê', tema: 'Dia do Bebê', bandeira_id: 'ultra', max_produtos: 4,
    config: { ...base, nome: { ...base.nome }, area: { x: 40, y: 600, w: 820, h: 580 }, validade: { x: 45, y: 1224, w: 810, h: 40, cor: '#333333', tamanho: 19, rotacao: -4.9 }, validadeModelo: 'Ofertas válidas somente dia **({data})** ou enquanto durarem os nossos estoques.' },
  },
  {
    slug: 'oferta-especial-ultra', nome: 'Oferta Especial', tema: 'Ofertas da Semana', bandeira_id: 'ultra', max_produtos: 4,
    config: { ...base, nome: { ...base.nome }, area: { x: 40, y: 690, w: 820, h: 690 }, validade: { x: 20, y: 1392, w: 860, h: 32, cor: '#222222', tamanho: 19 }, validadeModelo: '*Oferta válida somente **{dia} ({data})** ou enquanto durarem nossos estoques.' },
  },
  {
    slug: 'oferta-dia-tempreco', nome: 'Oferta do Dia', tema: 'Ofertas da Semana', bandeira_id: 'tempreco', max_produtos: 4,
    config: { ...base, nome: { ...base.nome, maiusculo: false }, produtosPadrao: 1, area: { x: 40, y: 545, w: 820, h: 705 }, validade: { x: 40, y: 1300, w: 820, h: 80, cor: '#ffffff', tamanho: 26 }, validadeModelo: '**Oferta válida somente no dia {data_completa}**\nou enquanto durarem os nossos estoques, aproveite!' },
  },
  {
    slug: 'quarta-idoso-tempreco', nome: 'Quarta do Idoso', tema: 'Dia do Idoso', bandeira_id: 'tempreco', max_produtos: 4,
    config: { ...base, nome: { fonte: 'Poppins', cor: '#4a3a33', maiusculo: false }, descricaoCor: '#4a3a33', area: { x: 30, y: 690, w: 840, h: 720 }, validade: { x: 20, y: 1420, w: 860, h: 34, cor: '#222222', tamanho: 19 }, validadeModelo: modelo },
  },
  {
    slug: 'quarta-idoso-ultra', nome: 'Quarta do Idoso', tema: 'Dia do Idoso', bandeira_id: 'ultra', max_produtos: 4,
    config: { ...base, nome: { fonte: 'Poppins', cor: '#4a3a33', maiusculo: false }, descricaoCor: '#4a3a33', area: { x: 30, y: 690, w: 840, h: 720 }, validade: { x: 20, y: 1420, w: 860, h: 34, cor: '#222222', tamanho: 19 }, validadeModelo: modelo },
  },
];

export const SEED_LOGOS = [
  { bandeira_id: 'tempreco', nome: 'Original', url: '/logos/tempreco-original.png', fundo: 'claro' },
  { bandeira_id: 'tempreco', nome: 'Branca e amarela', url: '/logos/tempreco-branca-amarela.png', fundo: 'escuro' },
  { bandeira_id: 'ultra', nome: 'Original', url: '/logos/ultra-original.png', fundo: 'claro' },
  { bandeira_id: 'ultra', nome: 'Branca', url: '/logos/ultra-branca.png', fundo: 'escuro' },
] as const;
