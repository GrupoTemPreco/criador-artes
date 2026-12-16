import { useState } from 'react';
import { Loader2, Save, Trash2 } from 'lucide-react';
import FotoItem from '../components/FotoItem.tsx';
import { useProdutos } from '../components/BibliotecaModal.tsx';
import { salvarProduto } from '../lib/dados.ts';
import { supabase } from '../lib/supabase.ts';
import { ajusteZero, type ItemArte, type Produto } from '../lib/types.ts';

function paraItem(p: Produto): ItemArte {
  return {
    chave: p.id, produtoId: p.id, nome: p.nome, descricao: p.descricao ?? '', precoDe: '', precoPor: '', observacao: '',
    fotoUrl: p.foto_url, fotoOriginalUrl: p.foto_original_url, fotoOrigem: p.foto_origem, ajuste: ajusteZero(),
  };
}

function Linha({ produto, aoMudar }: { produto: Produto; aoMudar: () => void }) {
  const [item, setItem] = useState<ItemArte>(() => paraItem(produto));
  const [estado, setEstado] = useState('');
  const alterado = item.nome !== produto.nome || item.descricao !== (produto.descricao ?? '') || item.fotoUrl !== produto.foto_url;

  async function salvar() {
    setEstado('salvando');
    try {
      setItem(await salvarProduto(item));
      setEstado('');
      aoMudar();
    } catch (e) {
      setEstado((e as Error).message);
    }
  }

  async function excluir() {
    if (!confirm(`Excluir "${produto.nome}" da biblioteca? As artes já salvas continuam na galeria.`)) return;
    const { error } = await supabase.from('produtos').delete().eq('id', produto.id);
    if (error) setEstado(error.message);
    else aoMudar();
  }

  return (
    <div className="cartao flex flex-col gap-3 p-3 sm:flex-row">
      <FotoItem item={item} aoMudar={(p) => setItem((i) => ({ ...i, ...p }))} />
      <div className="flex flex-1 flex-col gap-2">
        <input className="campo py-1" value={item.nome} onChange={(e) => setItem({ ...item, nome: e.target.value })} />
        <input className="campo py-1" placeholder="Descrição" value={item.descricao} onChange={(e) => setItem({ ...item, descricao: e.target.value })} />
        <div className="flex items-center gap-2">
          <button disabled={!alterado || estado === 'salvando'} onClick={salvar}
            className="btn btn-sm btn-primario">
            {estado === 'salvando' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Salvar
          </button>
          <button onClick={excluir} className="ml-auto text-chip-critico-texto"><Trash2 size={16} /></button>
        </div>
        {estado && estado !== 'salvando' && <p className="text-xs text-chip-critico-texto">{estado}</p>}
      </div>
    </div>
  );
}

export default function Produtos() {
  const [busca, setBusca] = useState('');
  const { produtos, erro, recarregar } = useProdutos(busca);
  return (
    <div className="space-y-3">
      <input placeholder="Buscar produto" className="campo" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
      <p className="text-sm text-texto-suave">{produtos.length} produto(s). Os produtos entram aqui automaticamente quando você salva artes.</p>
      {produtos.map((p) => <Linha key={p.id + p.foto_url} produto={p} aoMudar={recarregar} />)}
    </div>
  );
}
