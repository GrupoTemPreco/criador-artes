import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Library, Loader2, Trash2, Upload } from 'lucide-react';
import FotoItem from '../components/FotoItem.tsx';
import PreviewArte from '../components/PreviewArte.tsx';
import BibliotecaModal from '../components/BibliotecaModal.tsx';
import { removerFundo } from '../lib/imagem.ts';
import { agrupar, textoValidade } from '../lib/formato.ts';
import { baixarZip } from '../lib/arte.ts';
import { salvarArtes, salvarProduto, type ArteSalva, type useCatalogo } from '../lib/dados.ts';
import { AJUSTE_ZERO, type ItemArte, type Produto } from '../lib/types.ts';

export type Rascunho = { layoutId: string; itens: ItemArte[]; validade: string; porArte: number };

type Props = {
  catalogo: ReturnType<typeof useCatalogo>;
  rascunho: Rascunho | null;
  aoUsarRascunho: () => void;
};

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function itemVazio(parcial: Partial<ItemArte>): ItemArte {
  return {
    chave: crypto.randomUUID(), produtoId: null, nome: '', descricao: '', precoDe: '', precoPor: '', observacao: '',
    fotoUrl: null, fotoOriginalUrl: null, fotoOrigem: 'original', ajuste: { ...AJUSTE_ZERO }, ...parcial,
  };
}

const campo = 'w-full rounded border border-slate-300 px-2 py-1 text-sm';

export default function CriarArtes({ catalogo, rascunho, aoUsarRascunho }: Props) {
  const { bandeiras, layouts, logos } = catalogo;
  const [bandeira, setBandeira] = useState<string>('');
  const [layoutId, setLayoutId] = useState('');
  const [porArte, setPorArte] = useState(4);
  const [itens, setItens] = useState<ItemArte[]>([]);
  const [fila, setFila] = useState<string[]>([]);
  const [data, setData] = useState(hoje());
  const [validade, setValidade] = useState('');
  const [biblioteca, setBiblioteca] = useState(false);
  const [salvando, setSalvando] = useState('');
  const [erro, setErro] = useState('');
  const [salvas, setSalvas] = useState<ArteSalva[]>([]);
  const inputArquivos = useRef<HTMLInputElement>(null);
  const processando = useRef(false);

  const layout = layouts.find((l) => l.id === layoutId) ?? null;
  const visiveis = layouts.filter((l) => l.ativo && (!bandeira || l.bandeira_id === bandeira));

  // rascunho vindo da galeria (duplicar)
  useEffect(() => {
    if (!rascunho) return;
    setLayoutId(rascunho.layoutId);
    setPorArte(rascunho.porArte);
    setItens(rascunho.itens.map((i) => ({ ...i, chave: crypto.randomUUID() })));
    setValidade(rascunho.validade);
    setSalvas([]);
    aoUsarRascunho();
  }, [rascunho, aoUsarRascunho]);

  useEffect(() => {
    if (layout) setPorArte((p) => Math.min(p, layout.max_produtos));
  }, [layout]);

  function trocarLayout(id: string) {
    setLayoutId(id);
    const l = layouts.find((x) => x.id === id);
    if (l) {
      setPorArte(Math.min(l.config.produtosPadrao ?? l.max_produtos, l.max_produtos));
      setValidade(textoValidade(l.config.validadeModelo ?? '', data));
    }
  }

  function trocarData(d: string) {
    setData(d);
    if (layout) setValidade(textoValidade(layout.config.validadeModelo ?? '', d));
  }

  function mudar(chave: string, parcial: Partial<ItemArte>) {
    setItens((lista) => lista.map((i) => (i.chave === chave ? { ...i, ...parcial } : i)));
  }

  // remove o fundo das fotos novas, uma por vez
  useEffect(() => {
    if (processando.current || !fila.length) return;
    processando.current = true;
    const chave = fila[0];
    (async () => {
      const item = itens.find((i) => i.chave === chave);
      if (item?.fotoOriginalBlob) {
        try {
          const b = await removerFundo(item.fotoOriginalBlob);
          mudar(chave, { fotoBlob: b, fotoUrl: URL.createObjectURL(b), fotoOrigem: 'sem_fundo' });
        } catch (e) {
          setErro('Não consegui tirar o fundo de uma foto: ' + (e as Error).message);
        }
      }
      processando.current = false;
      setFila((f) => f.slice(1));
    })();
  }, [fila, itens]);

  function adicionarArquivos(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const novos = Array.from(arquivos).map((f) => {
      const url = URL.createObjectURL(f);
      const nome = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      return itemVazio({ nome, fotoOriginalBlob: f, fotoBlob: f, fotoOriginalUrl: url, fotoUrl: url });
    });
    setItens((l) => [...l, ...novos]);
    setFila((f) => [...f, ...novos.map((n) => n.chave)]);
  }

  function adicionarDaBiblioteca(prods: Produto[]) {
    setItens((l) => [
      ...l,
      ...prods.map((p) =>
        itemVazio({
          produtoId: p.id, nome: p.nome, descricao: p.descricao ?? '', fotoUrl: p.foto_url,
          fotoOriginalUrl: p.foto_original_url, fotoOrigem: p.foto_origem,
        }),
      ),
    ]);
  }

  function mover(i: number, d: -1 | 1) {
    setItens((l) => {
      const n = [...l];
      const j = i + d;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  }

  const grupos = useMemo(() => agrupar(itens, porArte), [itens, porArte]);
  const pendencias = itens.filter((i) => !i.nome.trim() || !i.precoPor.trim()).length;

  async function salvar() {
    if (!layout) return;
    setErro('');
    setSalvas([]);
    try {
      const prontos: ItemArte[] = [];
      for (let i = 0; i < itens.length; i++) {
        setSalvando(`Salvando produto ${i + 1} de ${itens.length}…`);
        prontos.push(await salvarProduto(itens[i]));
      }
      setItens(prontos);
      const artes = await salvarArtes(layout, agrupar(prontos, porArte), validade, logos, setSalvando);
      setSalvas(artes);
      setSalvando('Montando o zip…');
      await baixarZip(artes.map((a) => ({ nome: a.nome, blob: a.blob })), `artes-${layout.slug ?? 'lote'}-${data}.zip`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando('');
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-semibold">1. Layout</h2>
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          {[{ id: '', nome: 'Todas' }, ...bandeiras].map((b) => (
            <button key={b.id} onClick={() => setBandeira(b.id)}
              className={`rounded-full border px-3 py-1 ${bandeira === b.id ? 'border-slate-900 bg-slate-900 text-white' : ''}`}>
              {b.nome}
            </button>
          ))}
        </div>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {visiveis.map((l) => (
            <button key={l.id} onClick={() => trocarLayout(l.id)}
              className={`w-28 shrink-0 rounded border-2 p-1 text-left text-xs ${layoutId === l.id ? 'border-blue-600' : 'border-transparent'}`}>
              <img src={l.fundo_url} className="w-full rounded" />
              <span className="mt-1 block font-medium">{l.nome}</span>
            </button>
          ))}
          {!visiveis.length && <p className="text-sm text-slate-500">Nenhum layout cadastrado.</p>}
        </div>
        {layout && (
          <label className="mt-2 flex items-center gap-2 text-sm">
            Produtos por arte
            <select className="rounded border px-2 py-1" value={porArte} onChange={(e) => setPorArte(Number(e.target.value))}>
              {Array.from({ length: layout.max_produtos }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
        )}
      </section>

      <section className="rounded-lg bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-semibold">2. Produtos ({itens.length})</h2>
          <input ref={inputArquivos} type="file" accept="image/*" multiple hidden onChange={(e) => { adicionarArquivos(e.target.files); e.target.value = ''; }} />
          <button onClick={() => inputArquivos.current?.click()} className="flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-sm text-white">
            <Upload size={16} /> Enviar fotos
          </button>
          <button onClick={() => setBiblioteca(true)} className="flex items-center gap-1 rounded border px-3 py-1.5 text-sm">
            <Library size={16} /> Da biblioteca
          </button>
        </div>
        <div className="space-y-3">
          {itens.map((it, i) => (
            <div key={it.chave} className="flex flex-col gap-3 rounded border p-3 sm:flex-row">
              <FotoItem item={it} ocupado={fila.includes(it.chave)} aoMudar={(p) => mudar(it.chave, p)} />
              <div className="grid flex-1 grid-cols-2 gap-2">
                <label className="col-span-2 text-xs">Nome<input className={campo} value={it.nome} onChange={(e) => mudar(it.chave, { nome: e.target.value })} /></label>
                <label className="col-span-2 text-xs">Descrição (ex.: 10 unidades)<input className={campo} value={it.descricao} onChange={(e) => mudar(it.chave, { descricao: e.target.value })} /></label>
                <label className="text-xs">Preço "de" (opcional)<input inputMode="decimal" className={campo} placeholder="8,99" value={it.precoDe} onChange={(e) => mudar(it.chave, { precoDe: e.target.value })} /></label>
                <label className="text-xs">Preço "por"<input inputMode="decimal" className={campo} placeholder="5,99" value={it.precoPor} onChange={(e) => mudar(it.chave, { precoPor: e.target.value })} /></label>
                <label className="col-span-2 text-xs">Observação (opcional)<input className={campo} placeholder="Limite de 2 por cliente" value={it.observacao} onChange={(e) => mudar(it.chave, { observacao: e.target.value })} /></label>
              </div>
              <div className="flex gap-1 sm:flex-col">
                <button title="Subir" onClick={() => mover(i, -1)} className="rounded border p-1"><ArrowUp size={16} /></button>
                <button title="Descer" onClick={() => mover(i, 1)} className="rounded border p-1"><ArrowDown size={16} /></button>
                <button title="Remover" onClick={() => setItens((l) => l.filter((x) => x.chave !== it.chave))} className="rounded border p-1 text-red-600"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
          {!itens.length && <p className="text-sm text-slate-500">Envie as fotos dos produtos ou escolha da biblioteca.</p>}
        </div>
      </section>

      {layout?.config.validade && (
        <section className="rounded-lg bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">3. Validade</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input type="date" className="rounded border px-2 py-1 text-sm" value={data} onChange={(e) => trocarData(e.target.value)} />
            <textarea className={`${campo} min-h-[60px]`} value={validade} onChange={(e) => setValidade(e.target.value)} />
          </div>
          <p className="mt-1 text-xs text-slate-500">Use **asteriscos duplos** para negrito.</p>
        </section>
      )}

      {layout && itens.length > 0 && (
        <section className="rounded-lg bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-semibold">4. Prévia ({grupos.length} {grupos.length === 1 ? 'arte' : 'artes'})</h2>
            <button disabled={!!salvando || fila.length > 0 || pendencias > 0} onClick={salvar}
              className="flex items-center gap-2 rounded bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
              {salvando ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
              {salvando || 'Salvar e baixar tudo'}
            </button>
          </div>
          {pendencias > 0 && <p className="mb-2 text-sm text-amber-700">Falta nome ou preço em {pendencias} produto(s).</p>}
          {fila.length > 0 && <p className="mb-2 text-sm text-slate-600">Tirando o fundo de {fila.length} foto(s)…</p>}
          {erro && <p className="mb-2 text-sm text-red-600">{erro}</p>}
          <div className="flex flex-wrap justify-center gap-6">
            {grupos.map((g, gi) => (
              <PreviewArte key={gi} layout={layout} itens={g} validade={validade} logos={logos} largura={300}
                aoAjustar={(idx, ajuste) => mudar(g[idx].chave, { ajuste })} />
            ))}
          </div>
          {salvas.length > 0 && (
            <div className="mt-4 rounded bg-emerald-50 p-3 text-sm">
              <p className="font-semibold">{salvas.length} arte(s) salvas na galeria e baixadas no zip.</p>
              <ul className="mt-1 list-disc pl-5">
                {salvas.map((s) => <li key={s.url}><a className="text-blue-700 underline" href={s.url} target="_blank">{s.nome}</a></li>)}
              </ul>
            </div>
          )}
        </section>
      )}

      {biblioteca && <BibliotecaModal aoFechar={() => setBiblioteca(false)} aoEscolher={(p) => { adicionarDaBiblioteca(p); setBiblioteca(false); }} />}
    </div>
  );
}
