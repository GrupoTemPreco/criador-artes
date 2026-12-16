import { useEffect, useState } from 'react';
import { Copy, Download, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import { baixarBlob } from '../lib/arte.ts';
import type { Criativo, Layout } from '../lib/types.ts';
import type { Rascunho } from './CriarArtes.tsx';

type Props = { layouts: Layout[]; aoDuplicar: (r: Rascunho) => void };

export default function Galeria({ layouts, aoDuplicar }: Props) {
  const [artes, setArtes] = useState<Criativo[]>([]);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    supabase.from('criativos').select('*').order('created_at', { ascending: false }).limit(300)
      .then(({ data, error }) => { setErro(error?.message ?? ''); setArtes((data as Criativo[]) ?? []); });
  }, [versao]);

  const nomeLayout = (id: string | null) => layouts.find((l) => l.id === id)?.nome ?? 'Layout removido';
  const filtradas = artes.filter((a) => {
    if (!busca.trim()) return true;
    const t = busca.toLowerCase();
    return nomeLayout(a.layout_id).toLowerCase().includes(t) || a.itens.some((i) => i.nome.toLowerCase().includes(t));
  });

  async function baixar(a: Criativo) {
    if (!a.imagem_url) return;
    baixarBlob(await (await fetch(a.imagem_url)).blob(), `arte-${a.id.slice(0, 8)}.png`);
  }

  async function excluir(a: Criativo) {
    if (!confirm('Excluir esta arte da galeria?')) return;
    const { error } = await supabase.from('criativos').delete().eq('id', a.id);
    if (error) setErro(error.message);
    else setVersao((v) => v + 1);
  }

  return (
    <div className="space-y-3">
      <input placeholder="Buscar por produto ou layout" className="w-full rounded border px-3 py-2" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {filtradas.map((a) => (
          <div key={a.id} className="rounded bg-white p-2 shadow-sm">
            {a.imagem_url && <img src={a.imagem_url} className="w-full rounded" loading="lazy" />}
            <p className="mt-1 truncate text-xs font-medium">{nomeLayout(a.layout_id)}</p>
            <p className="truncate text-[11px] text-slate-500">{a.itens.map((i) => i.nome).join(', ')}</p>
            <p className="text-[11px] text-slate-400">{new Date(a.created_at).toLocaleString('pt-BR')}</p>
            <div className="mt-1 flex gap-1">
              <button title="Baixar" onClick={() => baixar(a)} className="rounded border p-1"><Download size={14} /></button>
              <button title="Duplicar e editar (preço, layout…)" className="flex flex-1 items-center justify-center gap-1 rounded border p-1 text-xs"
                onClick={() => a.layout_id && aoDuplicar({ layoutId: a.layout_id, itens: a.itens, validade: a.validade ?? '', porArte: Math.max(1, a.itens.length) })}>
                <Copy size={14} /> Duplicar
              </button>
              <button title="Excluir" onClick={() => excluir(a)} className="rounded border p-1 text-red-600"><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
      {!filtradas.length && <p className="text-sm text-slate-500">Nenhuma arte salva ainda.</p>}
    </div>
  );
}
