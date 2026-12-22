import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, Download, Eraser, FolderPlus, LayoutTemplate, Library, Loader2, Lock, PencilLine, RotateCcw, Scissors, Trash2, Undo2, Unlock, Upload, X } from 'lucide-react';
import BotoesAlinhar from '../components/BotoesAlinhar.tsx';
import FotoItem, { calcularSemFundo } from '../components/FotoItem.tsx';
import PreviewArte from '../components/PreviewArte.tsx';
import BibliotecaModal from '../components/BibliotecaModal.tsx';
import { capacidades, dividir, mudarCapacidade, textoValidade } from '../lib/formato.ts';
import { baixarZip } from '../lib/arte.ts';
import { apagarRascunho, lerRascunho, salvarRascunho } from '../lib/rascunho.ts';
import { criarPasta, salvarArtes, salvarProduto, usePastas, type ArteSalva, type useCatalogo } from '../lib/dados.ts';
import { aplicarGuias, aplicarMarca } from '../lib/marca.ts';
import { ajusteZero, normalizarAjuste, zerarPosicoes, type Alinhamento, type ItemArte, type GuiasArte, type LayoutConfig, type Marca, type Produto, type Zona } from '../lib/types.ts';
import { alinhamentoPadrao } from '../lib/render.ts';
import { supabase } from '../lib/supabase.ts';

/** Vem da Galeria ao duplicar uma arte. */
export type Duplicacao = { layoutId: string; itens: ItemArte[]; validade: string; porArte: number; editarId?: string | null; pastaId?: string | null; marca?: Marca | null; guias?: GuiasArte | null };

type Props = {
  catalogo: ReturnType<typeof useCatalogo>;
  duplicacao: Duplicacao | null;
  aoUsarDuplicacao: () => void;
  ativo: boolean;
};

/** Valor do filtro para layouts sem bandeira. */
const SEM_BANDEIRA = '__sem';

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function itemVazio(parcial: Partial<ItemArte>): ItemArte {
  return {
    chave: crypto.randomUUID(), produtoId: null, nome: '', descricao: '', precoDe: '', precoPor: '', observacao: '',
    fotoUrl: null, fotoOriginalUrl: null, fotoOrigem: 'original', ajuste: ajusteZero(), ...parcial,
  };
}

/** Nome tirado do arquivo, só se parecer um nome de verdade (não "IMG_2033" ou "image"). */
function nomeDoArquivo(nome: string) {
  const base = nome.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  if (/^(img|image|imagem|whatsapp|download|photo|foto|dsc|screenshot|captura|pxl|unnamed|colada)\b/i.test(base) || /^\d/.test(base)) return '';
  return base;
}

function useLarguraEditor() {
  const calc = () => Math.round(Math.max(300, Math.min(470, ((window.innerHeight - 250) * 900) / 1600)));
  const [l, setL] = useState(calc);
  useEffect(() => {
    const f = () => setL(calc());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return l;
}

export default function CriarArtes({ catalogo, duplicacao, aoUsarDuplicacao, ativo }: Props) {
  const { bandeiras, layouts, logos } = catalogo;
  const [bandeira, setBandeira] = useState<string>('');
  const [layoutId, setLayoutId] = useState('');
  /** Padrão para as artes novas; caps guarda as quantidades escolhidas arte por arte. */
  const [porArte, setPorArte] = useState(4);
  const [caps, setCaps] = useState<number[]>([]);
  const [itens, setItens] = useState<ItemArte[]>([]);
  const [tirandoFundo, setTirandoFundo] = useState<string[]>([]);
  const [editarId, setEditarId] = useState<string | null>(null);
  const [pastaId, setPastaId] = useState<string | null>(null);
  /** Bandeira trocada nesta arte (vem da galeria). */
  const [marca, setMarca] = useState<Marca | null>(null);
  const { pastas, recarregar: recarregarPastas } = usePastas();
  const [data, setData] = useState(hoje());
  const [validade, setValidade] = useState('');
  const [biblioteca, setBiblioteca] = useState(false);
  const [salvando, setSalvando] = useState('');
  const [erro, setErro] = useState('');
  const [salvas, setSalvas] = useState<ArteSalva[]>([]);
  const [arteAtual, setArteAtual] = useState(0);
  const [rascunhoLido, setRascunhoLido] = useState(false);
  const [mostrarGuias, setMostrarGuias] = useState(true);
  const [arrastandoArquivo, setArrastandoArquivo] = useState(false);
  const [travadas, setTravadas] = useState(false);
  const [estadoGuias, setEstadoGuias] = useState<'' | 'salvando' | 'salvo'>('');
  const inputArquivos = useRef<HTMLInputElement>(null);
  const largEditor = useLarguraEditor();

  const layoutBase = layouts.find((l) => l.id === layoutId) ?? null;
  /** Guias próprias da arte aberta da galeria (null = usa e muda as do layout). */
  const [zonasArte, setZonasArte] = useState<Record<string, Zona[] | null> | null>(null);
  const layout = useMemo(() => layoutBase && aplicarGuias(aplicarMarca(layoutBase, marca), zonasArte), [layoutBase, marca, zonasArte]);
  const visiveis = layouts.filter((l) => l.ativo && (!bandeira || (l.bandeira_id ?? SEM_BANDEIRA) === bandeira));

  const mudar = useCallback((chave: string, parcial: Partial<ItemArte>) => {
    setItens((lista) => lista.map((i) => (i.chave === chave ? { ...i, ...parcial } : i)));
  }, []);

  // rascunho salvo no navegador (o iframe do Hub recarrega ao trocar de ferramenta)
  useEffect(() => {
    lerRascunho().then((r) => {
      if (r && r.itens.length) {
        setEditarId(r.editarId ?? null);
        setPastaId(r.pastaId ?? null);
        setMarca(r.marca ?? null);
        setLayoutId(r.layoutId);
        setPorArte(r.porArte);
        setCaps(r.caps ?? []);
        setZonasArte(r.zonasArte ?? null);
        setData(r.data);
        setValidade(r.validade);
        setItens(r.itens);
      }
      setRascunhoLido(true);
    });
  }, []);
  useEffect(() => {
    if (!rascunhoLido) return;
    const t = setTimeout(() => void salvarRascunho({ editarId, pastaId, marca, layoutId, porArte, caps, zonasArte, data, validade, itens }), 800);
    return () => clearTimeout(t);
  }, [rascunhoLido, editarId, pastaId, marca, layoutId, porArte, caps, zonasArte, data, validade, itens]);

  useEffect(() => {
    if (!duplicacao) return;
    setLayoutId(duplicacao.layoutId);
    setPorArte(duplicacao.porArte);
    setCaps([]);
    setZonasArte(duplicacao.guias ? { [String(duplicacao.itens.length)]: duplicacao.guias.zonas } : {});
    setItens(duplicacao.itens.map((i) => ({ ...i, chave: crypto.randomUUID() })));
    setValidade(duplicacao.validade);
    setEditarId(duplicacao.editarId ?? null);
    setPastaId(duplicacao.pastaId ?? null);
    setMarca(duplicacao.marca ?? null);
    setSalvas([]);
    setArteAtual(0);
    void recarregarPastas(); // a pasta pode ter sido criada agora, na galeria
    aoUsarDuplicacao();
  }, [duplicacao, aoUsarDuplicacao, recarregarPastas]);

  useEffect(() => {
    if (layout) setPorArte((p) => Math.min(p, layout.max_produtos));
  }, [layout]);

  /** Mudar a quantidade por arte remonta as posições: os ajustes manuais voltam ao lugar sugerido. */
  function mudarQuantidade(n: number) {
    if (n === porArte && !caps.length) return;
    setPorArte(n);
    setCaps([]);
    setArteAtual(0);
    setItens((l) => l.map((i) => ({ ...i, ajuste: zerarPosicoes(i.ajuste) })));
  }

  /** Muda a quantidade só da arte aberta. As artes que não mudaram ficam como estão. */
  function mudarQuantidadeDaArte(n: number) {
    const antes = capacidades(caps, itens.length, porArte);
    const depois = mudarCapacidade(antes, itens.length, atual, n);
    // produto que mudou de lugar ou de vizinhança volta à posição sugerida
    const lugar = (c: number[]) => dividir(itens, c).flatMap((g) => g.map((_, i) => `${g.length}-${i}`));
    const a = lugar(antes);
    const b = lugar(capacidades(depois, itens.length, porArte));
    setCaps(depois);
    setItens((l) => l.map((it, i) => (a[i] === b[i] ? it : { ...it, ajuste: zerarPosicoes(it.ajuste) })));
  }

  /** Tira o produto sem puxar os das outras artes para o lugar dele. */
  function tirarProduto(i: number) {
    const c = capacidades(caps, itens.length, porArte);
    let fim = 0;
    const arte = c.findIndex((x) => (fim += x) > i);
    if (arte < c.length - 1) setCaps(c.map((x, k) => (k === arte ? x - 1 : x)).filter((x) => x > 0));
    setItens((l) => l.filter((_, k) => k !== i));
  }

  function trocarLayout(id: string) {
    setLayoutId(id);
    setMarca(null);
    setZonasArte((z) => (z ? {} : null)); // arte aberta da galeria continua sem mexer nas guias do layout
    const l = layouts.find((x) => x.id === id);
    if (l) {
      // quantidades escolhidas arte por arte continuam, se couberem no layout novo
      if (!caps.length || caps.some((c) => c > l.max_produtos)) mudarQuantidade(Math.min(l.config.produtosPadrao ?? l.max_produtos, l.max_produtos));
      setValidade(textoValidade(l.config.validadeModelo ?? '', data));
    }
  }

  function trocarData(d: string) {
    setData(d);
    if (layout) setValidade(textoValidade(layout.config.validadeModelo ?? '', d));
  }

  /** Tira o fundo de todas as fotos que ainda estão originais, uma por vez (a tela continua livre entre uma e outra). */
  async function tirarFundoDeTodas() {
    const pendentes = itens.filter((i) => i.fotoOrigem === 'original' && (i.fotoOriginalBlob || i.fotoOriginalUrl || i.fotoUrl));
    setTirandoFundo(pendentes.map((i) => i.chave));
    for (const it of pendentes) {
      try {
        if (it.fotoSemFundoUrl) mudar(it.chave, { fotoUrl: it.fotoSemFundoUrl, fotoBlob: it.fotoSemFundoBlob ?? null, fotoOrigem: 'sem_fundo' });
        else mudar(it.chave, await calcularSemFundo(it));
      } catch (e) {
        setErro('Não consegui tirar o fundo de uma foto: ' + (e as Error).message);
      }
      setTirandoFundo((f) => f.filter((c) => c !== it.chave));
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  const adicionarArquivos = useCallback(
    (arquivos: File[]) => {
      const imagens = arquivos.filter((f) => f.type.startsWith('image/'));
      if (!imagens.length) return;
      // entra a foto original na hora; tirar o fundo é por botão
      const novos = imagens.map((f) => {
        const url = URL.createObjectURL(f);
        return itemVazio({ nome: nomeDoArquivo(f.name), fotoOriginalBlob: f, fotoBlob: f, fotoOriginalUrl: url, fotoUrl: url });
      });
      setItens((l) => [...l, ...novos]);
      setSalvas([]);
    },
    [],
  );

  // Ctrl+V cola a imagem copiada da internet (texto colado nos campos continua normal)
  useEffect(() => {
    if (!ativo) return;
    const aoColar = (e: ClipboardEvent) => {
      const arquivos = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (!arquivos.length) return;
      e.preventDefault();
      adicionarArquivos(arquivos.map((f, i) => new File([f], f.name || `colada-${Date.now()}-${i}.png`, { type: f.type })));
    };
    window.addEventListener('paste', aoColar);
    return () => window.removeEventListener('paste', aoColar);
  }, [ativo, adicionarArquivos]);

  // arrastar arquivos para qualquer lugar da tela
  useEffect(() => {
    if (!ativo) return;
    const temArquivo = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    let contador = 0;
    const entrar = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      contador++;
      setArrastandoArquivo(true);
    };
    const sair = () => {
      contador = Math.max(0, contador - 1);
      if (!contador) setArrastandoArquivo(false);
    };
    const sobre = (e: DragEvent) => {
      if (temArquivo(e)) e.preventDefault();
    };
    const soltar = (e: DragEvent) => {
      if (!temArquivo(e)) return;
      e.preventDefault();
      contador = 0;
      setArrastandoArquivo(false);
      adicionarArquivos(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener('dragenter', entrar);
    window.addEventListener('dragleave', sair);
    window.addEventListener('dragover', sobre);
    window.addEventListener('drop', soltar);
    return () => {
      window.removeEventListener('dragenter', entrar);
      window.removeEventListener('dragleave', sair);
      window.removeEventListener('dragover', sobre);
      window.removeEventListener('drop', soltar);
    };
  }, [ativo, adicionarArquivos]);

  function adicionarDaBiblioteca(prods: Produto[]) {
    setItens((l) => [
      ...l,
      ...prods.map((p) =>
        itemVazio({
          produtoId: p.id, nome: p.nome, descricao: p.descricao ?? '', fotoUrl: p.foto_url,
          fotoOriginalUrl: p.foto_original_url, fotoOrigem: p.foto_origem,
          fotoSemFundoUrl: p.foto_origem === 'sem_fundo' ? p.foto_url : null,
          fotoIaUrl: p.foto_origem === 'ia' ? p.foto_url : null,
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

  async function novaLeva() {
    if (itens.length && !confirm('Começar uma nova leva? Os produtos desta tela saem (as artes já salvas continuam na galeria).')) return;
    setItens([]);
    setSalvas([]);
    setTirandoFundo([]);
    setEditarId(null);
    setMarca(null);
    setCaps([]);
    setZonasArte(null);
    setArteAtual(0);
    await apagarRascunho();
  }

  const grupos = useMemo(() => dividir(itens, capacidades(caps, itens.length, porArte)), [itens, caps, porArte]);
  const atual = Math.min(arteAtual, Math.max(0, grupos.length - 1));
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
      const artes = await salvarArtes(layout, dividir(prontos, capacidades(caps, prontos.length, porArte)), validade, logos, setSalvando, { pastaId, editarId, marca });
      setSalvas(artes);
      setEditarId(null);
      setSalvando('Montando o zip…');
      await baixarZip(artes.map((a) => ({ nome: a.nome, blob: a.blob })), `artes-${layout.slug ?? 'lote'}-${data}.zip`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando('');
    }
  }

  const ocupado = tirandoFundo.length > 0;
  const nAtual = grupos[atual]?.length ?? porArte;
  const capAtual = capacidades(caps, itens.length, porArte)[atual] ?? 0;
  const guiasSalvas = !!layout?.config.zonas?.[String(nAtual)];

  // gravação das guias no layout: espera um instante para juntar vários movimentos numa gravação só
  const gravacao = useRef<{ t: ReturnType<typeof setTimeout>; id: string } | null>(null);
  const [desfazer, setDesfazer] = useState<{ layoutId: string; proprias: boolean; n: string; zonas: Zona[] | null }[]>([]);

  function gravarConfig(id: string, config: LayoutConfig) {
    catalogo.trocarConfig(id, config);
    setEstadoGuias('salvando');
    if (gravacao.current?.id === id) clearTimeout(gravacao.current.t);
    const t = setTimeout(async () => {
      const { error } = await supabase.from('layouts').update({ config, updated_at: new Date().toISOString() }).eq('id', id);
      setEstadoGuias(error ? '' : 'salvo');
      if (error) setErro('Não consegui salvar as guias: ' + error.message);
    }, 400);
    gravacao.current = { t, id };
  }

  /** Aplica guias para artes com n produtos: na arte aberta da galeria ou no layout. zonas null = automático. */
  function aplicarZonas(n: string, zonas: Zona[] | null) {
    if (!layoutBase) return;
    if (zonasArte) return setZonasArte({ ...zonasArte, [n]: zonas });
    const todas = { ...(layoutBase.config.zonas ?? {}) };
    if (zonas) todas[n] = zonas;
    else delete todas[n];
    gravarConfig(layoutBase.id, { ...layoutBase.config, zonas: todas });
  }

  function mudarGuias(zonas: Zona[] | null) {
    if (!layoutBase || !layout) return;
    const n = String(nAtual);
    setDesfazer((d) => [...d.slice(-29), { layoutId: layoutBase.id, proprias: !!zonasArte, n, zonas: layout.config.zonas?.[n] ?? null }]);
    aplicarZonas(n, zonas);
  }

  const podeDesfazer = desfazer.length > 0 && desfazer[desfazer.length - 1].layoutId === layoutId && desfazer[desfazer.length - 1].proprias === !!zonasArte;
  function desfazerGuia() {
    const u = desfazer[desfazer.length - 1];
    setDesfazer((d) => d.slice(0, -1));
    aplicarZonas(u.n, u.zonas);
  }
  // abrir outra arte da galeria começa um histórico novo
  useEffect(() => {
    setDesfazer([]);
  }, [editarId, layoutId]);

  /** Botões de alinhamento ao lado do campo de texto. */
  function alinhar(it: ItemArte, n: number, pos: number, parte: 'nome' | 'descricao' | 'obs') {
    const aj = normalizarAjuste(it.ajuste);
    const valor: Alinhamento = aj[parte].al ?? alinhamentoPadrao(parte, n, layout?.config.zonas?.[String(n)]?.[pos]);
    return <BotoesAlinhar valor={valor} aoMudar={(al) => mudar(it.chave, { ajuste: { ...aj, [parte]: { ...aj[parte], al } } })} />;
  }

  async function escolherPasta(valor: string) {
    if (valor !== '__nova') return setPastaId(valor || null);
    const nome = prompt('Nome da pasta (ex.: Festival do Bebê)');
    if (!nome?.trim()) return;
    try {
      const p = await criarPasta(nome);
      await recarregarPastas();
      setPastaId(p.id);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
      {/* coluna de dados */}
      <div className="min-w-0 flex-1 space-y-5">
        <section className="cartao p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-sm font-semibold">Layout</h2>
            {[{ id: '', nome: 'Todas' }, ...bandeiras, { id: SEM_BANDEIRA, nome: 'Sem bandeira' }].map((b) => (
              <button key={b.id} onClick={() => setBandeira(b.id)}
                className={`btn btn-sm ${bandeira === b.id ? 'btn-primario' : 'btn-secundario'}`}>{b.nome}</button>
            ))}
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {visiveis.map((l) => (
              <button key={l.id} onClick={() => trocarLayout(l.id)} title={l.nome}
                className={`w-[92px] shrink-0 rounded-lg border-2 p-1 text-left text-xs transition-colors ${layoutId === l.id ? 'border-blue-500 bg-superficie-hover' : 'border-transparent hover:bg-superficie-hover'}`}>
                <img src={l.fundo_url} className="w-full rounded" />
                <span className="mt-1 block truncate font-medium">{l.nome}</span>
                <span className="block truncate text-texto-fraco">{bandeiras.find((b) => b.id === l.bandeira_id)?.nome ?? 'Sem bandeira'}</span>
              </button>
            ))}
            {!visiveis.length && <p className="text-sm text-texto-suave">Nenhum layout aqui. Cadastre na aba Layouts.</p>}
          </div>
          {layout && (
            <div className="mt-3 flex flex-wrap items-end gap-4 border-t border-borda pt-3">
              <div className="text-sm">
                <span className="rotulo">Produtos por arte (em todas)</span>
                <div className="flex gap-1">
                  {Array.from({ length: layout.max_produtos }, (_, i) => i + 1).map((n) => (
                    <button key={n} onClick={() => mudarQuantidade(n)} className={`btn btn-sm w-8 ${porArte === n && !caps.length ? 'btn-primario' : 'btn-secundario'}`}>{n}</button>
                  ))}
                </div>
              </div>
              {layout.config.validade && (
                <label className="text-sm">
                  <span className="rotulo">Data da oferta</span>
                  <input type="date" className="campo w-auto py-1" value={data} onChange={(e) => trocarData(e.target.value)} />
                </label>
              )}
              {layout.config.validade && (
                <label className="min-w-[240px] flex-1 text-sm">
                  <span className="rotulo">Texto da validade (**negrito**)</span>
                  <textarea rows={1} className="campo py-1" value={validade} onChange={(e) => setValidade(e.target.value)} />
                </label>
              )}
            </div>
          )}
        </section>

        <section className="cartao p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-sm font-semibold">Produtos <span className="text-texto-fraco">({itens.length})</span></h2>
            <input ref={inputArquivos} type="file" accept="image/*" multiple hidden
              onChange={(e) => { adicionarArquivos(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
            <button onClick={() => inputArquivos.current?.click()} className="btn btn-primario"><Upload size={16} /> Enviar fotos</button>
            <button onClick={() => setBiblioteca(true)} className="btn btn-secundario"><Library size={16} /> Biblioteca</button>
            {itens.some((i) => i.fotoOrigem === 'original') && (
              <button onClick={tirarFundoDeTodas} disabled={ocupado} className="btn btn-secundario" title="Tira o fundo de todas as fotos originais (grátis)">
                <Scissors size={16} /> Tirar o fundo de todas
              </button>
            )}
            {itens.length > 0 && <button onClick={novaLeva} className="btn btn-fantasma" title="Limpar a tela para uma nova leva"><Eraser size={16} /> Nova leva</button>}
          </div>
          {editarId && (
            <div className="mb-3 flex items-center gap-2 rounded-md border border-chip-info-borda bg-chip-info-fundo px-3 py-2 text-xs text-chip-info-texto">
              <PencilLine size={14} /> Editando uma arte da galeria. Ao salvar, ela é substituída.
              <button className="ml-auto inline-flex items-center gap-1 underline" onClick={novaLeva}><X size={12} /> Cancelar edição</button>
            </div>
          )}

          {!itens.length && (
            <button onClick={() => inputArquivos.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-borda px-4 py-10 text-sm text-texto-suave hover:bg-superficie-hover">
              <ClipboardPaste size={22} />
              <span><b className="text-texto">Ctrl+V</b> para colar a imagem copiada da internet, arraste as fotos para cá ou clique para enviar.</span>
              <span className="text-xs text-texto-fraco">A foto entra como está. Para tirar o fundo, use o botão "Sem fundo" de cada produto ou "Tirar o fundo de todas".</span>
            </button>
          )}

          <div className="space-y-3">
            {grupos.map((g, gi) => (
              <div key={gi} className="space-y-3">
                {grupos.length > 1 && (
                  <button onClick={() => setArteAtual(gi)} className={`flex w-full items-center gap-2 text-left text-xs font-semibold ${gi === atual ? 'text-blue-500' : 'text-texto-suave hover:text-texto'}`}>
                    Arte {gi + 1} <span className="font-normal">· {g.length} produto(s)</span>
                  </button>
                )}
                {g.map((it, pos) => {
                  const i = itens.indexOf(it);
              return (
                <div key={it.chave} className="flex flex-col gap-3 rounded-lg border border-borda p-3 sm:flex-row">
                  <FotoItem item={it} ocupado={tirandoFundo.includes(it.chave)} aoMudar={(p) => mudar(it.chave, p)} />
                  <div className="grid flex-1 grid-cols-2 content-start gap-2">
                    <div className="col-span-2">
                      <div className="mb-1 flex items-end justify-between gap-2">
                        <span className="text-xs text-texto-suave">Nome</span>
                        {alinhar(it, g.length, pos, 'nome')}
                      </div>
                      <input aria-label="Nome" className="campo" value={it.nome} onChange={(e) => mudar(it.chave, { nome: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <div className="mb-1 flex items-end justify-between gap-2">
                        <span className="text-xs text-texto-suave">Descrição (ex.: 90g, C/16 Unidades)</span>
                        {alinhar(it, g.length, pos, 'descricao')}
                      </div>
                      <input aria-label="Descrição (ex.: 90g, C/16 Unidades)" className="campo" value={it.descricao} onChange={(e) => mudar(it.chave, { descricao: e.target.value })} />
                    </div>
                    <label>
                      <span className="rotulo">Preço "de" (opcional)</span>
                      <input inputMode="decimal" className="campo" placeholder="8,99" value={it.precoDe} onChange={(e) => mudar(it.chave, { precoDe: e.target.value })} />
                    </label>
                    <label>
                      <span className="rotulo">Preço "por"</span>
                      <input inputMode="decimal" className={`campo ${!it.precoPor.trim() ? 'border-chip-atencao-borda' : ''}`} placeholder="5,99" value={it.precoPor} onChange={(e) => mudar(it.chave, { precoPor: e.target.value })} />
                    </label>
                    <div className="col-span-2">
                      <div className="mb-1 flex items-end justify-between gap-2">
                        <span className="text-xs text-texto-suave">Observação (opcional)</span>
                        {alinhar(it, g.length, pos, 'obs')}
                      </div>
                      <input aria-label="Observação (opcional)" className="campo" placeholder="Limite de 2 por cliente" value={it.observacao} onChange={(e) => mudar(it.chave, { observacao: e.target.value })} />
                    </div>
                  </div>
                  <div className="flex gap-1 sm:flex-col">
                    <button title="Subir" onClick={() => mover(i, -1)} className="btn btn-sm btn-fantasma p-1.5"><ArrowUp size={16} /></button>
                    <button title="Descer" onClick={() => mover(i, 1)} className="btn btn-sm btn-fantasma p-1.5"><ArrowDown size={16} /></button>
                    <button title="Tirar da leva" onClick={() => tirarProduto(i)} className="btn btn-sm btn-fantasma p-1.5 text-chip-critico-texto"><Trash2 size={16} /></button>
                  </div>
                </div>
              );
            })}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* coluna da arte */}
      <aside className="w-full xl:sticky xl:top-4 xl:w-auto">
        <div className="cartao p-4">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="mr-auto text-sm font-semibold">
              Arte {grupos.length ? `${atual + 1} de ${grupos.length}` : ''}
            </h2>
            <label className={`chip cursor-pointer ${mostrarGuias ? 'chip-info' : ''} border-borda`} title="Mostra onde fica o produto, o nome, a descrição e o preço">
              <input type="checkbox" className="accent-blue-500" checked={mostrarGuias} onChange={(e) => setMostrarGuias(e.target.checked)} />
              <LayoutTemplate size={12} /> Guias
            </label>
            {layout && grupos.length > 0 && (
              <button className="btn btn-sm btn-secundario" onClick={() => setTravadas(!travadas)} aria-pressed={travadas}
                title={travadas ? 'Destravar: mover passa a valer para todas as artes deste tipo' : 'Travar: mover passa a mexer só nesta arte'}>
                {travadas ? <Lock size={13} /> : <Unlock size={13} />} {travadas ? 'Travadas' : 'Destravadas'}
              </button>
            )}
            <button disabled={!layout || !itens.length || !!salvando || ocupado || pendencias > 0} onClick={salvar} className="btn btn-sucesso">
              {salvando ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
              {salvando || (editarId ? 'Salvar alterações' : 'Salvar e baixar tudo')}
            </button>
          </div>
          {layout && grupos.length > 0 && (
            <div className="mb-3 space-y-2" style={{ maxWidth: largEditor + 110 }}>
              <div className="flex flex-wrap items-center gap-2 text-xs text-texto-suave">
                Produtos nesta arte
                <span className="flex gap-1">
                  {Array.from({ length: layout.max_produtos }, (_, k) => k + 1).map((n) => (
                    <button key={n} aria-label={`${n} produto(s) nesta arte`} onClick={() => mudarQuantidadeDaArte(n)} className={`btn btn-sm w-7 px-0 ${nAtual === n ? 'btn-primario' : 'btn-secundario'}`}>{n}</button>
                  ))}
                </span>
                {capAtual > nAtual && <span className="text-texto-fraco">Ainda cabe(m) {capAtual - nAtual}.</span>}
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-texto-fraco">
                <span className="min-w-[200px] flex-1">
                  {travadas
                    ? 'Guias travadas: o que você mover vale só para esta arte.'
                    : zonasArte
                      ? 'Guias destravadas: mudam só esta arte da galeria, não o layout.'
                      : `Guias destravadas: o que você mover fica salvo no layout, para as artes com ${nAtual} produto(s).`}
                  {!travadas && !zonasArte && estadoGuias && <b className="ml-1 text-texto-suave">{estadoGuias === 'salvando' ? 'Salvando…' : 'Salvo.'}</b>}
                </span>
                {podeDesfazer && <button className="btn btn-sm btn-fantasma" onClick={desfazerGuia}><Undo2 size={13} /> Desfazer</button>}
                {guiasSalvas && !travadas && (
                  <button className="btn btn-sm btn-fantasma" title="Volta à montagem automática (dá para desfazer)" onClick={() => mudarGuias(null)}><RotateCcw size={13} /> Automático</button>
                )}
              </div>
            </div>
          )}
          <label className="mb-3 flex items-center gap-2 text-xs text-texto-suave">
            <FolderPlus size={14} /> Pasta na galeria
            <select className="campo w-auto flex-1 py-1 text-xs" value={pastaId ?? ''} onChange={(e) => void escolherPasta(e.target.value)}>
              <option value="">Sem pasta</option>
              {pastas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              <option value="__nova">+ Nova pasta…</option>
            </select>
          </label>
          {pendencias > 0 && <p className="mb-2 text-xs text-chip-atencao-texto">Falta nome ou preço em {pendencias} produto(s).</p>}
          {ocupado && <p className="mb-2 text-xs text-texto-suave">Tirando o fundo de {tirandoFundo.length} foto(s)…</p>}
          {erro && <p className="mb-2 text-xs text-chip-critico-texto">{erro}</p>}

          {!layout && <p className="py-16 text-center text-sm text-texto-suave" style={{ width: largEditor }}>Escolha um layout para ver a arte.</p>}
          {layout && !itens.length && <img src={layout.fundo_url} className="rounded-lg opacity-60" style={{ width: largEditor }} />}
          {layout && grupos.length > 0 && (
            <div className="flex gap-3">
              <PreviewArte
                key={atual}
                layout={layout} itens={grupos[atual]} validade={validade} logos={logos} largura={largEditor}
                mostrarGuias={mostrarGuias}
                aoMudarZonas={travadas ? undefined : mudarGuias}
                aoAjustar={(idx, ajuste) => mudar(grupos[atual][idx].chave, { ajuste })}
              />
              {grupos.length > 1 && (
                <div className="flex max-h-[80vh] flex-col gap-2 overflow-y-auto pr-1">
                  {grupos.map((g, gi) => (
                    <button key={gi} onClick={() => setArteAtual(gi)} title={`Arte ${gi + 1}`}
                      className={`rounded-md border-2 ${gi === atual ? 'border-blue-500' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                      <PreviewArte layout={layout} itens={g} validade={validade} logos={logos} largura={84} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {salvas.length > 0 && (
            <div className="mt-3 rounded-lg border border-chip-sucesso-borda bg-chip-sucesso-fundo p-3 text-xs text-chip-sucesso-texto">
              <p className="font-semibold">{salvas.length} arte(s) salvas na galeria e baixadas no zip.</p>
            </div>
          )}
        </div>
      </aside>

      {arrastandoArquivo && (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-2xl border-2 border-dashed border-blue-500 bg-black/50">
          <p className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Solte as fotos para adicionar</p>
        </div>
      )}

      {biblioteca && <BibliotecaModal aoFechar={() => setBiblioteca(false)} aoEscolher={(p) => { adicionarDaBiblioteca(p); setBiblioteca(false); }} />}
    </div>
  );
}
