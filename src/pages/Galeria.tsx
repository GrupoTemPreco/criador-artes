import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, ChevronRight, Copy, CopyPlus, Download, Folder, FolderOpen, FolderPlus, LayoutTemplate, Loader2, Pencil, PencilLine, Store, Trash2, X } from 'lucide-react';
import Menu, { type OpcaoMenu } from '../components/Menu.tsx';
import { supabase } from '../lib/supabase.ts';
import { baixarBlob, baixarZip, nomeArquivo } from '../lib/arte.ts';
import { buscarArtes, criarPasta, usePastas, type useCatalogo } from '../lib/dados.ts';
import { normalizarAjuste, type Criativo, type ItemArte, type Pasta } from '../lib/types.ts';
import type { Duplicacao } from './CriarArtes.tsx';
import OperacaoMassa, { duplicarIgual, type Operacao, type Troca } from './OperacaoMassa.tsx';

type Props = {
  catalogo: ReturnType<typeof useCatalogo>;
  /** Pasta aberta (null = tela inicial da galeria). Fica no App para não se perder ao editar uma arte e voltar. */
  pastaAberta: string | null;
  aoAbrirPasta: (id: string | null) => void;
  aoDuplicar: (r: Duplicacao) => void;
};

const TROCAS: [Troca, string, string, typeof Copy][] = [
  ['layout', 'Trocar layout', 'Mesmos produtos e preços em outro layout', LayoutTemplate],
  ['validade', 'Trocar validade', 'Mesmas artes com outro prazo', CalendarClock],
  ['bandeira', 'Trocar bandeira', 'Muda a logo e o @ das redes sociais', Store],
  ['nada', 'Duplicar sem trocar nada', 'Cópia igual da pasta', Copy],
];

/** Janela "Duplicar pasta": nome da cópia e o que trocar. */
function DialogoDuplicar({ pasta, quantas, aoFechar, aoEscolher }: { pasta: Pasta; quantas: number; aoFechar: () => void; aoEscolher: (t: Troca, nome: string) => void }) {
  const [nome, setNome] = useState(`${pasta.nome} (cópia)`);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [aoFechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={aoFechar}>
      <div role="dialog" aria-label="Duplicar pasta" className="w-full max-w-md rounded-xl border border-borda bg-superficie-forte p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">Duplicar "{pasta.nome}"</h2>
            <p className="text-xs text-texto-suave">{quantas} arte(s). A pasta original não muda.</p>
          </div>
          <button title="Fechar" className="btn btn-sm btn-fantasma p-1.5" onClick={aoFechar}><X size={16} /></button>
        </div>
        <label className="mb-4 block">
          <span className="rotulo">Nome da pasta nova</span>
          <input autoFocus className="campo" value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <div className="space-y-2">
          {TROCAS.map(([t, titulo, texto, Icone]) => (
            <button key={t} disabled={!nome.trim()} onClick={() => aoEscolher(t, nome.trim())}
              className="flex w-full items-center gap-3 rounded-lg border border-borda p-3 text-left hover:bg-superficie-hover disabled:opacity-50">
              <Icone size={18} className="shrink-0 text-blue-500" />
              <span className="flex-1"><span className="block text-sm font-medium">{titulo}</span><span className="block text-xs text-texto-suave">{texto}</span></span>
              <ArrowRight size={14} className="text-texto-fraco" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Itens salvos -> itens editáveis (a versão escolhida da foto vira a "já pronta"). */
function paraEdicao(itens: ItemArte[]): ItemArte[] {
  return itens.map((i) => ({
    ...i,
    ajuste: normalizarAjuste(i.ajuste),
    fotoSemFundoUrl: i.fotoOrigem === 'sem_fundo' ? i.fotoUrl : null,
    fotoIaUrl: i.fotoOrigem === 'ia' ? i.fotoUrl : null,
  }));
}

export default function Galeria({ catalogo, pastaAberta, aoAbrirPasta, aoDuplicar }: Props) {
  const { layouts, bandeiras } = catalogo;
  const [artes, setArtes] = useState<Criativo[]>([]);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [versao, setVersao] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState('');
  const [trabalho, setTrabalho] = useState('');
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [operacao, setOperacao] = useState<Operacao | null>(null);
  const [duplicando, setDuplicando] = useState<Pasta | null>(null);
  const { pastas, recarregar: recarregarPastas } = usePastas();

  useEffect(() => {
    let vivo = true;
    buscarArtes()
      .then((l) => vivo && (setArtes(l), setErro('')))
      .catch((e) => vivo && setErro((e as Error).message))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [versao]);

  const nomeLayout = (id: string | null) => layouts.find((l) => l.id === id)?.nome ?? 'Layout removido';
  const contagem = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of artes) if (a.pasta_id) c[a.pasta_id] = (c[a.pasta_id] ?? 0) + 1;
    return c;
  }, [artes]);

  const pastaSel = pastas.find((p) => p.id === pastaAberta) ?? null;
  const buscando = !!busca.trim();
  const daPasta = (id: string) => artes.filter((a) => a.pasta_id === id);

  // início: pastas + artes sem pasta. A busca no início procura em todas as artes, inclusive dentro das pastas.
  const filtradas = artes.filter((a) => {
    if (pastaSel ? a.pasta_id !== pastaSel.id : !buscando && a.pasta_id) return false;
    if (!buscando) return true;
    const t = busca.toLowerCase();
    return nomeLayout(a.layout_id).toLowerCase().includes(t) || a.itens.some((i) => i.nome.toLowerCase().includes(t));
  });
  const pastasVisiveis = pastas.filter((p) => !buscando || p.nome.toLowerCase().includes(busca.toLowerCase()));
  const selecionadas = artes.filter((a) => marcadas.has(a.id));

  function abrirPasta(id: string | null) {
    aoAbrirPasta(id);
    setBusca('');
    setMarcadas(new Set());
    setAviso('');
  }

  function alterarEmMassa(titulo: string, lista: Criativo[], extras?: Criativo[]) {
    setAviso('');
    setErro('');
    setOperacao({ tipo: 'alterar', titulo, artes: lista, extras });
  }

  async function duplicarPasta(troca: Troca, nome: string) {
    const pasta = duplicando!;
    setDuplicando(null);
    setErro('');
    setAviso('');
    const lista = daPasta(pasta.id);
    if (troca !== 'nada') return setOperacao({ tipo: 'duplicar', troca, pasta, nomeNovo: nome, artes: lista });
    try {
      const nova = await duplicarIgual(lista, nome, setTrabalho);
      abrirPasta(nova.id);
      setAviso(`Pasta "${nova.nome}" criada com ${lista.length} arte(s).`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setTrabalho('');
      await recarregarPastas();
      setVersao((v) => v + 1);
    }
  }

  async function baixarPasta(p: Pasta) {
    const lista = daPasta(p.id).filter((a) => a.imagem_url);
    setErro('');
    try {
      const arquivos: { nome: string; blob: Blob }[] = [];
      for (let i = 0; i < lista.length; i++) {
        setTrabalho(`Baixando arte ${i + 1} de ${lista.length}…`);
        const resp = await fetch(lista[i].imagem_url!);
        if (!resp.ok) throw new Error(`Não consegui baixar a arte ${i + 1}.`);
        const base = nomeArquivo(lista[i].itens.length === 1 ? lista[i].itens[0].nome : nomeLayout(lista[i].layout_id));
        arquivos.push({ nome: `${String(i + 1).padStart(2, '0')}-${base}.png`, blob: await resp.blob() });
      }
      await baixarZip(arquivos, `${nomeArquivo(p.nome)}.zip`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setTrabalho('');
    }
  }

  function opcoesDaPasta(p: Pasta, dentro: boolean): OpcaoMenu[] {
    const vazia = !contagem[p.id];
    return [
      ...(dentro ? [] : [
        { rotulo: 'Abrir', icone: <FolderOpen size={15} />, aoClicar: () => abrirPasta(p.id) },
        { rotulo: 'Alteração em massa', icone: <CalendarClock size={15} />, desligado: vazia, aoClicar: () => alterarEmMassa(`Alteração em massa: ${p.nome}`, daPasta(p.id)) },
        { rotulo: 'Duplicar pasta', icone: <CopyPlus size={15} />, desligado: vazia, aoClicar: () => setDuplicando(p) },
      ]),
      { rotulo: 'Baixar todas (zip)', icone: <Download size={15} />, desligado: vazia || !!trabalho, aoClicar: () => void baixarPasta(p) },
      { rotulo: 'Renomear', icone: <PencilLine size={15} />, aoClicar: () => void renomear(p.id, p.nome) },
      { rotulo: 'Apagar pasta', icone: <Trash2 size={15} />, perigo: true, aoClicar: () => void apagarPasta(p.id, p.nome) },
    ];
  }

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
      abrirPasta(p.id);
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
    if (pastaAberta === id) abrirPasta(null);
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
      marca: a.marca ?? null,
      guias: a.guias ?? null,
    });
  }

  if (operacao)
    return (
      <OperacaoMassa
        operacao={operacao} catalogo={catalogo}
        aoFechar={(mudou) => { setOperacao(null); if (mudou) { void recarregarPastas(); setVersao((v) => v + 1); } }}
        aoConcluir={(mensagem, pastaId) => {
          setOperacao(null);
          setMarcadas(new Set());
          void recarregarPastas();
          setVersao((v) => v + 1);
          if (pastaId) abrirPasta(pastaId);
          setAviso(mensagem);
        }}
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <nav className="mr-auto flex min-w-0 items-center gap-1 text-lg">
          <button className={`rounded px-1 ${pastaSel ? 'text-texto-suave hover:text-texto' : 'font-semibold'}`} onClick={() => abrirPasta(null)}>Galeria</button>
          {pastaSel && <><ChevronRight size={16} className="shrink-0 text-texto-fraco" /><span className="truncate font-semibold">{pastaSel.nome}</span></>}
        </nav>
        {pastaSel ? (
          <>
            <button className="btn btn-sm btn-secundario" disabled={!contagem[pastaSel.id]} onClick={() => alterarEmMassa(`Alteração em massa: ${pastaSel.nome}`, daPasta(pastaSel.id))}><CalendarClock size={14} /> Alteração em massa</button>
            <button className="btn btn-sm btn-secundario" disabled={!contagem[pastaSel.id] || !!trabalho} onClick={() => setDuplicando(pastaSel)}><CopyPlus size={14} /> Duplicar pasta</button>
            <Menu titulo="Opções da pasta" opcoes={opcoesDaPasta(pastaSel, true)} />
          </>
        ) : (
          <>
            <button className="btn btn-sm btn-secundario" disabled={!artes.length}
              onClick={() => alterarEmMassa('Alteração em massa: artes sem pasta', artes.filter((a) => !a.pasta_id), artes.filter((a) => a.pasta_id))}><CalendarClock size={14} /> Alteração em massa</button>
            <button className="btn btn-sm btn-primario" onClick={novaPasta}><FolderPlus size={14} /> Nova pasta</button>
          </>
        )}
      </div>
      <input placeholder={pastaSel ? 'Buscar nesta pasta' : 'Buscar por produto, layout ou pasta'} className="campo" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
      {trabalho && <p className="flex items-center gap-2 text-sm text-texto-suave"><Loader2 size={14} className="animate-spin" /> {trabalho}</p>}
      {aviso && <p className="rounded-md border border-chip-sucesso-borda bg-chip-sucesso-fundo px-3 py-2 text-sm text-chip-sucesso-texto">{aviso}</p>}

      {!pastaSel && pastasVisiveis.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-texto-suave">Pastas</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {pastasVisiveis.map((p) => (
              <div key={p.id} data-pasta={p.nome} className="cartao flex items-center gap-1 pr-2 hover:bg-superficie-hover">
                <button className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left" onClick={() => abrirPasta(p.id)}>
                  <Folder size={26} className="shrink-0 text-blue-500" fill="currentColor" fillOpacity={0.25} />
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{p.nome}</span><span className="block text-xs text-texto-suave">{contagem[p.id] ?? 0} arte(s)</span></span>
                </button>
                <Menu titulo={`Opções da pasta ${p.nome}`} opcoes={opcoesDaPasta(p, false)} />
              </div>
            ))}
          </div>
        </section>
      )}

      {!pastaSel && <h2 className="text-sm font-semibold text-texto-suave">{buscando ? 'Artes encontradas' : 'Artes sem pasta'}</h2>}
      {selecionadas.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-chip-info-borda bg-superficie-forte px-3 py-2 text-sm shadow-lg">
          <span className="mr-auto">{selecionadas.length} arte(s) marcada(s)</span>
          <button className="btn btn-sm btn-primario" onClick={() => alterarEmMassa('Alteração em massa: artes marcadas', selecionadas)}><CalendarClock size={14} /> Alteração em massa</button>
          <button className="btn btn-sm btn-fantasma" onClick={() => setMarcadas(new Set())}><X size={14} /> Desmarcar</button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {filtradas.map((a) => (
          <div key={a.id} data-arte={a.id} className={`cartao relative p-2 ${marcadas.has(a.id) ? 'ring-2 ring-blue-500' : ''}`}>
            <input type="checkbox" title="Marcar para alteração em massa" aria-label="Marcar arte" className="absolute left-3.5 top-3.5 z-10 h-5 w-5 cursor-pointer accent-blue-600"
              checked={marcadas.has(a.id)}
              onChange={() => setMarcadas((m) => { const n = new Set(m); if (!n.delete(a.id)) n.add(a.id); return n; })} />
            {a.imagem_url && (
              <button className="block w-full" title="Editar esta arte" onClick={() => abrir(a, true)}>
                <img src={a.imagem_url} className="w-full rounded" loading="lazy" />
              </button>
            )}
            <p className="mt-1 truncate text-xs font-medium">{nomeLayout(a.layout_id)}{a.marca && ` · ${bandeiras.find((b) => b.id === a.marca!.bandeira_id)?.nome ?? ''}`}</p>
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
      {duplicando && <DialogoDuplicar pasta={duplicando} quantas={contagem[duplicando.id] ?? 0} aoFechar={() => setDuplicando(null)} aoEscolher={(t, n) => void duplicarPasta(t, n)} />}
      {!filtradas.length && <p className="text-sm text-texto-suave">{carregando ? 'Carregando…' : buscando ? 'Nada encontrado.' : pastaSel ? 'Pasta vazia.' : 'Nenhuma arte fora das pastas.'}</p>}
    </div>
  );
}
