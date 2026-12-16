import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Folder, FolderPlus, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase.ts';
import { baixarBlob } from '../lib/arte.ts';
import { criarPasta, usePastas } from '../lib/dados.ts';
import { normalizarAjuste, type Criativo, type ItemArte, type Layout } from '../lib/types.ts';
import type { Duplicacao } from './CriarArtes.tsx';

type Props = { layouts: Layout[]; aoDuplicar: (r: Duplicacao) => void };

/** Itens salvos -> itens editáveis (a versão escolhida da foto vira a "já pronta"). */
function paraEdicao(itens: ItemArte[]): ItemArte[] {
  return itens.map((i) => ({
    ...i,
    ajuste: normalizarAjuste(i.ajuste),
    fotoSemFundoUrl: i.fotoOrigem === 'sem_fundo' ? i.fotoUrl : null,
    fotoIaUrl: i.fotoOrigem === 'ia' ? i.fotoUrl : null,
  }));
}

export default function Galeria({ layouts, aoDuplicar }: Props) {
  const [artes, setArtes] = useState<Criativo[]>([]);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [versao, setVersao] = useState(0);
  const [pastaAtual, setPastaAtual] = useState<string>('todas');
  const { pastas, recarregar: recarregarPastas } = usePastas();

  useEffect(() => {
    supabase.from('criativos').select('*').order('created_at', { ascending: false }).limit(500)
      .then(({ data, error }) => { setErro(error?.message ?? ''); setArtes((data as Criativo[]) ?? []); });
  }, [versao]);

  const nomeLayout = (id: string | null) => layouts.find((l) => l.id === id)?.nome ?? 'Layout removido';
  const contagem = useMemo(() => {
    const c: Record<string, number> = { todas: artes.length, sem: 0 };
    for (const a of artes) {
      const k = a.pasta_id ?? 'sem';
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [artes]);

  const filtradas = artes.filter((a) => {
    if (pastaAtual === 'sem' && a.pasta_id) return false;
    if (pastaAtual !== 'todas' && pastaAtual !== 'sem' && a.pasta_id !== pastaAtual) return false;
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

  async function mover(a: Criativo, pasta: string) {
    let destino: string | null = pasta || null;
    try {
      if (pasta === '__nova') {
        const nome = prompt('Nome da pasta (ex.: Festival do Bebê)');
        if (!nome?.trim()) return;
        destino = (await criarPasta(nome)).id;
        await recarregarPastas();
      }
    } catch (e) {
      return setErro((e as Error).message);
    }
    const { error } = await supabase.from('criativos').update({ pasta_id: destino }).eq('id', a.id);
    if (error) setErro(error.message);
    else setArtes((l) => l.map((x) => (x.id === a.id ? { ...x, pasta_id: destino } : x)));
  }

  async function novaPasta() {
    const nome = prompt('Nome da pasta (ex.: Festival do Bebê)');
    if (!nome?.trim()) return;
    try {
      const p = await criarPasta(nome);
      await recarregarPastas();
      setPastaAtual(p.id);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function renomear(id: string, atual: string) {
    const nome = prompt('Novo nome da pasta', atual);
    if (!nome?.trim()) return;
    const { error } = await supabase.from('pastas').update({ nome: nome.trim() }).eq('id', id);
    if (error) setErro(error.message);
    await recarregarPastas();
  }

  async function apagarPasta(id: string, nome: string) {
    if (!confirm(`Apagar a pasta "${nome}"? As artes dela continuam na galeria, sem pasta.`)) return;
    const { error } = await supabase.from('pastas').delete().eq('id', id);
    if (error) return setErro(error.message);
    setPastaAtual('todas');
    await recarregarPastas();
    setVersao((v) => v + 1);
  }

  function abrir(a: Criativo, editar: boolean) {
    if (!a.layout_id) return setErro('O layout desta arte foi apagado; não dá para editar.');
    aoDuplicar({
      layoutId: a.layout_id,
      itens: paraEdicao(a.itens),
      validade: a.validade ?? '',
      porArte: Math.max(1, a.itens.length),
      editarId: editar ? a.id : null,
      pastaId: a.pasta_id,
    });
  }

  const pastaSel = pastas.find((p) => p.id === pastaAtual);
  const chip = (ativo: boolean) => `btn btn-sm ${ativo ? 'btn-primario' : 'btn-secundario'}`;

  return (
    <div className="space-y-4">
      <div className="cartao flex flex-wrap items-center gap-2 p-3">
        <button className={chip(pastaAtual === 'todas')} onClick={() => setPastaAtual('todas')}>Todas <span className="opacity-70">{contagem.todas}</span></button>
        <button className={chip(pastaAtual === 'sem')} onClick={() => setPastaAtual('sem')}>Sem pasta <span className="opacity-70">{contagem.sem ?? 0}</span></button>
        {pastas.map((p) => (
          <button key={p.id} className={chip(pastaAtual === p.id)} onClick={() => setPastaAtual(p.id)}>
            <Folder size={13} /> {p.nome} <span className="opacity-70">{contagem[p.id] ?? 0}</span>
          </button>
        ))}
        <button className="btn btn-sm btn-fantasma" onClick={novaPasta}><FolderPlus size={14} /> Nova pasta</button>
        {pastaSel && (
          <span className="ml-auto flex gap-1">
            <button className="btn btn-sm btn-fantasma" onClick={() => renomear(pastaSel.id, pastaSel.nome)}>Renomear</button>
            <button className="btn btn-sm btn-fantasma text-chip-critico-texto" onClick={() => apagarPasta(pastaSel.id, pastaSel.nome)}>Apagar pasta</button>
          </span>
        )}
      </div>
      <input placeholder="Buscar por produto ou layout" className="campo" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {filtradas.map((a) => (
          <div key={a.id} className="cartao p-2">
            {a.imagem_url && (
              <button className="block w-full" title="Editar esta arte" onClick={() => abrir(a, true)}>
                <img src={a.imagem_url} className="w-full rounded" loading="lazy" />
              </button>
            )}
            <p className="mt-1 truncate text-xs font-medium">{nomeLayout(a.layout_id)}</p>
            <p className="truncate text-[11px] text-texto-suave">{a.itens.map((i) => i.nome).join(', ')}</p>
            <p className="text-[11px] text-texto-fraco">{new Date(a.created_at).toLocaleString('pt-BR')}</p>
            <select className="campo mt-1 py-1 text-xs" value={a.pasta_id ?? ''} onChange={(e) => void mover(a, e.target.value)} title="Pasta">
              <option value="">Sem pasta</option>
              {pastas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              <option value="__nova">+ Nova pasta…</option>
            </select>
            <div className="mt-1 flex gap-1">
              <button title="Editar esta arte" className="btn btn-sm btn-primario flex-1" onClick={() => abrir(a, true)}><Pencil size={13} /> Editar</button>
              <button title="Duplicar (cria uma arte nova a partir desta)" className="btn btn-sm btn-secundario p-1.5" onClick={() => abrir(a, false)}><Copy size={14} /></button>
              <button title="Baixar" onClick={() => baixar(a)} className="btn btn-sm btn-secundario p-1.5"><Download size={14} /></button>
              <button title="Excluir" onClick={() => excluir(a)} className="btn btn-sm btn-secundario p-1.5 text-chip-critico-texto"><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
      {!filtradas.length && <p className="text-sm text-texto-suave">Nenhuma arte aqui ainda.</p>}
    </div>
  );
}
