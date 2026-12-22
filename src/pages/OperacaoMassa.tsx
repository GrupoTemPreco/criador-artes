import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Loader2, RotateCcw, Save } from 'lucide-react';
import CaixaMovel from '../components/CaixaMovel.tsx';
import PreviewArte from '../components/PreviewArte.tsx';
import { copiarArte, criarPasta, gravarArteMontada, type ArteMontada, type useCatalogo } from '../lib/dados.ts';
import { textoPeriodo, textoValidade } from '../lib/formato.ts';
import { aplicarGuias, aplicarMarca, layoutEquivalente, logoPresaNoFundo, marcaPadrao } from '../lib/marca.ts';
import { novoId } from '../lib/supabase.ts';
import { normalizarAjuste, zerarPosicoes, type Criativo, type ItemArte, type Layout, type Marca, type Pasta, type Zona } from '../lib/types.ts';

export type Troca = 'nada' | 'layout' | 'validade' | 'bandeira';
export type Operacao =
  /** Altera as próprias artes. extras = artes de dentro das pastas, que podem entrar também. */
  | { tipo: 'alterar'; titulo: string; artes: Criativo[]; extras?: Criativo[] }
  /** Cria uma pasta nova com cópias. */
  | { tipo: 'duplicar'; troca: Troca; pasta: Pasta; nomeNovo: string; artes: Criativo[] };

type Props = {
  operacao: Operacao;
  catalogo: ReturnType<typeof useCatalogo>;
  aoFechar: (mudou: boolean) => void;
  aoConcluir: (mensagem: string, pastaId?: string) => void;
};

type ModoValidade = 'manter' | 'dia' | 'periodo' | 'texto';
type Edicao = { itens?: ItemArte[]; validade?: string };
type Montada = ArteMontada & { arte: Criativo; avisos: string[] };

const TITULOS: Record<Troca, string> = { nada: 'sem trocar nada', layout: 'trocando o layout', validade: 'trocando a validade', bandeira: 'trocando a bandeira' };
const LARG_EDITOR = 340;
const LARG_MINI = 132;

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Mesma área: as posições da arte continuam valendo no outro layout. */
function mesmaMontagem(a: Layout, b: Layout) {
  const chave = (l: Layout) => JSON.stringify([l.largura, l.altura, l.config.area]);
  return chave(a) === chave(b);
}

export default function OperacaoMassa({ operacao, catalogo, aoFechar, aoConcluir }: Props) {
  const { layouts, logos, bandeiras } = catalogo;
  const troca: Troca = operacao.tipo === 'alterar' ? 'validade' : operacao.troca;
  const [comExtras, setComExtras] = useState(false);
  const candidatas = useMemo(
    () => (operacao.tipo === 'alterar' && comExtras ? [...operacao.artes, ...(operacao.extras ?? [])] : operacao.artes),
    [operacao, comExtras],
  );
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [layoutAlvo, setLayoutAlvo] = useState('');
  const [bandeiraAlvo, setBandeiraAlvo] = useState('');
  const [filtroBandeira, setFiltroBandeira] = useState('');
  const [usarEquivalente, setUsarEquivalente] = useState(true);
  const [posicoes, setPosicoes] = useState<Record<string, Marca>>({});
  /** Enquanto arrasta a logo, só a prévia grande acompanha; as miniaturas mudam ao soltar. */
  const [marcaViva, setMarcaViva] = useState<{ chave: string; marca: Marca } | null>(null);
  const [modoValidade, setModoValidade] = useState<ModoValidade>(troca === 'validade' ? 'periodo' : 'manter');
  const [data, setData] = useState(hoje());
  const [de, setDe] = useState(hoje());
  const [ate, setAte] = useState(hoje());
  const [texto, setTexto] = useState(() => textoPeriodo(hoje(), hoje()));
  /** Mover vale para uma arte ou para todas do mesmo layout com a mesma quantidade de produtos. */
  const [moverTodas, setMoverTodas] = useState(false);
  const [guiasNovas, setGuiasNovas] = useState<Record<string, Zona[]>>({});
  const [edicoes, setEdicoes] = useState<Record<string, Edicao>>({});
  const [selId, setSelId] = useState<string | null>(null);
  const [progresso, setProgresso] = useState('');
  const [erro, setErro] = useState('');
  // se der erro no meio, tentar de novo continua de onde parou
  const feitas = useRef(new Set<string>());
  const pastaNova = useRef<Pasta | null>(null);
  const [temFeitas, setTemFeitas] = useState(false);

  function mudarPeriodo(novoDe: string, novoAte: string) {
    setDe(novoDe);
    setAte(novoAte);
    if (novoDe && novoAte) setTexto(textoPeriodo(novoDe, novoAte));
  }

  const editar = (id: string, e: Edicao) => setEdicoes((x) => ({ ...x, [id]: { ...x[id], ...e } }));

  const falta = (troca === 'layout' && !layoutAlvo) || (troca === 'bandeira' && !bandeiraAlvo);

  /** Marca nova por layout (mesmo objeto para todas as artes do layout: as prévias não recalculam à toa). */
  const marcas = useMemo(() => {
    const m = new Map<string, Marca>();
    const b = bandeiras.find((x) => x.id === bandeiraAlvo);
    if (b) for (const l of layouts) m.set(l.id, posicoes[l.id] ?? marcaPadrao(l, b));
    return m;
  }, [bandeiras, bandeiraAlvo, layouts, posicoes]);

  const plano = useMemo(() => {
    // um objeto só por combinação de layout, bandeira e guias: as prévias iguais dividem o mesmo
    const efetivos = new Map<string, Layout>();
    const montar = (l: Layout, marca: Marca | null, n: string, zonas: Zona[] | null | undefined) => {
      const chave = JSON.stringify([l.id, marca, zonas === undefined ? null : [n, zonas]]);
      if (!efetivos.has(chave)) efetivos.set(chave, aplicarGuias(aplicarMarca(l, marca), zonas === undefined ? null : { [n]: zonas }));
      return efetivos.get(chave)!;
    };
    return candidatas.map((arte) => {
      const atual = layouts.find((l) => l.id === arte.layout_id);
      if (!atual && troca !== 'layout') return { arte, base: null };
      let base = atual ?? null;
      let marca = arte.marca ?? null;
      if (troca === 'layout') {
        base = layouts.find((l) => l.id === layoutAlvo) ?? atual ?? null;
        if (layoutAlvo) marca = null;
      }
      if (troca === 'bandeira' && atual && bandeiraAlvo && (marca?.bandeira_id ?? atual.bandeira_id) !== bandeiraAlvo) {
        if (atual.bandeira_id === bandeiraAlvo) marca = null;
        else {
          const eq = usarEquivalente ? layoutEquivalente(atual, bandeiraAlvo, layouts) : null;
          if (eq) base = eq;
          marca = eq ? null : marcas.get(atual.id) ?? null;
        }
      }
      if (!base) return { arte, base: null };
      const zerar = base.id !== atual?.id && !(atual && mesmaMontagem(atual, base));
      const n = String(arte.itens.length);
      // na mesma montagem a arte leva as guias dela; num layout diferente, usa as do layout novo
      const zonas = guiasNovas[`${base.id}|${n}`] ?? (zerar ? undefined : arte.guias ? arte.guias.zonas : base.id !== atual?.id ? atual?.config.zonas?.[n] ?? null : undefined);
      return { arte, base, marca, zerar, layout: montar(base, marca, n, zonas) };
    });
  }, [candidatas, layouts, troca, layoutAlvo, bandeiraAlvo, usarEquivalente, marcas, guiasNovas]);

  // itens com identidade estável: arrastar numa arte não redesenha as outras
  const cacheItens = useRef(new Map<string, ItemArte[]>());
  function itensDe(arte: Criativo, layoutId: string, zerar: boolean) {
    const chave = `${arte.id}|${layoutId}|${zerar}`;
    let v = cacheItens.current.get(chave);
    if (!v) {
      v = arte.itens.map((i) => ({ ...i, ajuste: zerar ? zerarPosicoes(i.ajuste) : normalizarAjuste(i.ajuste) }));
      cacheItens.current.set(chave, v);
    }
    return v;
  }

  function validadeDe(arte: Criativo, layout: Layout) {
    if (modoValidade === 'dia') return data ? textoValidade(layout.config.validadeModelo ?? '', data) : arte.validade ?? '';
    if (modoValidade === 'periodo' || modoValidade === 'texto') return texto;
    return arte.validade ?? '';
  }

  const montadas: Montada[] = plano.flatMap((p) => {
    if (!p.base) return [];
    const { arte, base, layout } = p;
    const ed = edicoes[arte.id];
    const avisos: string[] = [];
    if (arte.itens.length > base.max_produtos) avisos.push(`${arte.itens.length} produtos num layout feito para até ${base.max_produtos}`);
    if (troca === 'validade' && !base.config.validade) avisos.push('Este layout não mostra validade');
    if (troca === 'bandeira' && p.marca && p.marca !== arte.marca && logoPresaNoFundo(base)) avisos.push('A logo antiga faz parte do fundo deste layout');
    return [{
      arte, layout, layoutId: base.id, marca: p.marca ?? null, avisos,
      itens: ed?.itens ?? itensDe(arte, base.id, !!p.zerar),
      validade: ed?.validade ?? validadeDe(arte, base),
    }];
  });
  const semLayout = plano.filter((p) => !p.base).length;
  const incluidas = montadas.filter((m) => !fora.has(m.arte.id));
  const sel = montadas.find((m) => m.arte.id === selId) ?? montadas[0] ?? null;
  const viva = sel?.marca && marcaViva?.chave === sel.layoutId ? marcaViva.marca : null;
  const marcaSel = viva ?? sel?.marca ?? null;
  const layoutBaseSel = sel ? layouts.find((l) => l.id === sel.layoutId)! : null;
  const layoutSel = useMemo(
    () => (viva && layoutBaseSel && sel ? { ...aplicarMarca(layoutBaseSel, viva), config: { ...aplicarMarca(layoutBaseSel, viva).config, zonas: sel.layout.config.zonas } } : sel?.layout ?? null),
    [viva, layoutBaseSel, sel?.layout],
  );
  const mexeNaLogo = troca === 'bandeira' && !!marcaSel && !!sel && marcaSel !== sel.arte.marca;

  const chaveGuias = sel ? `${sel.layoutId}|${sel.itens.length}` : '';
  const iguais = montadas.filter((m) => `${m.layoutId}|${m.itens.length}` === chaveGuias).length;
  const lojaSemLogo = troca === 'bandeira' && !!bandeiraAlvo && !logos.some((g) => g.ativo && g.bandeira_id === bandeiraAlvo);

  function soltarMarca() {
    if (!marcaViva) return;
    setPosicoes((p) => ({ ...p, [marcaViva.chave]: marcaViva.marca }));
    setMarcaViva(null);
  }

  function escolherLayout(id: string) {
    setLayoutAlvo(id);
    setGuiasNovas({});
    setEdicoes((e) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, { validade: v.validade }])));
  }

  function escolherBandeira(id: string) {
    setBandeiraAlvo(id);
    setPosicoes({});
    setMarcaViva(null);
    setGuiasNovas({});
    setEdicoes({});
  }

  function mudarValidadeDeTodas(f: () => void) {
    // a regra geral passa por cima do que foi escrito arte por arte
    setEdicoes((e) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, { itens: v.itens }])));
    f();
  }

  async function salvar() {
    setErro('');
    const lote = novoId();
    // da mais antiga para a mais nova, para a cópia ficar na mesma ordem na galeria
    const fila = [...incluidas].reverse();
    const total = fila.length;
    try {
      let destino: Pasta | null = null;
      if (operacao.tipo === 'duplicar') {
        setProgresso('Criando a pasta…');
        pastaNova.current ??= await criarPasta(operacao.nomeNovo);
        destino = pastaNova.current;
      }
      for (let i = 0; i < total; i++) {
        const m = fila[i];
        if (feitas.current.has(m.arte.id)) continue;
        setProgresso(`Gerando arte ${i + 1} de ${total}…`);
        await gravarArteMontada(m, logos, lote, destino ? { novaNaPasta: destino.id } : { id: m.arte.id });
        feitas.current.add(m.arte.id);
        setTemFeitas(true);
      }
      aoConcluir(destino ? `Pasta "${destino.nome}" criada com ${total} arte(s).` : `${total} arte(s) alterada(s).`, destino?.id);
    } catch (e) {
      setErro(`${(e as Error).message} Já foram ${feitas.current.size} de ${total}. Clique em salvar de novo para continuar de onde parou.`);
    } finally {
      setProgresso('');
    }
  }

  const titulo = operacao.tipo === 'alterar' ? operacao.titulo : `Duplicar "${operacao.pasta.nome}" ${TITULOS[troca]}`;
  const k = LARG_EDITOR / (layoutSel?.largura ?? 900);
  const visiveis = layouts.filter((l) => l.ativo && (!filtroBandeira || (l.bandeira_id ?? '__sem') === filtroBandeira));
  const travado = !!progresso || temFeitas;
  const comLogoNova = montadas.some((m) => m.marca && m.marca !== m.arte.marca);
  const trocouPorEquivalente = troca === 'bandeira' && montadas.some((m) => m.layoutId !== m.arte.layout_id);
  const temEquivalente = troca === 'bandeira' && !!bandeiraAlvo && candidatas.some((a) => {
    const l = layouts.find((x) => x.id === a.layout_id);
    return l && l.bandeira_id !== bandeiraAlvo && layoutEquivalente(l, bandeiraAlvo, layouts);
  });

  return (
    <div className="space-y-4">
      <div className="cartao flex flex-wrap items-center gap-3 p-3">
        <button className="btn btn-sm btn-fantasma" disabled={!!progresso} onClick={() => aoFechar(feitas.current.size > 0)}><ArrowLeft size={14} /> Voltar</button>
        <div className="mr-auto">
          <h2 className="font-semibold">{titulo}</h2>
          <p className="text-xs text-texto-suave">
            {operacao.tipo === 'alterar' ? 'As artes marcadas serão substituídas.' : <>As originais não mudam. As cópias vão para a pasta <b className="text-texto">{operacao.nomeNovo}</b>.</>}
          </p>
        </div>
        <button className="btn btn-sucesso" disabled={falta || !!progresso || !incluidas.length} onClick={() => void salvar()}>
          {progresso ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {progresso || (operacao.tipo === 'alterar' ? `Salvar ${incluidas.length} arte(s)` : `Criar pasta com ${incluidas.length} arte(s)`)}
        </button>
      </div>
      {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
      {semLayout > 0 && <p className="text-xs text-chip-atencao-texto">{semLayout} arte(s) ficaram de fora porque o layout delas foi apagado.</p>}

      <div className={`space-y-4 ${travado ? 'pointer-events-none opacity-60' : ''}`}>
        <section className="cartao space-y-4 p-4">
          {troca === 'layout' && (
            <div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h3 className="mr-auto text-sm font-semibold">Layout novo</h3>
                {[{ id: '', nome: 'Todas' }, ...bandeiras, { id: '__sem', nome: 'Sem bandeira' }].map((b) => (
                  <button key={b.id} onClick={() => setFiltroBandeira(b.id)} className={`btn btn-sm ${filtroBandeira === b.id ? 'btn-primario' : 'btn-secundario'}`}>{b.nome}</button>
                ))}
              </div>
              <div className="flex gap-3 overflow-x-auto pb-1">
                {visiveis.map((l) => (
                  <button key={l.id} onClick={() => escolherLayout(l.id)} title={l.nome}
                    className={`w-[92px] shrink-0 rounded-lg border-2 p-1 text-left text-xs ${layoutAlvo === l.id ? 'border-blue-500 bg-superficie-hover' : 'border-transparent hover:bg-superficie-hover'}`}>
                    <img src={l.fundo_url} className="w-full rounded" />
                    <span className="mt-1 block truncate font-medium">{l.nome}</span>
                    <span className="block truncate text-texto-fraco">{bandeiras.find((b) => b.id === l.bandeira_id)?.nome ?? 'Sem bandeira'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {troca === 'bandeira' && (
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="mr-2 text-sm font-semibold">Bandeira nova</h3>
              {bandeiras.map((b) => (
                <button key={b.id} onClick={() => escolherBandeira(b.id)} className={`btn btn-sm ${bandeiraAlvo === b.id ? 'btn-primario' : 'btn-secundario'}`}>{b.nome}</button>
              ))}
              {temEquivalente && (
                <label className="flex items-center gap-2 text-xs text-texto-suave">
                  <input type="checkbox" className="accent-blue-500" checked={usarEquivalente} onChange={(e) => { setUsarEquivalente(e.target.checked); setGuiasNovas({}); setEdicoes({}); }} />
                  Quando a outra bandeira já tiver o mesmo layout, usar o dela
                </label>
              )}
              {lojaSemLogo && <p className="w-full text-xs text-chip-atencao-texto">Esta loja ainda não tem logo ativa. Cadastre na aba Logos, senão as artes saem sem logo.</p>}
              {comLogoNova && <p className="w-full text-xs text-texto-suave">Na prévia grande, arraste a caixa da logo para mudar o lugar e puxe o canto para mudar o tamanho. A posição vale para todas as artes do mesmo layout.</p>}
              {trocouPorEquivalente && !comLogoNova && <p className="w-full text-xs text-texto-suave">As artes passaram para o layout de mesmo nome da outra bandeira.</p>}
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="rotulo">Validade</span>
              <div className="flex gap-1">
                {([['manter', 'Manter'], ['periodo', 'Período'], ['dia', 'Um dia'], ['texto', 'Texto livre']] as [ModoValidade, string][])
                  .filter(([m]) => troca !== 'validade' || m !== 'manter')
                  .map(([m, r]) => (
                    <button key={m} className={`btn btn-sm ${modoValidade === m ? 'btn-primario' : 'btn-secundario'}`}
                      onClick={() => mudarValidadeDeTodas(() => { setModoValidade(m); if (m === 'periodo') mudarPeriodo(de, ate); })}>{r}</button>
                  ))}
              </div>
            </div>
            {modoValidade === 'dia' && (
              <>
                <label><span className="rotulo">Data da oferta</span><input type="date" className="campo w-auto py-1" value={data} onChange={(e) => mudarValidadeDeTodas(() => setData(e.target.value))} /></label>
                <p className="pb-1 text-xs text-texto-fraco">Cada arte usa a frase do próprio layout com esta data.</p>
              </>
            )}
            {modoValidade === 'periodo' && (
              <>
                <label><span className="rotulo">De</span><input type="date" className="campo w-auto py-1" value={de} onChange={(e) => mudarValidadeDeTodas(() => mudarPeriodo(e.target.value, e.target.value > ate ? e.target.value : ate))} /></label>
                <label><span className="rotulo">Até</span><input type="date" className="campo w-auto py-1" value={ate} min={de} onChange={(e) => mudarValidadeDeTodas(() => mudarPeriodo(de, e.target.value))} /></label>
              </>
            )}
            {(modoValidade === 'periodo' || modoValidade === 'texto') && (
              <label className="min-w-[260px] flex-1">
                <span className="rotulo">Texto da validade (**negrito**)</span>
                <textarea rows={2} className="campo py-1" value={texto} onChange={(e) => mudarValidadeDeTodas(() => setTexto(e.target.value))} />
              </label>
            )}
          </div>
          {operacao.tipo === 'alterar' && !!operacao.extras?.length && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-blue-500" checked={comExtras} onChange={(e) => setComExtras(e.target.checked)} />
              Incluir também as {operacao.extras.length} arte(s) que estão dentro das pastas
            </label>
          )}
        </section>

        {falta ? (
          <p className="py-10 text-center text-sm text-texto-suave">{troca === 'layout' ? 'Escolha o layout novo' : 'Escolha a bandeira nova'} para ver como as artes ficam.</p>
        ) : (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            <section className="cartao min-w-0 flex-1 p-4">
              <div className="mb-3 flex items-center gap-3 text-sm">
                <h3 className="mr-auto font-semibold">Como as artes vão ficar</h3>
                <button className="btn btn-sm btn-fantasma" onClick={() => setFora(new Set())}>Marcar todas</button>
                <button className="btn btn-sm btn-fantasma" onClick={() => setFora(new Set(montadas.map((m) => m.arte.id)))}>Desmarcar todas</button>
              </div>
              <div className="flex flex-wrap gap-3">
                {montadas.map((m) => {
                  const dentro = !fora.has(m.arte.id);
                  return (
                    <div key={m.arte.id} data-mini={m.arte.id} className={`rounded-lg border-2 p-1.5 ${sel?.arte.id === m.arte.id ? 'border-blue-500' : 'border-transparent'}`} style={{ width: LARG_MINI + 16 }}>
                      <button title="Ver e ajustar esta arte" className={`block ${dentro ? '' : 'opacity-35'}`} onClick={() => setSelId(m.arte.id)}>
                        <PreviewArte layout={m.layout} itens={m.itens} validade={m.validade} logos={logos} largura={LARG_MINI} />
                      </button>
                      <label className="mt-1 flex items-center gap-1.5 text-xs">
                        <input type="checkbox" className="accent-blue-500" checked={dentro}
                          onChange={() => setFora((f) => { const n = new Set(f); if (!n.delete(m.arte.id)) n.add(m.arte.id); return n; })} />
                        <span className="truncate" title={m.itens.map((i) => i.nome).join(', ')}>{m.itens.map((i) => i.nome).join(', ') || 'Arte'}</span>
                      </label>
                      {m.avisos.map((a) => <p key={a} className="mt-0.5 flex gap-1 text-[11px] leading-tight text-chip-atencao-texto"><AlertTriangle size={12} className="shrink-0" /> {a}</p>)}
                    </div>
                  );
                })}
              </div>
              {!montadas.length && <p className="text-sm text-texto-suave">Nenhuma arte para mostrar.</p>}
            </section>

            {sel && layoutSel && (
              <aside className="cartao p-4 lg:sticky lg:top-4">
                <div className="mb-3 flex items-center gap-2" style={{ width: LARG_EDITOR }}>
                  <h3 className="mr-auto text-sm font-semibold">Ajustar esta arte</h3>
                  <button className="btn btn-sm btn-fantasma" onClick={() => {
                    setEdicoes((e) => { const n = { ...e }; delete n[sel.arte.id]; return n; });
                    setGuiasNovas((g) => { const n = { ...g }; delete n[chaveGuias]; return n; });
                    if (mexeNaLogo) setPosicoes((p) => { const n = { ...p }; delete n[sel.layoutId]; return n; });
                  }}><RotateCcw size={13} /> Desfazer ajustes</button>
                </div>
                {iguais > 1 && (
                  <div className="mb-3 flex items-center gap-2 text-xs text-texto-suave" style={{ width: LARG_EDITOR }}>
                    Mover em
                    <button className={`btn btn-sm ${moverTodas ? 'btn-secundario' : 'btn-primario'}`} onClick={() => setMoverTodas(false)}>Só esta arte</button>
                    <button className={`btn btn-sm ${moverTodas ? 'btn-primario' : 'btn-secundario'}`} title={`Artes neste layout com ${sel.itens.length} produto(s)`} onClick={() => setMoverTodas(true)}>Todas as {iguais} iguais</button>
                  </div>
                )}
                <div className="relative" style={{ width: LARG_EDITOR }}>
                  <PreviewArte key={sel.arte.id} layout={layoutSel} itens={sel.itens} validade={sel.validade} logos={logos} largura={LARG_EDITOR} mostrarGuias={moverTodas && iguais > 1}
                    aoMudarZonas={moverTodas && iguais > 1 ? (z) => setGuiasNovas((g) => ({ ...g, [chaveGuias]: z })) : undefined}
                    aoAjustar={(idx, ajuste) => editar(sel.arte.id, { itens: sel.itens.map((x, i) => (i === idx ? { ...x, ajuste } : x)) })} />
                  {mexeNaLogo && marcaSel && (
                    <>
                      <CaixaMovel rotulo="Logo" cor="#2563eb" r={marcaSel.logo} k={k}
                        aoMover={(r) => setMarcaViva({ chave: sel.layoutId, marca: { ...marcaSel, logo: r } })} aoSoltar={soltarMarca} />
                      {marcaSel.instagram && (
                        <CaixaMovel rotulo="Redes sociais" cor="#a855f7" r={marcaSel.instagram} k={k} proporcional
                          aoMover={(r) => setMarcaViva({ chave: sel.layoutId, marca: { ...marcaSel, instagram: { ...marcaSel.instagram!, ...r } } })} aoSoltar={soltarMarca} />
                      )}
                    </>
                  )}
                </div>
                {mexeNaLogo && marcaSel && (
                  <label className="mt-3 block text-sm" style={{ width: LARG_EDITOR }}>
                    <span className="rotulo">Versão da logo</span>
                    <select className="campo py-1" value={marcaSel.logoId}
                      onChange={(e) => setPosicoes((p) => ({ ...p, [sel.layoutId]: { ...marcaSel, logoId: e.target.value } }))}>
                      <option value="auto">Automática (pela cor do fundo)</option>
                      {logos.filter((g) => g.ativo && g.bandeira_id === marcaSel.bandeira_id).map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                    </select>
                  </label>
                )}
                {layoutSel.config.validade && (
                  <label className="mt-3 block text-sm" style={{ width: LARG_EDITOR }}>
                    <span className="rotulo">Validade só desta arte</span>
                    <textarea rows={2} className="campo py-1" value={sel.validade} onChange={(e) => editar(sel.arte.id, { validade: e.target.value })} />
                  </label>
                )}
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Duplicar sem trocar nada: não precisa de prévia. */
export async function duplicarIgual(artes: Criativo[], nome: string, aoProgresso: (m: string) => void) {
  const pasta = await criarPasta(nome);
  const lote = novoId();
  const fila = [...artes].reverse();
  for (let i = 0; i < fila.length; i++) {
    aoProgresso(`Copiando arte ${i + 1} de ${fila.length}…`);
    try {
      await copiarArte(fila[i], lote, pasta.id);
    } catch (e) {
      throw new Error(`${(e as Error).message} A pasta "${nome}" ficou com ${i} de ${fila.length} artes.`);
    }
  }
  return pasta;
}
