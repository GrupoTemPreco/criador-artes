import { useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { enviarArquivo, novoId, supabase } from '../lib/supabase.ts';
import type { useCatalogo } from '../lib/dados.ts';
import type { Logo } from '../lib/types.ts';

const FUNDO_ESCURO = { backgroundColor: '#c8102e' };

export default function Logos({ catalogo }: { catalogo: ReturnType<typeof useCatalogo> }) {
  const { bandeiras, logos, recarregar } = catalogo;
  const [nova, setNova] = useState({ bandeira_id: bandeiras[0]?.id ?? '', nome: '', fundo: 'claro' as Logo['fundo'] });
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [estado, setEstado] = useState('');

  async function enviar() {
    if (!arquivo || !nova.nome.trim() || !nova.bandeira_id) return setEstado('Escolha a bandeira, o nome e o arquivo.');
    setEstado('enviando');
    try {
      const id = novoId();
      const url = await enviarArquivo(`logos/${id}.png`, arquivo);
      const { error } = await supabase.from('logos').insert({ id, ...nova, url });
      if (error) throw new Error(error.message);
      setArquivo(null);
      setNova({ ...nova, nome: '' });
      setEstado('');
      await recarregar();
    } catch (e) {
      setEstado((e as Error).message);
    }
  }

  async function alternar(l: Logo, campo: Partial<Logo>) {
    const { error } = await supabase.from('logos').update(campo).eq('id', l.id);
    if (error) setEstado(error.message);
    await recarregar();
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-white p-4 text-sm shadow-sm">
        <h2 className="mb-2 font-semibold">Adicionar versão de logo</h2>
        <div className="flex flex-wrap items-end gap-2">
          <select className="rounded border px-2 py-1" value={nova.bandeira_id} onChange={(e) => setNova({ ...nova, bandeira_id: e.target.value })}>
            {bandeiras.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
          </select>
          <input className="rounded border px-2 py-1" placeholder="Ex.: Branca e amarela" value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
          <select className="rounded border px-2 py-1" value={nova.fundo} onChange={(e) => setNova({ ...nova, fundo: e.target.value as Logo['fundo'] })}>
            <option value="claro">Para fundo claro</option>
            <option value="escuro">Para fundo escuro/colorido</option>
          </select>
          <input type="file" accept="image/png" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="text-xs" />
          <button onClick={enviar} disabled={estado === 'enviando'} className="flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-white">
            {estado === 'enviando' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Enviar
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Use PNG com fundo transparente. No modo automático, o sistema mede a cor do fundo do layout e escolhe a versão certa.</p>
        {estado && estado !== 'enviando' && <p className="mt-1 text-red-600">{estado}</p>}
      </div>
      {bandeiras.map((b) => (
        <div key={b.id}>
          <h3 className="mb-2 font-semibold">{b.nome}</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {logos.filter((l) => l.bandeira_id === b.id).map((l) => (
              <div key={l.id} className={`rounded bg-white p-2 text-xs shadow-sm ${l.ativo ? '' : 'opacity-50'}`}>
                <div className="flex h-20 items-center justify-center rounded p-2" style={l.fundo === 'escuro' ? FUNDO_ESCURO : { backgroundColor: '#f8fafc' }}>
                  <img src={l.url} className="max-h-full max-w-full object-contain" />
                </div>
                <p className="mt-1 font-medium">{l.nome}</p>
                <div className="mt-1 flex items-center gap-2">
                  <select className="rounded border" value={l.fundo} onChange={(e) => alternar(l, { fundo: e.target.value as Logo['fundo'] })}>
                    <option value="claro">fundo claro</option><option value="escuro">fundo escuro</option>
                  </select>
                  <label className="flex items-center gap-1"><input type="checkbox" checked={l.ativo} onChange={(e) => alternar(l, { ativo: e.target.checked })} /> ativa</label>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
