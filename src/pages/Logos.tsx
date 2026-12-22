import { useState } from 'react';
import { Loader2, Pencil, Plus, Upload } from 'lucide-react';
import { enviarArquivo, novoId, supabase } from '../lib/supabase.ts';
import { nomeArquivo } from '../lib/arte.ts';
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

  /** Loja sendo criada (id null) ou editada. */
  const [loja, setLoja] = useState<{ id: string | null; nome: string; instagram: string } | null>(null);
  const [erroLoja, setErroLoja] = useState('');
  const [salvandoLoja, setSalvandoLoja] = useState(false);

  async function salvarLoja(e: React.FormEvent) {
    e.preventDefault();
    if (!loja) return;
    const nome = loja.nome.trim();
    if (!nome) return setErroLoja('Escreva o nome da loja.');
    if (bandeiras.some((b) => b.id !== loja.id && b.nome.toLowerCase() === nome.toLowerCase())) return setErroLoja('Já existe uma loja com esse nome.');
    const usuario = loja.instagram.trim().replace(/^@+/, '');
    const instagram = usuario ? '@' + usuario : null;
    setSalvandoLoja(true);
    setErroLoja('');
    const base = nomeArquivo(nome);
    let id = base;
    for (let i = 2; bandeiras.some((b) => b.id === id); i++) id = `${base}-${i}`;
    const { error } = loja.id
      ? await supabase.from('bandeiras').update({ nome, instagram }).eq('id', loja.id)
      : await supabase.from('bandeiras').insert({ id, nome, instagram });
    setSalvandoLoja(false);
    if (error) return setErroLoja(error.message);
    // loja nova já fica escolhida para enviar a logo
    if (!loja.id) setNova((n) => ({ ...n, bandeira_id: id }));
    setLoja(null);
    await recarregar();
  }

  async function alternar(l: Logo, campo: Partial<Logo>) {
    const { error } = await supabase.from('logos').update(campo).eq('id', l.id);
    if (error) setEstado(error.message);
    await recarregar();
  }

  return (
    <div className="space-y-4">
      {loja ? (
        <form onSubmit={salvarLoja} className="cartao p-4 text-sm">
          <h2 className="mb-2 font-semibold">{loja.id ? 'Editar loja' : 'Nova loja'}</h2>
          <div className="flex flex-wrap items-end gap-2">
            <label><span className="rotulo">Nome da loja</span><input autoFocus className="campo w-64 py-1" value={loja.nome} onChange={(e) => setLoja({ ...loja, nome: e.target.value })} /></label>
            <label><span className="rotulo">Instagram (opcional)</span><input className="campo w-52 py-1" placeholder="@loja" value={loja.instagram} onChange={(e) => setLoja({ ...loja, instagram: e.target.value })} /></label>
            <button disabled={salvandoLoja} className="btn btn-primario">{salvandoLoja && <Loader2 size={14} className="animate-spin" />} Salvar loja</button>
            <button type="button" className="btn btn-secundario" onClick={() => { setLoja(null); setErroLoja(''); }}>Cancelar</button>
          </div>
          {!loja.id && <p className="mt-2 text-xs text-texto-suave">Depois de salvar, envie as logos dela logo abaixo. A loja também aparece nos filtros, nos layouts e na troca de bandeira.</p>}
          {erroLoja && <p className="mt-1 text-chip-critico-texto">{erroLoja}</p>}
        </form>
      ) : (
        <button className="btn btn-primario" onClick={() => setLoja({ id: null, nome: '', instagram: '' })}><Plus size={16} /> Nova loja</button>
      )}
      <div className="cartao p-4 text-sm">
        <h2 className="mb-2 font-semibold">Adicionar versão de logo</h2>
        <div className="flex flex-wrap items-end gap-2">
          <select className="campo w-auto py-1" value={nova.bandeira_id} onChange={(e) => setNova({ ...nova, bandeira_id: e.target.value })}>
            {bandeiras.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
          </select>
          <input className="campo w-auto py-1" placeholder="Ex.: Branca e amarela" value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
          <select className="campo w-auto py-1" value={nova.fundo} onChange={(e) => setNova({ ...nova, fundo: e.target.value as Logo['fundo'] })}>
            <option value="claro">Para fundo claro</option>
            <option value="escuro">Para fundo escuro/colorido</option>
          </select>
          <input type="file" accept="image/png" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} className="text-xs" />
          <button onClick={enviar} disabled={estado === 'enviando'} className="btn btn-primario">
            {estado === 'enviando' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Enviar
          </button>
        </div>
        <p className="mt-2 text-xs text-texto-suave">Use PNG com fundo transparente. No modo automático, o sistema mede a cor do fundo do layout e escolhe a versão certa.</p>
        {estado && estado !== 'enviando' && <p className="mt-1 text-chip-critico-texto">{estado}</p>}
      </div>
      {bandeiras.map((b) => (
        <div key={b.id}>
          <h3 className="mb-2 flex items-center gap-2 font-semibold">
            {b.nome} {b.instagram && <span className="text-xs font-normal text-texto-suave">{b.instagram}</span>}
            <button title={`Editar ${b.nome}`} className="btn btn-sm btn-fantasma p-1" onClick={() => { setErroLoja(''); setLoja({ id: b.id, nome: b.nome, instagram: b.instagram ?? '' }); }}><Pencil size={13} /></button>
          </h3>
          {!logos.some((l) => l.bandeira_id === b.id) && <p className="text-sm text-texto-suave">Nenhuma logo enviada ainda.</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {logos.filter((l) => l.bandeira_id === b.id).map((l) => (
              <div key={l.id} className={`cartao p-2 text-xs ${l.ativo ? '' : 'opacity-50'}`}>
                <div className="flex h-20 items-center justify-center rounded p-2" style={l.fundo === 'escuro' ? FUNDO_ESCURO : { backgroundColor: '#ffffff' }}>
                  <img src={l.url} className="max-h-full max-w-full object-contain" />
                </div>
                <p className="mt-1 font-medium">{l.nome}</p>
                <div className="mt-1 flex items-center gap-2">
                  <select className="campo w-auto py-0.5 text-xs" value={l.fundo} onChange={(e) => alternar(l, { fundo: e.target.value as Logo['fundo'] })}>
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
