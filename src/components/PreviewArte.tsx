import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw } from 'lucide-react';
import BotoesAlinhar from './BotoesAlinhar.tsx';
import { ALCA, alinhamentoPadrao, desenharArte, type Caixas, type DadosRender, type Linhas } from '../lib/render.ts';
import { celulas } from '../lib/formato.ts';
import { montarDados } from '../lib/arte.ts';
import { DESLOC_ZERO, normalizarAjuste, type Ajuste, type ItemArte, type Layout, type Logo, type Parte, type Rect, type Zona } from '../lib/types.ts';

type Props = {
  layout: Layout;
  itens: ItemArte[];
  validade: string;
  logos: Logo[];
  largura?: number;
  /** Sem isto, a prévia é só leitura. */
  aoAjustar?: (indice: number, ajuste: Ajuste) => void;
  /** Mostra as áreas sugeridas (Produto, Nome, Descrição, Preço). */
  mostrarGuias?: boolean;
  /** Guias destravadas: arrastar move a guia (de todas as artes iguais) em vez de só a peça desta arte. Chamado ao soltar. */
  aoMudarZonas?: (z: Zona[]) => void;
  className?: string;
};

/** Gruda a caixa em linhas próximas (centro da arte, da área, das células e bordas das outras peças). */
function grudar(r: Rect, alvosX: number[], alvosY: number[], tol: number) {
  let dx = 0;
  let dy = 0;
  let melhorX = tol;
  let melhorY = tol;
  for (const ex of [r.x, r.x + r.w / 2, r.x + r.w])
    for (const t of alvosX) if (Math.abs(t - ex) < melhorX) { melhorX = Math.abs(t - ex); dx = t - ex; }
  for (const ey of [r.y, r.y + r.h / 2, r.y + r.h])
    for (const t of alvosY) if (Math.abs(t - ey) < melhorY) { melhorY = Math.abs(t - ey); dy = t - ey; }
  const f = { x: r.x + dx, y: r.y + dy, w: r.w, h: r.h };
  const perto = (a: number, b: number) => Math.abs(a - b) < 0.6;
  const linhas: Linhas = {
    x: [...new Set(alvosX.filter((t) => [f.x, f.x + f.w / 2, f.x + f.w].some((e) => perto(e, t))))],
    y: [...new Set(alvosY.filter((t) => [f.y, f.y + f.h / 2, f.y + f.h].some((e) => perto(e, t))))],
  };
  return { dx, dy, linhas };
}

type Sel = { item: number; parte: Parte } | null;

const NOMES: Record<Parte, string> = { foto: 'Foto', nome: 'Nome', descricao: 'Descrição', preco: 'Preço', obs: 'Observação' };
// ordem de clique: as partes pequenas por cima da foto
const ORDEM_CLIQUE: Parte[] = ['obs', 'preco', 'nome', 'descricao', 'foto'];

type Arraste = { x: number; y: number; sel: { item: number; parte: Parte }; modo: 'zona' | 'tamanho' | 'peca'; caixa: Rect; base: Ajuste; zonas: Zona[] };
/** O que está sendo arrastado agora. Só a prévia muda; quem usa o componente é avisado ao soltar. */
type Vivo = { zonas: Zona[] } | { item: number; ajuste: Ajuste } | null;

export default function PreviewArte({ layout, itens, validade, logos, largura = 320, aoAjustar, mostrarGuias, aoMudarZonas, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const caixas = useRef<Caixas>([]);
  const zonasEmUso = useRef<Zona[]>([]);
  const [base, setBase] = useState<Omit<DadosRender, 'itens' | 'validade'> | null>(null);
  const [erro, setErro] = useState('');
  const [sel, setSel] = useState<Sel>(null);
  const [vivo, setVivo] = useState<Vivo>(null);
  const vivoRef = useRef<Vivo>(null);
  const arraste = useRef<Arraste | null>(null);
  const [linhas, setLinhas] = useState<Linhas | null>(null);
  const destravado = !!aoMudarZonas;
  const editavel = !!aoAjustar || destravado;

  function mudarVivo(v: Vivo) {
    vivoRef.current = v;
    setVivo(v);
  }

  // só recarrega imagens quando o conjunto de fotos muda (não a cada arraste)
  const chaveFotos = useMemo(() => itens.map((i) => i.fotoUrl ?? '').join('|'), [itens]);
  useEffect(() => {
    let vale = true;
    montarDados(layout, itens, validade, logos)
      .then(({ itens: _i, validade: _v, ...resto }) => {
        if (!vale) return;
        setBase(resto);
        setErro('');
        // as guias soltas já chegaram no layout
        if (!arraste.current && vivoRef.current && 'zonas' in vivoRef.current) mudarVivo(null);
      })
      .catch((e) => vale && setErro(e.message));
    return () => {
      vale = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, chaveFotos, logos]);

  useEffect(() => {
    if (!arraste.current && vivoRef.current && 'ajuste' in vivoRef.current) mudarVivo(null);
  }, [itens]);

  useEffect(() => {
    if (!base || !ref.current) return;
    const mostrados = vivo && 'ajuste' in vivo ? itens.map((x, i) => (i === vivo.item ? { ...x, ajuste: vivo.ajuste } : x)) : itens;
    const r = desenharArte(ref.current, {
      ...base, itens: mostrados, validade, selecionado: editavel ? sel : null, mostrarGuias: editavel && mostrarGuias, linhas,
      zonasVivas: vivo && 'zonas' in vivo ? vivo.zonas : null, comAlcas: destravado,
    }, editavel ? 1 : Math.min(1, (largura * 2) / layout.largura));
    caixas.current = r.caixas;
    zonasEmUso.current = r.zonas;
  }, [base, largura, layout.largura, itens, validade, sel, editavel, destravado, mostrarGuias, linhas, vivo]);

  useEffect(() => {
    if (sel && sel.item >= itens.length) setSel(null);
  }, [itens.length, sel]);

  function ponto(e: React.PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * layout.largura, y: ((e.clientY - r.top) / r.height) * layout.altura };
  }

  function alvosDeAlinhamento(ignorar: (i: number, parte: Parte) => boolean, caixasBase: Caixas) {
    const cfg = layout.config;
    const alvosX = [layout.largura / 2, cfg.area.x, cfg.area.x + cfg.area.w, cfg.area.x + cfg.area.w / 2];
    const alvosY = [cfg.area.y, cfg.area.y + cfg.area.h, cfg.area.y + cfg.area.h / 2];
    for (const c of celulas(cfg.area, itens.length)) {
      alvosX.push(c.x + c.w / 2);
      alvosY.push(c.y + c.h / 2);
    }
    caixasBase.forEach((c, i) =>
      (Object.keys(c) as Parte[]).forEach((parte) => {
        const r = c[parte];
        if (!r || ignorar(i, parte)) return;
        alvosX.push(r.x, r.x + r.w / 2, r.x + r.w);
        alvosY.push(r.y, r.y + r.h / 2, r.y + r.h);
      }),
    );
    return { alvosX, alvosY };
  }

  /** Procura a peça embaixo do ponto. */
  function achar(p: { x: number; y: number }, onde: Caixas, folga: number, passa?: (i: number, parte: Parte) => boolean): Sel {
    for (const parte of ORDEM_CLIQUE)
      for (let i = 0; i < onde.length; i++) {
        const r = onde[i][parte];
        if (r && (!passa || passa(i, parte)) && p.x >= r.x - folga && p.x <= r.x + r.w + folga && p.y >= r.y - folga && p.y <= r.y + r.h + folga) return { item: i, parte };
      }
    return null;
  }

  function aoApertar(e: React.PointerEvent) {
    if (!editavel || e.button !== 0) return;
    const p = ponto(e);
    const zonas = zonasEmUso.current;
    const comTexto = (i: number, parte: Parte) => (parte === 'descricao' ? !!itens[i]?.descricao : parte === 'obs' ? !!itens[i]?.observacao : true);
    let achou: Sel = null;
    let modo: Arraste['modo'] = destravado ? 'zona' : 'peca';
    if (destravado && mostrarGuias) {
      const cantos: Caixas = zonas.map((z) => Object.fromEntries((Object.keys(z) as Parte[]).filter((k) => z[k]).map((k) => [k, { x: z[k]!.x + z[k]!.w, y: z[k]!.y + z[k]!.h, w: 0, h: 0 }])));
      achou = achar(p, cantos, ALCA, comTexto);
      if (achou) modo = 'tamanho';
    }
    achou ??= achar(p, caixas.current, 8);
    if (!achou && destravado && mostrarGuias) achou = achar(p, zonas, 0, comTexto);
    setSel(achou);
    if (!achou) return;
    const caixa = modo === 'peca' ? caixas.current[achou.item][achou.parte] : zonas[achou.item]?.[achou.parte];
    if (!caixa) return;
    arraste.current = { ...p, sel: achou, modo, caixa, base: normalizarAjuste(itens[achou.item].ajuste), zonas };
    ref.current!.setPointerCapture(e.pointerId);
  }

  /** Troca o retângulo de uma guia. Mexida na mão, ela para de acompanhar o texto de cima. */
  function comZona(zonas: Zona[], s: { item: number; parte: Parte }, r: Rect): Zona[] {
    return zonas.map((z, i) => {
      if (i !== s.item) return z;
      const { segue: _s, ...antes } = z[s.parte] ?? { x: 0, y: 0, w: 0, h: 0 };
      return { ...z, [s.parte]: { ...antes, x: r.x, y: r.y, w: r.w, h: r.h } };
    });
  }

  function aoMover(e: React.PointerEvent) {
    const a = arraste.current;
    if (!a) return;
    const p = ponto(e);
    let mx = p.x - a.x;
    let my = p.y - a.y;
    if (a.modo === 'tamanho') return mudarVivo({ zonas: comZona(a.zonas, a.sel, { ...a.caixa, w: Math.max(24, a.caixa.w + mx), h: Math.max(16, a.caixa.h + my) }) });
    const { alvosX, alvosY } = alvosDeAlinhamento((i, parte) => i === a.sel.item && parte === a.sel.parte, a.modo === 'zona' ? a.zonas : caixas.current);
    const g = e.altKey ? { dx: 0, dy: 0, linhas: null } : grudar({ ...a.caixa, x: a.caixa.x + mx, y: a.caixa.y + my }, alvosX, alvosY, 5 * (layout.largura / largura));
    mx += g.dx;
    my += g.dy;
    setLinhas(g.linhas && (g.linhas.x.length || g.linhas.y.length) ? g.linhas : null);
    if (a.modo === 'zona') return mudarVivo({ zonas: comZona(a.zonas, a.sel, { ...a.caixa, x: a.caixa.x + mx, y: a.caixa.y + my }) });
    const d = a.base[a.sel.parte];
    mudarVivo({ item: a.sel.item, ajuste: { ...a.base, [a.sel.parte]: { ...d, dx: d.dx + mx, dy: d.dy + my } } });
  }

  function aoSoltar() {
    if (!arraste.current) return;
    arraste.current = null;
    setLinhas(null);
    const v = vivoRef.current;
    if (!v) return;
    if ('zonas' in v) aoMudarZonas?.(v.zonas);
    else aoAjustar?.(v.item, v.ajuste);
  }

  /** Move pelas setas (do teclado ou dos botões). */
  function empurrar(dx: number, dy: number) {
    if (!sel) return;
    if (aoMudarZonas) {
      const zonas = vivoRef.current && 'zonas' in vivoRef.current ? vivoRef.current.zonas : zonasEmUso.current;
      const r = zonas[sel.item]?.[sel.parte];
      if (!r) return;
      const novas = comZona(zonas, sel, { ...r, x: r.x + dx, y: r.y + dy });
      mudarVivo({ zonas: novas });
      return aoMudarZonas(novas);
    }
    const aj = normalizarAjuste(itens[sel.item].ajuste);
    const d = aj[sel.parte];
    aoAjustar?.(sel.item, { ...aj, [sel.parte]: { ...d, dx: d.dx + dx, dy: d.dy + dy } });
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (!sel) return;
    if (e.key === 'Escape') return setSel(null);
    const passo = e.shiftKey ? 10 : 2;
    const mov: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    const m = mov[e.key];
    if (!m) return;
    e.preventDefault();
    empurrar(...m);
  }

  const ajSel = sel && itens[sel.item] ? normalizarAjuste(itens[sel.item].ajuste) : null;
  const zonaSel = sel ? layout.config.zonas?.[String(itens.length)]?.[sel.item] : null;
  const SETAS = [['Mover para a esquerda', ArrowLeft, -6, 0], ['Mover para cima', ArrowUp, 0, -6], ['Mover para baixo', ArrowDown, 0, 6], ['Mover para a direita', ArrowRight, 6, 0]] as const;

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
      <canvas
        ref={ref}
        tabIndex={editavel ? 0 : -1}
        onKeyDown={aoTeclar}
        style={{ width: largura, aspectRatio: `${layout.largura} / ${layout.altura}` }}
        className={`rounded-lg bg-white shadow-lg outline-none ${editavel ? 'cursor-move touch-none select-none focus-visible:ring-2 focus-visible:ring-blue-500' : ''}`}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
      />
      {editavel && (
        <div className="cartao p-3 text-sm" style={{ width: largura }}>
          {sel && ajSel ? (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-medium">
                  {NOMES[sel.parte]} <span className="text-texto-suave">· {itens[sel.item]?.nome || 'Produto'}</span>
                </span>
                {aoAjustar && (
                  <button className="btn btn-sm btn-fantasma shrink-0" title="Tira os ajustes feitos só nesta arte"
                    onClick={() => aoAjustar(sel.item, { ...ajSel, [sel.parte]: { ...DESLOC_ZERO, al: ajSel[sel.parte].al } })}>
                    <RotateCcw size={13} /> Voltar ao lugar
                  </button>
                )}
              </div>
              <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-texto-suave">
                <span className="flex items-center gap-1">
                  Mover
                  {SETAS.map(([titulo, Icone, dx, dy]) => (
                    <button key={titulo} type="button" title={titulo} aria-label={titulo} className="btn btn-sm btn-secundario p-1" onClick={() => empurrar(dx, dy)}><Icone size={13} /></button>
                  ))}
                </span>
                {aoAjustar && (sel.parte === 'nome' || sel.parte === 'descricao' || sel.parte === 'obs') && (
                  <span className="flex items-center gap-2">
                    Alinhar
                    <BotoesAlinhar
                      valor={ajSel[sel.parte].al ?? alinhamentoPadrao(sel.parte, itens.length, zonaSel)}
                      aoMudar={(al) => aoAjustar(sel.item, { ...ajSel, [sel.parte]: { ...ajSel[sel.parte], al } })}
                    />
                  </span>
                )}
              </div>
              {aoAjustar && (
                <label className="flex items-center gap-3 text-xs text-texto-suave">
                  <span className="w-12">Tamanho</span>
                  <input
                    type="range" min={0.4} max={2} step={0.02} value={ajSel[sel.parte].s} className="min-w-0 flex-1 accent-blue-600"
                    onChange={(e) => aoAjustar(sel.item, { ...ajSel, [sel.parte]: { ...ajSel[sel.parte], s: Number(e.target.value) } })}
                  />
                  <span className="w-10 text-right tabular-nums">{Math.round(ajSel[sel.parte].s * 100)}%</span>
                </label>
              )}
              {aoAjustar && sel.parte === 'foto' && (
                <label className="mt-1 flex items-center gap-3 text-xs text-texto-suave">
                  <span className="w-12">Girar</span>
                  <input
                    type="range" min={-180} max={180} step={1} value={ajSel.foto.r ?? 0} className="min-w-0 flex-1 accent-blue-600"
                    onChange={(e) => aoAjustar(sel.item, { ...ajSel, foto: { ...ajSel.foto, r: Number(e.target.value) } })}
                  />
                  <input
                    type="number" min={-180} max={180} aria-label="Graus" value={ajSel.foto.r ?? 0} className="campo w-14 px-1 py-0.5 text-right text-xs"
                    onChange={(e) => aoAjustar(sel.item, { ...ajSel, foto: { ...ajSel.foto, r: Math.max(-180, Math.min(180, Number(e.target.value) || 0)) } })}
                  />
                </label>
              )}
              <p className="mt-2 text-xs text-texto-fraco">Arraste na arte ou use as setas. As linhas rosa mostram quando está alinhado; segure Alt para soltar sem grudar.</p>
            </>
          ) : (
            <p className="text-xs text-texto-suave">
              Clique na foto, no nome, na descrição ou no preço para mover{aoAjustar ? ', mudar o tamanho ou girar a foto' : ''}.
              {destravado && mostrarGuias && ' O quadradinho no canto muda o tamanho da guia.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
