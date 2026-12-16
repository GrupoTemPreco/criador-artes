import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import type { Produto } from '../lib/types.ts';

export function useProdutos(busca: string) {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [erro, setErro] = useState('');
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let vivo = true;
    const t = setTimeout(async () => {
      let q = supabase.from('produtos').select('*').order('updated_at', { ascending: false }).limit(200);
      if (busca.trim()) q = q.ilike('nome', `%${busca.trim()}%`);
      const { data, error } = await q;
      if (!vivo) return;
      setErro(error?.message ?? '');
      setProdutos((data as Produto[]) ?? []);
    }, 250);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [busca, versao]);
  return { produtos, erro, recarregar: () => setVersao((v) => v + 1) };
}

type Props = { aoFechar: () => void; aoEscolher: (p: Produto[]) => void };

export default function BibliotecaModal({ aoFechar, aoEscolher }: Props) {
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState<Record<string, Produto>>({});
  const { produtos, erro } = useProdutos(busca);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-borda bg-superficie-forte p-5 text-texto">
        <div className="mb-3 flex items-center gap-2">
          <h3 className="mr-auto font-semibold">Biblioteca de produtos</h3>
          <button className="btn btn-sm btn-fantasma" onClick={aoFechar}><X size={18} /></button>
        </div>
        <input autoFocus placeholder="Buscar pelo nome" className="mb-3 campo" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
        <div className="grid flex-1 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
          {produtos.map((p) => {
            const on = !!marcados[p.id];
            return (
              <button key={p.id}
                onClick={() => setMarcados((m) => { const n = { ...m }; if (on) delete n[p.id]; else n[p.id] = p; return n; })}
                className={`rounded-lg border-2 p-1 text-left text-xs ${on ? 'border-blue-500 bg-superficie-hover' : 'border-transparent'}`}>
                <div className="flex h-20 items-center justify-center">{p.foto_url && <img src={p.foto_url} className="max-h-full max-w-full object-contain" />}</div>
                <span className="line-clamp-2">{p.nome}</span>
              </button>
            );
          })}
          {!produtos.length && <p className="col-span-full text-sm text-texto-suave">Nenhum produto salvo ainda.</p>}
        </div>
        <div className="mt-3 flex justify-end">
          <button disabled={!Object.keys(marcados).length} onClick={() => aoEscolher(Object.values(marcados))}
            className="btn btn-primario">
            Adicionar {Object.keys(marcados).length || ''}
          </button>
        </div>
      </div>
    </div>
  );
}
