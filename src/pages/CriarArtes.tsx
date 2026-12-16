import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, Download, Eraser, LayoutTemplate, Library, Loader2, Sparkles, Trash2, Upload } from 'lucide-react';
import FotoItem from '../components/FotoItem.tsx';
import PreviewArte from '../components/PreviewArte.tsx';
import BibliotecaModal from '../components/BibliotecaModal.tsx';
import { removerFundo } from '../lib/imagem.ts';
import { identificarProduto } from '../lib/ia.ts';
import { agrupar, textoValidade } from '../lib/formato.ts';
import { baixarZip } from '../lib/arte.ts';
import { apagarRascunho, lerRascunho, salvarRascunho } from '../lib/rascunho.ts';
import { salvarArtes, salvarProduto, type ArteSalva, type useCatalogo } from '../lib/dados.ts';
import { ajusteZero, type ItemArte, type Produto } from '../lib/types.ts';

/** Vem da Galeria ao duplicar uma arte. */
export type Duplicacao = { layoutId: string; itens: ItemArte[]; validade: string; porArte: number };

type Props = {
  catalogo: ReturnType<typeof useCatalogo>;
  duplicacao: Duplicacao | null;
  aoUsarDuplicacao: () => void;
  ativo: boolean;
};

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
  const [porArte, setPorArte] = useState(4);
  const [itens, setItens] = useState<ItemArte[]>([]);
  const [filaFundo, setFilaFundo] = useState<string[]>([]);
  const [filaIA, setFilaIA] = useState<string[]>([]);
  const [usarIA, setUsarIA] = useState(true);
  const [avisoIA, setAvisoIA] = useState('');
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
  const inputArquivos = useRef<HTMLInputElement>(null);
  const tirandoFundo = useRef(false);
  const identificando = useRef(false);
  const largEditor = useLarguraEditor();

  const layout = layouts.find((l) => l.id === layoutId) ?? null;
  const visiveis = layouts.filter((l) => l.ativo && (!bandeira || l.bandeira_id === bandeira));

  const mudar = useCallback((chave: string, parcial: Partial<ItemArte>) => {
    setItens((lista) => lista.map((i) => (i.chave === chave ? { ...i, ...parcial } : i)));
  }, []);

  // rascunho salvo no navegador (o iframe do Hub recarrega ao trocar de ferramenta)
  useEffect(() => {
    lerRascunho().then((r) => {
      if (r && r.itens.length) {
        setLayoutId(r.layoutId);
        setPorArte(r.porArte);
        setData(r.data);
        setValidade(r.validade);
        setItens(r.itens);
      }
      setRascunhoLido(true);
    });
  }, []);
  useEffect(() => {
    if (!rascunhoLido) return;
    const t = setTimeout(() => void salvarRascunho({ layoutId, porArte, data, validade, itens }), 800);
    return () => clearTimeout(t);
  }, [rascunhoLido, layoutId, porArte, data, validade, itens]);

  useEffect(() => {
    if (!duplicacao) return;
    setLayoutId(duplicacao.layoutId);
    setPorArte(duplicacao.porArte);
    setItens(duplicacao.itens.map((i) => ({ ...i, chave: crypto.randomUUID() })));
    setValidade(duplicacao.validade);
    setSalvas([]);
    setArteAtual(0);
    aoUsarDuplicacao();
  }, [duplicacao, aoUsarDuplicacao]);

  useEffect(() => {
    if (layout) setPorArte((p) => Math.min(p, layout.max_produtos));
  }, [layout]);

  /** Mudar a quantidade por arte remonta as posições: os ajustes manuais voltam ao lugar sugerido. */
  function mudarQuantidade(n: number) {
    if (n === porArte) return;
    setPorArte(n);
    setArteAtual(0);
    setItens((l) => l.map((i) => ({ ...i, ajuste: ajusteZero() })));
  }

  function trocarLayout(id: string) {
    setLayoutId(id);
    const l = layouts.find((x) => x.id === id);
    if (l) {
      mudarQuantidade(Math.min(l.config.produtosPadrao ?? l.max_produtos, l.max_produtos));
      setValidade(textoValidade(l.config.validadeModelo ?? '', data));
    }
  }

  function trocarData(d: string) {
    setData(d);
    if (layout) setValidade(textoValidade(layout.config.validadeModelo ?? '', d));
  }

  // tira o fundo das fotos novas, uma por vez
  useEffect(() => {
    if (tirandoFundo.current || !filaFundo.length) return;
    tirandoFundo.current = true;
    const chave = filaFundo[0];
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
      tirandoFundo.current = false;
      setFilaFundo((f) => f.slice(1));
    })();
  }, [filaFundo, itens, mudar]);

  // lê a embalagem com IA e preenche nome/descrição vazios, uma por vez (em paralelo com o fundo)
  useEffect(() => {
    if (identificando.current || !filaIA.length) return;
    identificando.current = true;
    const chave = filaIA[0];
    (async () => {
      const item = itens.find((i) => i.chave === chave);
      const foto = item?.fotoOriginalBlob;
      if (item && foto) {
        try {
          const r = await identificarProduto(foto);
          setItens((lista) =>
            lista.map((i) =>
              i.chave === chave ? { ...i, nome: i.nome.trim() ? i.nome : r.nome, descricao: i.descricao.trim() ? i.descricao : r.descricao } : i,
            ),
          );
        } catch (e) {
          const msg = (e as Error).message;
          if (/chave|ligada/i.test(msg)) {
            setUsarIA(false);
            setAvisoIA('A leitura automática do produto liga quando a chave da OpenAI for cadastrada. Por enquanto, digite o nome.');
            setFilaIA([]);
          } else setAvisoIA('Não consegui ler um produto: ' + msg);
        }
      }
      identificando.current = false;
      setFilaIA((f) => f.slice(1));
    })();
  }, [filaIA, itens]);

  const adicionarArquivos = useCallback(
    (arquivos: File[]) => {
      const imagens = arquivos.filter((f) => f.type.startsWith('image/'));
      if (!imagens.length) return;
      const novos = imagens.map((f) => {
        const url = URL.createObjectURL(f);
        return itemVazio({ nome: usarIA ? '' : nomeDoArquivo(f.name), fotoOriginalBlob: f, fotoBlob: f, fotoOriginalUrl: url, fotoUrl: url });
      });
      setItens((l) => [...l, ...novos]);
      setFilaFundo((f) => [...f, ...novos.map((n) => n.chave)]);
      if (usarIA) setFilaIA((f) => [...f, ...novos.map((n) => n.chave)]);
      setSalvas([]);
    },
    [usarIA],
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
    setFilaFundo([]);
    setFilaIA([]);
    setArteAtual(0);
    await apagarRascunho();
  }

  const grupos = useMemo(() => agrupar(itens, porArte), [itens, porArte]);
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

  const ocupado = filaFundo.length > 0 || filaIA.length > 0;

  return (
    <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
      {/* coluna de dados */}
      <div className="min-w-0 flex-1 space-y-5">
        <section className="cartao p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-sm font-semibold">Layout</h2>
            {[{ id: '', nome: 'Todas' }, ...bandeiras].map((b) => (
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
                <span className="block truncate text-texto-fraco">{bandeiras.find((b) => b.id === l.bandeira_id)?.nome}</span>
              </button>
            ))}
            {!visiveis.length && <p className="text-sm text-texto-suave">Nenhum layout cadastrado. Cadastre na aba Layouts.</p>}
          </div>
          {layout && (
            <div className="mt-3 flex flex-wrap items-end gap-4 border-t border-borda pt-3">
              <div className="text-sm">
                <span className="rotulo">Produtos por arte</span>
                <div className="flex gap-1">
                  {Array.from({ length: layout.max_produtos }, (_, i) => i + 1).map((n) => (
                    <button key={n} onClick={() => mudarQuantidade(n)} className={`btn btn-sm w-8 ${porArte === n ? 'btn-primario' : 'btn-secundario'}`}>{n}</button>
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
            <label className={`chip cursor-pointer ${usarIA ? 'chip-roxo' : 'chip-info'}`} title="Lê a embalagem e preenche nome e descrição">
              <input type="checkbox" className="accent-violet-500" checked={usarIA} onChange={(e) => { setUsarIA(e.target.checked); setAvisoIA(''); }} />
              <Sparkles size={12} /> Preencher com IA
            </label>
            <input ref={inputArquivos} type="file" accept="image/*" multiple hidden
              onChange={(e) => { adicionarArquivos(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
            <button onClick={() => inputArquivos.current?.click()} className="btn btn-primario"><Upload size={16} /> Enviar fotos</button>
            <button onClick={() => setBiblioteca(true)} className="btn btn-secundario"><Library size={16} /> Biblioteca</button>
            {itens.length > 0 && <button onClick={novaLeva} className="btn btn-fantasma" title="Limpar a tela para uma nova leva"><Eraser size={16} /> Nova leva</button>}
          </div>
          {avisoIA && <p className="mb-3 rounded-md border border-chip-atencao-borda bg-chip-atencao-fundo px-3 py-2 text-xs text-chip-atencao-texto">{avisoIA}</p>}

          {!itens.length && (
            <button onClick={() => inputArquivos.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-borda px-4 py-10 text-sm text-texto-suave hover:bg-superficie-hover">
              <ClipboardPaste size={22} />
              <span><b className="text-texto">Ctrl+V</b> para colar a imagem copiada da internet, arraste as fotos para cá ou clique para enviar.</span>
              <span className="text-xs text-texto-fraco">O fundo sai sozinho{usarIA ? ' e o nome é preenchido pela IA' : ''}. Você confere e coloca o preço.</span>
            </button>
          )}

          <div className="space-y-3">
            {itens.map((it, i) => {
              const lendo = filaIA.includes(it.chave);
              return (
                <div key={it.chave} className="flex flex-col gap-3 rounded-lg border border-borda p-3 sm:flex-row">
                  <FotoItem item={it} ocupado={filaFundo.includes(it.chave)} aoMudar={(p) => mudar(it.chave, p)} />
                  <div className="grid flex-1 grid-cols-2 content-start gap-2">
                    <label className="col-span-2">
                      <span className="rotulo flex items-center gap-1">Nome {lendo && <><Loader2 size={11} className="animate-spin" /> lendo a embalagem…</>}</span>
                      <input className="campo" value={it.nome} onChange={(e) => mudar(it.chave, { nome: e.target.value })} />
                    </label>
                    <label className="col-span-2">
                      <span className="rotulo">Descrição (ex.: 90g, C/16 Unidades)</span>
                      <input className="campo" value={it.descricao} onChange={(e) => mudar(it.chave, { descricao: e.target.value })} />
                    </label>
                    <label>
                      <span className="rotulo">Preço "de" (opcional)</span>
                      <input inputMode="decimal" className="campo" placeholder="8,99" value={it.precoDe} onChange={(e) => mudar(it.chave, { precoDe: e.target.value })} />
                    </label>
                    <label>
                      <span className="rotulo">Preço "por"</span>
                      <input inputMode="decimal" className={`campo ${!it.precoPor.trim() ? 'border-chip-atencao-borda' : ''}`} placeholder="5,99" value={it.precoPor} onChange={(e) => mudar(it.chave, { precoPor: e.target.value })} />
                    </label>
                    <label className="col-span-2">
                      <span className="rotulo">Observação (opcional)</span>
                      <input className="campo" placeholder="Limite de 2 por cliente" value={it.observacao} onChange={(e) => mudar(it.chave, { observacao: e.target.value })} />
                    </label>
                  </div>
                  <div className="flex gap-1 sm:flex-col">
                    <button title="Subir" onClick={() => mover(i, -1)} className="btn btn-sm btn-fantasma p-1.5"><ArrowUp size={16} /></button>
                    <button title="Descer" onClick={() => mover(i, 1)} className="btn btn-sm btn-fantasma p-1.5"><ArrowDown size={16} /></button>
                    <button title="Tirar da leva" onClick={() => setItens((l) => l.filter((x) => x.chave !== it.chave))} className="btn btn-sm btn-fantasma p-1.5 text-chip-critico-texto"><Trash2 size={16} /></button>
                  </div>
                </div>
              );
            })}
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
            <button disabled={!layout || !itens.length || !!salvando || ocupado || pendencias > 0} onClick={salvar} className="btn btn-sucesso">
              {salvando ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />}
              {salvando || 'Salvar e baixar tudo'}
            </button>
          </div>
          {pendencias > 0 && <p className="mb-2 text-xs text-chip-atencao-texto">Falta nome ou preço em {pendencias} produto(s).</p>}
          {ocupado && <p className="mb-2 text-xs text-texto-suave">Preparando {Math.max(filaFundo.length, filaIA.length)} foto(s)…</p>}
          {erro && <p className="mb-2 text-xs text-chip-critico-texto">{erro}</p>}

          {!layout && <p className="py-16 text-center text-sm text-texto-suave" style={{ width: largEditor }}>Escolha um layout para ver a arte.</p>}
          {layout && !itens.length && <img src={layout.fundo_url} className="rounded-lg opacity-60" style={{ width: largEditor }} />}
          {layout && grupos.length > 0 && (
            <div className="flex gap-3">
              <PreviewArte
                key={atual}
                layout={layout} itens={grupos[atual]} validade={validade} logos={logos} largura={largEditor}
                mostrarGuias={mostrarGuias}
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
