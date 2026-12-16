import { useCallback, useEffect, useState } from 'react';
import { enviarArquivo, novoId, supabase } from './supabase.ts';
import { exportarPNG, itensParaSalvar, nomeArquivo } from './arte.ts';
import type { Bandeira, ItemArte, Layout, Logo, Pasta } from './types.ts';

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

  return { bandeiras, layouts, logos, erro, carregando, recarregar };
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
  opcoes: { pastaId: string | null; editarId?: string | null } = { pastaId: null },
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
