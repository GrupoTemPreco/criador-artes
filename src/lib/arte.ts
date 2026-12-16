import JSZip from 'jszip';
import { carregarFontes, carregarImagem, desenharArte, luminancia, type DadosRender } from './render.ts';
import { canvasParaBlob } from './imagem.ts';
import type { ItemArte, Layout, Logo } from './types.ts';

/** Largura final das artes exportadas (stories/feed em 1080 px). */
export const LARGURA_SAIDA = 1080;

export async function escolherLogo(layout: Layout, fundo: HTMLImageElement, logos: Logo[]) {
  const slot = layout.config.logo;
  if (!slot) return null;
  const ativas = logos.filter((l) => l.ativo && l.bandeira_id === layout.bandeira_id);
  let logo = slot.logoId === 'auto' ? undefined : ativas.find((l) => l.id === slot.logoId);
  if (!logo) {
    const lum = luminancia(fundo, slot, layout.largura, layout.altura);
    const tipo = lum < 0.55 ? 'escuro' : 'claro';
    logo = ativas.find((l) => l.fundo === tipo) ?? ativas[0];
  }
  return logo ? carregarImagem(logo.url) : null;
}

export async function montarDados(
  layout: Layout, itens: ItemArte[], validade: string, logos: Logo[],
): Promise<DadosRender> {
  await carregarFontes();
  const fundo = await carregarImagem(layout.fundo_url);
  const fotos = new Map<string, HTMLImageElement>();
  await Promise.all(
    itens.map(async (it) => {
      if (it.fotoUrl && !fotos.has(it.fotoUrl)) {
        try {
          fotos.set(it.fotoUrl, await carregarImagem(it.fotoUrl));
        } catch {
          /* foto quebrada: desenha o espaço vazio */
        }
      }
    }),
  );
  const logo = await escolherLogo(layout, fundo, logos);
  return { layout, fundo, fotos, itens, validade, logo };
}

export async function exportarPNG(layout: Layout, itens: ItemArte[], validade: string, logos: Logo[]) {
  const dados = await montarDados(layout, itens, validade, logos);
  const canvas = document.createElement('canvas');
  desenharArte(canvas, dados, LARGURA_SAIDA / layout.largura);
  return canvasParaBlob(canvas);
}

export function baixarBlob(blob: Blob, nome: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function baixarZip(arquivos: { nome: string; blob: Blob }[], nomeZip: string) {
  const zip = new JSZip();
  for (const a of arquivos) zip.file(a.nome, a.blob);
  baixarBlob(await zip.generateAsync({ type: 'blob' }), nomeZip);
}

/** Nome de arquivo seguro a partir do nome do produto. */
export function nomeArquivo(texto: string) {
  return (
    texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
      .slice(0, 50) || 'arte'
  );
}

/** Itens sem os blobs (para salvar no banco). */
export function itensParaSalvar(itens: ItemArte[]) {
  return itens.map(({ fotoBlob: _b, fotoOriginalBlob: _o, fotoSemFundoBlob: _s, fotoIaBlob: _i, fotoSemFundoUrl: _su, fotoIaUrl: _iu, ...resto }) => resto);
}
