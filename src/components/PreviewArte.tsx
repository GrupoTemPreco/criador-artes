import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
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
  /** Guias destravadas: arrastar e redimensionar as caixas em vez das peças. */
  zonasEditando?: Zona[] | null;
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

export default function PreviewArte({ layout, itens, validade, logos, largura = 320, aoAjustar, mostrarGuias, zonasEditando, aoMudarZonas, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const caixas = useRef<Caixas>([]);
  const [base, setBase] = useState<Omit<DadosRender, 'itens' | 'validade'> | null>(null);
  const [erro, setErro] = useState('');
  const [sel, setSel] = useState<Sel>(null);
  const arraste = useRef<{ x: number; y: number; base: Ajuste; caixa: Rect } | null>(null);
  const [linhas, setLinhas] = useState<Linhas | null>(null);
  const arrasteZona = useRef<{ x: number; y: number; i: number; parte: Parte; modo: 'mover' | 'tamanho'; r: Rect } | null>(null);

  // só recarrega imagens quando o conjunto de fotos muda (não a cada arraste)
  const chaveFotos = useMemo(() => itens.map((i) => i.fotoUrl ?? '').join('|'), [itens]);
  useEffect(() => {
    let vivo = true;
    montarDados(layout, itens, validade, logos)
      .then(({ itens: _i, validade: _v, ...resto }) => vivo && (setBase(resto), setErro('')))
      .catch((e) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, chaveFotos, logos]);

  useEffect(() => {
    if (!base || !ref.current) return;
    caixas.current = desenharArte(ref.current, {
      ...base, itens, validade, selecionado: aoAjustar && !zonasEditando ? sel : null, mostrarGuias: !!aoAjustar && mostrarGuias, linhas,
      zonasEditando: zonasEditando ?? null,
    }, aoAjustar ? 1 : Math.min(1, (largura * 2) / layout.largura));
  }, [base, largura, layout.largura, itens, validade, sel, aoAjustar, mostrarGuias, linhas, zonasEditando]);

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

  function apertarZona(e: React.PointerEvent) {
    if (!zonasEditando) return;
    const p = ponto(e);
    const folga = ALCA;
    for (const parte of ORDEM_CLIQUE)
      for (let i = 0; i < zonasEditando.length; i++) {
        const r = zonasEditando[i][parte];
        if (!r) continue;
        const naAlca = Math.abs(p.x - (r.x + r.w)) <= folga && Math.abs(p.y - (r.y + r.h)) <= folga;
        const dentro = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
        if (naAlca || dentro) {
          arrasteZona.current = { ...p, i, parte, modo: naAlca ? 'tamanho' : 'mover', r: { ...r } };
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          return;
        }
      }
  }

  function moverZona(e: React.PointerEvent) {
    const a = arrasteZona.current;
    if (!a || !zonasEditando || !aoMudarZonas) return;
    const p = ponto(e);
    let dx = p.x - a.x;
    let dy = p.y - a.y;
    let novo: Rect;
    if (a.modo === 'mover') {
      const { alvosX, alvosY } = alvosDeAlinhamento((i, parte) => i === a.i && parte === a.parte, zonasEditando as Caixas);
      const g = e.altKey ? { dx: 0, dy: 0, linhas: null } : grudar({ ...a.r, x: a.r.x + dx, y: a.r.y + dy }, alvosX, alvosY, 7 * (layout.largura / largura));
      dx += g.dx;
      dy += g.dy;
      setLinhas(g.linhas && (g.linhas.x.length || g.linhas.y.length) ? g.linhas : null);
      novo = { ...a.r, x: a.r.x + dx, y: a.r.y + dy };
    } else {
      novo = { ...a.r, w: Math.max(24, a.r.w + dx), h: Math.max(16, a.r.h + dy) };
    }
    aoMudarZonas(zonasEditando.map((z, i) => (i === a.i ? { ...z, [a.parte]: novo } : z)));
  }

  function aoApertar(e: React.PointerEvent) {
    if (zonasEditando) return apertarZona(e);
    if (!aoAjustar) return;
    const p = ponto(e);
    let achou: Sel = null;
    for (const parte of ORDEM_CLIQUE) {
      caixas.current.forEach((c, i) => {
        const r = c[parte];
        const folga = 8;
        if (!achou && r && p.x >= r.x - folga && p.x <= r.x + r.w + folga && p.y >= r.y - folga && p.y <= r.y + r.h + folga)
          achou = { item: i, parte };
      });
      if (achou) break;
    }
    setSel(achou);
    if (achou) {
      const a = achou as { item: number; parte: Parte };
      arraste.current = { ...p, base: normalizarAjuste(itens[a.item].ajuste), caixa: caixas.current[a.item][a.parte]! };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
  }

  function aoMover(e: React.PointerEvent) {
    if (zonasEditando) return moverZona(e);
    if (!arraste.current || !sel || !aoAjustar) return;
    const p = ponto(e);
    const { base: b, caixa } = arraste.current;
    let mx = p.x - arraste.current.x;
    let my = p.y - arraste.current.y;
    const { alvosX, alvosY } = alvosDeAlinhamento((i, parte) => i === sel.item && parte === sel.parte, caixas.current);
    const tol = 7 * (layout.largura / largura);
    const g = e.altKey ? { dx: 0, dy: 0, linhas: null } : grudar({ ...caixa, x: caixa.x + mx, y: caixa.y + my }, alvosX, alvosY, tol);
    mx += g.dx;
    my += g.dy;
    setLinhas(g.linhas && (g.linhas.x.length || g.linhas.y.length) ? g.linhas : null);
    const d = b[sel.parte];
    aoAjustar(sel.item, { ...b, [sel.parte]: { ...d, dx: d.dx + mx, dy: d.dy + my } });
  }

  function aoTeclar(e: React.KeyboardEvent) {
    if (!sel || !aoAjustar) return;
    const passo = e.shiftKey ? 10 : 2;
    const mov: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    const m = mov[e.key];
    if (e.key === 'Escape') return setSel(null);
    if (!m) return;
    e.preventDefault();
    const aj = normalizarAjuste(itens[sel.item].ajuste);
    const d = aj[sel.parte];
    aoAjustar(sel.item, { ...aj, [sel.parte]: { ...d, dx: d.dx + m[0], dy: d.dy + m[1] } });
  }

  const ajSel = sel ? normalizarAjuste(itens[sel.item]?.ajuste) : null;

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
      <canvas
        ref={ref}
        tabIndex={aoAjustar ? 0 : -1}
        onKeyDown={aoTeclar}
        style={{ width: largura, aspectRatio: `${layout.largura} / ${layout.altura}` }}
        className={`rounded-lg bg-white shadow-lg outline-none ${aoAjustar ? 'cursor-move touch-none focus-visible:ring-2 focus-visible:ring-blue-500' : ''}`}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={() => {
          arraste.current = null;
          arrasteZona.current = null;
          setLinhas(null);
        }}
      />
      {aoAjustar && (
        <div className="cartao p-3 text-sm" style={{ width: largura }}>
          {zonasEditando ? (
            <p className="text-xs text-texto-suave">
              <b className="text-texto">Guias destravadas.</b> Arraste as caixas para mudar o lugar e puxe o quadradinho do canto para mudar o tamanho. Depois clique em <b className="text-texto">Travar guias</b>.
            </p>
          ) : sel && ajSel ? (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-medium">
                  {NOMES[sel.parte]} <span className="text-texto-suave">· {itens[sel.item]?.nome || 'Produto'}</span>
                </span>
                <button
                  className="btn btn-sm btn-fantasma"
                  onClick={() => aoAjustar(sel.item, { ...ajSel, [sel.parte]: { ...DESLOC_ZERO, al: ajSel[sel.parte].al } })}
                >
                  <RotateCcw size={13} /> Voltar ao lugar
                </button>
              </div>
              {(sel.parte === 'nome' || sel.parte === 'descricao' || sel.parte === 'obs') && (
                <div className="mb-2 flex items-center gap-3 text-xs text-texto-suave">
                  Alinhamento
                  <BotoesAlinhar
                    valor={ajSel[sel.parte].al ?? alinhamentoPadrao(sel.parte, itens.length, !!layout.config.zonas?.[String(itens.length)])}
                    aoMudar={(al) => aoAjustar(sel.item, { ...ajSel, [sel.parte]: { ...ajSel[sel.parte], al } })}
                  />
                </div>
              )}
              <label className="flex items-center gap-3 text-xs text-texto-suave">
                Tamanho
                <input
                  type="range" min={0.4} max={2} step={0.02} value={ajSel[sel.parte].s} className="flex-1 accent-blue-600"
                  onChange={(e) => aoAjustar(sel.item, { ...ajSel, [sel.parte]: { ...ajSel[sel.parte], s: Number(e.target.value) } })}
                />
                <span className="w-10 text-right tabular-nums">{Math.round(ajSel[sel.parte].s * 100)}%</span>
              </label>
              <p className="mt-2 text-xs text-texto-fraco">Arraste na arte ou use as setas (Shift move mais). As linhas rosa mostram quando está alinhado; segure Alt para soltar sem grudar.</p>
            </>
          ) : (
            <p className="text-xs text-texto-suave">Clique na foto, no nome, na descrição ou no preço para mover ou mudar o tamanho.</p>
          )}
        </div>
      )}
    </div>
  );
}
