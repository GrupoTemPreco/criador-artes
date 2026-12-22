import { useCallback, useEffect, useState } from 'react';
import { enviarArquivo, novoId, supabase } from './supabase.ts';
import { exportarPNG, itensParaSalvar, nomeArquivo } from './arte.ts';
import { guiasEmUso } from './marca.ts';
import type { Bandeira, Criativo, ItemArte, Layout, LayoutConfig, Logo, Marca, Pasta } from './types.ts';

export function useCatalogo() {
  const [bandeiras, setBandeiras] = useState<Bandeira[]>([]);
  const [layouts, setLayouts] = useState<Layout[]>([]);
  const [logos, setLogos] = useState<Logo[]>([]);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    const [b, l, g] = await Promise.all([
      supabase.from('bandeiras').select('*').order('nome'),
      supabase.from('layouts').select('*').order('nome'),
      supabase.from('logos').select('*').order('created_at'),
    ]);
    const e = b.error || l.error || g.error;
    setErro(e ? e.message : '');
    setBandeiras((b.data as Bandeira[]) ?? []);
    setLayouts((l.data as Layout[]) ?? []);
    setLogos((g.data as Logo[]) ?? []);
    setCarregando(false);
  }, []);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  /** Troca as guias de um layout na tela na hora (quem chama grava no banco). */
  const trocarConfig = useCallback((id: string, config: LayoutConfig) => {
    setLayouts((l) => l.map((x) => (x.id === id ? { ...x, config } : x)));
  }, []);

  return { bandeiras, layouts, logos, erro, carregando, recarregar, trocarConfig };
}

/** Grava (ou atualiza) o produto na biblioteca e devolve o item com URLs definitivas. */
export async function salvarProduto(item: ItemArte): Promise<ItemArte> {
  const id = item.produtoId ?? novoId();
  let fotoUrl = item.fotoUrl;
  let originalUrl = item.fotoOriginalUrl;
  const marca = Date.now();
  if (item.fotoOriginalBlob) {
    originalUrl = await enviarArquivo(`produtos/${id}/original-${marca}.png`, item.fotoOriginalBlob);
  }
  if (item.fotoBlob) {
    fotoUrl = item.fotoBlob === item.fotoOriginalBlob ? originalUrl : await enviarArquivo(`produtos/${id}/foto-${marca}.png`, item.fotoBlob);
  }
  const { error } = await supabase.from('produtos').upsert({
    id,
    nome: item.nome.trim(),
    descricao: item.descricao.trim() || null,
    foto_url: fotoUrl,
    foto_original_url: originalUrl,
    foto_origem: item.fotoOrigem,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error('Erro ao salvar produto: ' + error.message);
  return { ...item, produtoId: id, fotoUrl, fotoOriginalUrl: originalUrl, fotoBlob: null, fotoOriginalBlob: null };
}

export type ArteSalva = { nome: string; blob: Blob; url: string };

export function usePastas() {
  const [pastas, setPastas] = useState<Pasta[]>([]);
  const recarregar = useCallback(async () => {
    const { data } = await supabase.from('pastas').select('*').order('nome');
    setPastas((data as Pasta[]) ?? []);
  }, []);
  useEffect(() => {
    void recarregar();
  }, [recarregar]);
  return { pastas, recarregar };
}

export async function criarPasta(nome: string): Promise<Pasta> {
  const { data, error } = await supabase.from('pastas').insert({ nome: nome.trim() }).select().single();
  if (error) throw new Error('Erro ao criar pasta: ' + error.message);
  return data as Pasta;
}

/** Salva as artes. Com editarId, a primeira arte substitui a da galeria (as demais viram artes novas). */
export async function salvarArtes(
  layout: Layout,
  grupos: ItemArte[][],
  validade: string,
  logos: Logo[],
  aoProgresso: (msg: string) => void,
  opcoes: { pastaId: string | null; editarId?: string | null; marca?: Marca | null } = { pastaId: null },
): Promise<ArteSalva[]> {
  const lote = novoId();
  const saida: ArteSalva[] = [];
  for (let i = 0; i < grupos.length; i++) {
    aoProgresso(`Gerando arte ${i + 1} de ${grupos.length}…`);
    const itens = grupos[i];
    const blob = await exportarPNG(layout, itens, validade, logos);
    const editando = i === 0 && opcoes.editarId;
    const id = editando ? opcoes.editarId! : novoId();
    const url = await enviarArquivo(`criativos/${lote}/${id}.png`, blob);
    const linha = {
      layout_id: layout.id,
      pasta_id: opcoes.pastaId,
      itens: itensParaSalvar(itens),
      validade,
      imagem_url: url,
      marca: opcoes.marca ?? null,
      guias: guiasEmUso(layout, itens.length),
    };
    const { error } = editando
      ? await supabase.from('criativos').update({ ...linha, updated_at: new Date().toISOString() }).eq('id', id)
      : await supabase.from('criativos').insert({ id, lote, ...linha });
    if (error) throw new Error('Erro ao salvar arte: ' + error.message);
    const base = itens.length === 1 ? nomeArquivo(itens[0].nome) : `${nomeArquivo(layout.nome)}-${i + 1}`;
    saida.push({ nome: `${String(i + 1).padStart(2, '0')}-${base}.png`, blob, url });
  }
  return saida;
}

/** Todas as artes da galeria (o banco devolve no máximo 1000 por vez). */
export async function buscarArtes(): Promise<Criativo[]> {
  const POR_VEZ = 1000;
  const saida: Criativo[] = [];
  for (let de = 0; ; de += POR_VEZ) {
    const { data, error } = await supabase
      .from('criativos').select('*').order('created_at', { ascending: false }).order('id').range(de, de + POR_VEZ - 1);
    if (error) throw new Error(error.message);
    saida.push(...((data as Criativo[]) ?? []));
    if (!data || data.length < POR_VEZ) return saida;
  }
}

export type ArteMontada = { layout: Layout; layoutId: string; itens: ItemArte[]; validade: string; marca: Marca | null };

/** Gera a imagem de novo e grava na própria arte (id) ou numa arte nova (novaNaPasta). */
export async function gravarArteMontada(a: ArteMontada, logos: Logo[], lote: string, destino: { id: string } | { novaNaPasta: string | null }) {
  const blob = await exportarPNG(a.layout, a.itens, a.validade, logos);
  const id = 'id' in destino ? destino.id : novoId();
  // caminho novo a cada gravação: o navegador guarda as imagens por 1 ano
  const url = await enviarArquivo(`criativos/${lote}/${id}.png`, blob);
  const linha = { layout_id: a.layoutId, itens: itensParaSalvar(a.itens), validade: a.validade, imagem_url: url, marca: a.marca, guias: guiasEmUso(a.layout, a.itens.length) };
  const { error } = 'id' in destino
    ? await supabase.from('criativos').update({ ...linha, updated_at: new Date().toISOString() }).eq('id', id)
    : await supabase.from('criativos').insert({ id, lote, pasta_id: destino.novaNaPasta, ...linha });
  if (error) throw new Error('Erro ao salvar arte: ' + error.message);
}

/** Cópia igual: aproveita a imagem já pronta. */
export async function copiarArte(a: Criativo, lote: string, pastaId: string | null) {
  const { error } = await supabase.from('criativos').insert({
    id: novoId(), lote, pasta_id: pastaId, layout_id: a.layout_id, itens: a.itens, validade: a.validade, imagem_url: a.imagem_url, marca: a.marca ?? null, guias: a.guias ?? null,
  });
  if (error) throw new Error('Erro ao copiar arte: ' + error.message);
}
