import { useMemo, useRef, useState } from 'react';
import { Loader2, Plus, RotateCcw } from 'lucide-react';
import PreviewArte from '../components/PreviewArte.tsx';
import { enviarArquivo, novoId, supabase } from '../lib/supabase.ts';
import { ajusteZero, type ItemArte, type Layout, type LayoutConfig, type Rect, type Zona } from '../lib/types.ts';
import type { useCatalogo } from '../lib/dados.ts';

const CONFIG_PADRAO: LayoutConfig = {
  area: { x: 40, y: 700, w: 820, h: 620 },
  validade: { x: 30, y: 1330, w: 840, h: 40, cor: '#222222', tamanho: 19 },
  validadeModelo: 'Ofertas válidas somente **{dia} ({data})** ou enquanto durarem os nossos estoques.',
  nome: { fonte: 'Montserrat', cor: '#3a2e2a', maiusculo: true },
  descricaoCor: '#3a2e2a',
  precoCor: '#e30613',
  precoDobraCor: '#a3000d',
  logo: null,
};

const EXEMPLO: ItemArte[] = [1, 2, 3, 4, 5, 6].map((i) => ({
  chave: 'ex' + i, produtoId: null, nome: 'Produto exemplo ' + i, descricao: '90G', precoDe: '8,99', precoPor: '5,99',
  observacao: 'Limite de 2 por cliente', fotoUrl: null, fotoOriginalUrl: null, fotoOrigem: 'original', ajuste: ajusteZero(),
}));

type Modo = 'area' | 'validade' | 'logo';
const CORES: Record<Modo, string> = { area: '#2563eb', validade: '#16a34a', logo: '#d97706' };

function Editor({ inicial, catalogo, aoFechar }: { inicial: Layout | null; catalogo: ReturnType<typeof useCatalogo>; aoFechar: () => void }) {
  const [l, setL] = useState<Layout>(
    inicial ?? {
      id: novoId(), slug: null, nome: '', tema: '', bandeira_id: catalogo.bandeiras[0]?.id ?? '', fundo_url: '',
      largura: 900, altura: 1600, max_produtos: 4, config: CONFIG_PADRAO, ativo: true,
    },
  );
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [modo, setModo] = useState<Modo>('area');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [qtdEscolhida, setQtd] = useState(() => (inicial ?? { max_produtos: 4 }).max_produtos);
  const qtd = Math.max(1, Math.min(qtdEscolhida, l.max_produtos || 1));
  const exemplo = useMemo(() => EXEMPLO.slice(0, qtd), [qtd]);
  const desenho = useRef<{ x: number; y: number } | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const LARG = 300;
  const k = LARG / l.largura;
  const cfg = l.config;

  const setCfg = (c: Partial<LayoutConfig>) => setL((x) => ({ ...x, config: { ...x.config, ...c } }));

  /** Guias para artes com "qtd" produtos. null = montagem automática dentro da área. */
  function mudarGuias(z: Zona[] | null) {
    const zonas = { ...(cfg.zonas ?? {}) };
    if (z) zonas[String(qtd)] = z;
    else delete zonas[String(qtd)];
    setCfg({ zonas });
  }

  function ponto(e: React.PointerEvent) {
    const r = caixa.current!.getBoundingClientRect();
    return { x: Math.round((e.clientX - r.left) / k), y: Math.round((e.clientY - r.top) / k) };
  }
  function definir(r: Rect) {
    if (modo === 'area') setCfg({ area: r });
    if (modo === 'validade') setCfg({ validade: { cor: '#222222', tamanho: 19, ...(cfg.validade ?? {}), ...r } });
    if (modo === 'logo') setCfg({ logo: { logoId: 'auto', ...(cfg.logo ?? {}), ...r } });
  }

  async function escolherFundo(f: File | undefined) {
    if (!f) return;
    const bmp = await createImageBitmap(f);
    setArquivo(f);
    setL((x) => ({ ...x, fundo_url: URL.createObjectURL(f), largura: bmp.width, altura: bmp.height }));
  }

  async function salvar() {
    setErro('');
    if (!l.nome.trim() || !l.fundo_url) return setErro('Preencha o nome e envie o fundo.');
    setSalvando(true);
    try {
      let fundo = l.fundo_url;
      if (arquivo) fundo = await enviarArquivo(`layouts/${l.id}-${Date.now()}.png`, arquivo);
      const { error } = await supabase.from('layouts').upsert({ ...l, fundo_url: fundo, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
      await catalogo.recarregar();
      aoFechar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  const rects: [Modo, Rect | null | undefined][] = [['area', cfg.area], ['validade', cfg.validade], ['logo', cfg.logo]];
  const logosBandeira = catalogo.logos.filter((g) => g.bandeira_id === l.bandeira_id && g.ativo);
  const inp = 'campo py-1';

  return (
    <div className="grid gap-6 cartao p-4 lg:grid-cols-[1fr_auto_auto]">
      <div className="space-y-3 text-sm">
        <h2 className="font-semibold">{inicial ? 'Editar layout' : 'Novo layout'}</h2>
        <label className="block">Nome<input className={`${inp} w-full`} value={l.nome} onChange={(e) => setL({ ...l, nome: e.target.value })} /></label>
        <label className="block">Tema<input className={`${inp} w-full`} placeholder="Dia do Idoso" value={l.tema ?? ''} onChange={(e) => setL({ ...l, tema: e.target.value })} /></label>
        <div className="flex gap-2">
          <label>Bandeira<select className={`${inp} block`} value={l.bandeira_id ?? ''} onChange={(e) => setL({ ...l, bandeira_id: e.target.value || null })}>
            <option value="">Sem bandeira</option>
            {catalogo.bandeiras.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}</select></label>
          <label>Máx. produtos<input type="number" min={1} max={6} className={`${inp} block w-20`} value={l.max_produtos} onChange={(e) => setL({ ...l, max_produtos: Number(e.target.value) })} /></label>
          <label className="flex items-end gap-1"><input type="checkbox" checked={l.ativo} onChange={(e) => setL({ ...l, ativo: e.target.checked })} /> Ativo</label>
        </div>
        <label className="block">Fundo (PNG sem os produtos)<input type="file" accept="image/*" className="block text-xs" onChange={(e) => escolherFundo(e.target.files?.[0])} /></label>

        <fieldset className="rounded-lg border border-borda p-2">
          <legend className="px-1 text-xs">Desenhe no fundo arrastando:</legend>
          {(['area', 'validade', 'logo'] as Modo[]).map((m) => (
            <label key={m} className="mr-3 inline-flex items-center gap-1">
              <input type="radio" checked={modo === m} onChange={() => setModo(m)} />
              <span style={{ color: CORES[m] }}>{m === 'area' ? 'Área dos produtos' : m === 'validade' ? 'Validade' : 'Logo'}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-1 rounded-lg border border-borda p-2">
          <legend className="px-1 text-xs">Textos dos produtos</legend>
          <div className="flex flex-wrap gap-2">
            <select className={inp} value={cfg.nome.fonte} onChange={(e) => setCfg({ nome: { ...cfg.nome, fonte: e.target.value as 'Montserrat' } })}>
              <option>Montserrat</option><option>Poppins</option></select>
            <label className="flex items-center gap-1">Nome <input type="color" value={cfg.nome.cor} onChange={(e) => setCfg({ nome: { ...cfg.nome, cor: e.target.value } })} /></label>
            <label className="flex items-center gap-1">Descrição <input type="color" value={cfg.descricaoCor} onChange={(e) => setCfg({ descricaoCor: e.target.value })} /></label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={cfg.nome.maiusculo} onChange={(e) => setCfg({ nome: { ...cfg.nome, maiusculo: e.target.checked } })} /> MAIÚSCULO</label>
          </div>
          <div className="flex gap-2">
            <label className="flex items-center gap-1">Etiqueta <input type="color" value={cfg.precoCor} onChange={(e) => setCfg({ precoCor: e.target.value })} /></label>
            <label className="flex items-center gap-1">Dobra <input type="color" value={cfg.precoDobraCor} onChange={(e) => setCfg({ precoDobraCor: e.target.value })} /></label>
          </div>
        </fieldset>

        <fieldset className="space-y-1 rounded-lg border border-borda p-2">
          <legend className="px-1 text-xs">Validade</legend>
          <label className="flex items-center gap-1"><input type="checkbox" checked={!!cfg.validade} onChange={(e) => setCfg({ validade: e.target.checked ? CONFIG_PADRAO.validade : null })} /> Mostrar validade</label>
          {cfg.validade && (
            <>
              <div className="flex flex-wrap gap-2">
                <label className="flex items-center gap-1">Cor <input type="color" value={cfg.validade.cor} onChange={(e) => setCfg({ validade: { ...cfg.validade!, cor: e.target.value } })} /></label>
                <label>Tamanho <input type="number" className={`${inp} w-16`} value={cfg.validade.tamanho} onChange={(e) => setCfg({ validade: { ...cfg.validade!, tamanho: Number(e.target.value) } })} /></label>
                <label>Giro° <input type="number" step={0.5} className={`${inp} w-16`} value={cfg.validade.rotacao ?? 0} onChange={(e) => setCfg({ validade: { ...cfg.validade!, rotacao: Number(e.target.value) } })} /></label>
              </div>
              <textarea className={`${inp} w-full`} value={cfg.validadeModelo} onChange={(e) => setCfg({ validadeModelo: e.target.value })} />
              <p className="text-xs text-texto-suave">{'{dia}'} = quarta-feira · {'{data}'} = 14/10 · {'{data_completa}'} = 14/10/2026</p>
            </>
          )}
        </fieldset>

        <fieldset className="space-y-1 rounded-lg border border-borda p-2">
          <legend className="px-1 text-xs">Logo desenhada pelo sistema</legend>
          <label className="flex items-center gap-1"><input type="checkbox" checked={!!cfg.logo} onChange={(e) => setCfg({ logo: e.target.checked ? { x: 300, y: 1450, w: 300, h: 110, logoId: 'auto' } : null })} /> Usar (deixe desligado se a logo já está no fundo)</label>
          {cfg.logo && !l.bandeira_id && <p className="text-xs text-texto-suave">Layout sem bandeira: nenhuma logo aparece. Esta área marca onde ela entra quando você duplicar uma pasta trocando a bandeira.</p>}
          {cfg.logo && l.bandeira_id && (
            <select className={inp} value={cfg.logo.logoId} onChange={(e) => setCfg({ logo: { ...cfg.logo!, logoId: e.target.value } })}>
              <option value="auto">Automático (pela cor do fundo)</option>
              {logosBandeira.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
            </select>
          )}
        </fieldset>

        {erro && <p className="text-chip-critico-texto">{erro}</p>}
        <div className="flex gap-2">
          <button onClick={aoFechar} className="btn btn-secundario">Cancelar</button>
          <button onClick={salvar} disabled={salvando} className="btn btn-primario">
            {salvando && <Loader2 size={14} className="animate-spin" />} Salvar layout
          </button>
        </div>
      </div>

      <div>
        <p className="mb-1 text-xs text-texto-suave">Marcação ({modo === 'area' ? 'área dos produtos' : modo})</p>
        {l.fundo_url ? (
          <div ref={caixa} className="relative cursor-crosshair touch-none select-none" style={{ width: LARG }}
            onPointerDown={(e) => { desenho.current = ponto(e); (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => {
              if (!desenho.current) return;
              const p = ponto(e); const a = desenho.current;
              definir({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) });
            }}
            onPointerUp={() => (desenho.current = null)}>
            <img src={l.fundo_url} className="pointer-events-none w-full" draggable={false} />
            {rects.map(([m, r]) => r && (
              <div key={m} className="pointer-events-none absolute border-2" style={{ borderColor: CORES[m], background: CORES[m] + '22', left: r.x * k, top: r.y * k, width: r.w * k, height: r.h * k }} />
            ))}
          </div>
        ) : <p className="w-[300px] text-sm text-texto-suave">Envie o fundo para marcar as áreas.</p>}
      </div>

      {l.fundo_url && (
        <div>
          <h3 className="text-sm font-semibold">Onde fica cada coisa</h3>
          <p className="mb-2 max-w-[340px] text-xs text-texto-suave">Arraste a foto, o nome, a descrição, o preço e a observação. O quadradinho no canto muda o tamanho da caixa. Cada quantidade de produtos tem as suas guias.</p>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-texto-suave" style={{ width: 340 }}>
            Arte com
            <span className="flex gap-1">
              {Array.from({ length: Math.min(6, Math.max(1, l.max_produtos || 1)) }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" aria-label={`Guias com ${n} produto(s)`} onClick={() => setQtd(n)} className={`btn btn-sm w-7 px-0 ${qtd === n ? 'btn-primario' : 'btn-secundario'}`}>{n}</button>
              ))}
            </span>
            produto(s)
            {cfg.zonas?.[String(qtd)] && (
              <button type="button" className="btn btn-sm btn-fantasma ml-auto" title="Apaga as guias desta quantidade e volta à montagem automática dentro da área" onClick={() => mudarGuias(null)}><RotateCcw size={13} /> Automático</button>
            )}
          </div>
          <PreviewArte layout={l} itens={exemplo} validade={cfg.validade ? cfg.validadeModelo.replaceAll('{dia}', 'quarta-feira').replaceAll('{data}', '14/10').replaceAll('{data_completa}', '14/10/2026') : ''} logos={catalogo.logos} largura={340} mostrarGuias aoMudarZonas={mudarGuias} />
          {cfg.zonas?.[String(qtd)] && <p className="mt-2 max-w-[340px] text-xs text-texto-fraco">Com guias próprias, mudar a área dos produtos não mexe mais nesta quantidade.</p>}
        </div>
      )}
    </div>
  );
}

export default function Layouts({ catalogo }: { catalogo: ReturnType<typeof useCatalogo> }) {
  const [editando, setEditando] = useState<Layout | null | 'novo'>(null);
  if (editando) return <Editor key={editando === 'novo' ? 'novo' : editando.id} inicial={editando === 'novo' ? null : editando} catalogo={catalogo} aoFechar={() => setEditando(null)} />;
  return (
    <div className="space-y-3">
      <button onClick={() => setEditando('novo')} className="btn btn-primario"><Plus size={16} /> Novo layout</button>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {catalogo.layouts.map((l) => (
          <button key={l.id} onClick={() => setEditando(l)} className={`cartao p-2 text-left text-xs hover:bg-superficie-hover ${l.ativo ? '' : 'opacity-50'}`}>
            <img src={l.fundo_url} className="w-full rounded" />
            <span className="mt-1 block font-medium">{l.nome}</span>
            <span className="text-texto-suave">{catalogo.bandeiras.find((b) => b.id === l.bandeira_id)?.nome ?? 'Sem bandeira'} · até {l.max_produtos}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
