import { useEffect, useRef, useState } from 'react';
import { desenharArte, type Caixas, type DadosRender } from '../lib/render.ts';
import { montarDados } from '../lib/arte.ts';
import type { Ajuste, ItemArte, Layout, Logo } from '../lib/types.ts';

type Props = {
  layout: Layout;
  itens: ItemArte[];
  validade: string;
  logos: Logo[];
  largura?: number;
  /** Sem isto, a prévia é só leitura. */
  aoAjustar?: (indice: number, ajuste: Ajuste) => void;
};

type Sel = { item: number; parte: 'foto' | 'texto' } | null;

export default function PreviewArte({ layout, itens, validade, logos, largura = 320, aoAjustar }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const caixas = useRef<Caixas>([]);
  const [dados, setDados] = useState<DadosRender | null>(null);
  const [erro, setErro] = useState('');
  const [sel, setSel] = useState<Sel>(null);
  const arraste = useRef<{ x: number; y: number; base: Ajuste } | null>(null);

  useEffect(() => {
    let vivo = true;
    montarDados(layout, itens, validade, logos)
      .then((d) => vivo && (setDados(d), setErro('')))
      .catch((e) => vivo && setErro(e.message));
    return () => {
      vivo = false;
    };
  }, [layout, itens, validade, logos]);

  useEffect(() => {
    if (!dados || !ref.current) return;
    caixas.current = desenharArte(ref.current, { ...dados, selecionado: aoAjustar ? sel : null });
  }, [dados, sel, aoAjustar]);

  function ponto(e: React.PointerEvent) {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * layout.largura, y: ((e.clientY - r.top) / r.height) * layout.altura };
  }

  function dentro(p: { x: number; y: number }, r: { x: number; y: number; w: number; h: number } | null) {
    return !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  function aoApertar(e: React.PointerEvent) {
    if (!aoAjustar) return;
    const p = ponto(e);
    let achou: Sel = null;
    caixas.current.forEach((c, i) => {
      if (dentro(p, c.texto)) achou = { item: i, parte: 'texto' };
    });
    if (!achou)
      caixas.current.forEach((c, i) => {
        if (dentro(p, c.foto)) achou = { item: i, parte: 'foto' };
      });
    setSel(achou);
    if (achou) {
      arraste.current = { ...p, base: { ...itens[(achou as { item: number }).item].ajuste } };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
  }

  function aoMover(e: React.PointerEvent) {
    if (!arraste.current || !sel || !aoAjustar) return;
    const p = ponto(e);
    const dx = p.x - arraste.current.x;
    const dy = p.y - arraste.current.y;
    const b = arraste.current.base;
    aoAjustar(sel.item, sel.parte === 'foto' ? { ...b, fdx: b.fdx + dx, fdy: b.fdy + dy } : { ...b, tdx: b.tdx + dx, tdy: b.tdy + dy });
  }

  const itemSel = sel ? itens[sel.item] : null;

  return (
    <div className="flex flex-col items-center gap-2">
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <canvas
        ref={ref}
        style={{ width: largura, aspectRatio: `${layout.largura} / ${layout.altura}` }}
        className={`rounded shadow bg-white ${aoAjustar ? 'cursor-move touch-none' : ''}`}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={() => (arraste.current = null)}
      />
      {aoAjustar && itemSel && sel && (
        <div className="w-full rounded bg-white p-2 text-xs shadow">
          <p className="mb-1 font-semibold">{itemSel.nome || 'Produto'} · {sel.parte === 'foto' ? 'foto' : 'texto e preço'}</p>
          {sel.parte === 'foto' && (
            <label className="flex items-center gap-2">
              Tamanho
              <input
                type="range" min={0.4} max={1.8} step={0.02} value={itemSel.ajuste.escala} className="flex-1"
                onChange={(e) => aoAjustar(sel.item, { ...itemSel.ajuste, escala: Number(e.target.value) })}
              />
            </label>
          )}
          <button
            className="mt-1 text-blue-700 underline"
            onClick={() =>
              aoAjustar(sel.item, sel.parte === 'foto'
                ? { ...itemSel.ajuste, fdx: 0, fdy: 0, escala: 1 }
                : { ...itemSel.ajuste, tdx: 0, tdy: 0 })
            }
          >
            Voltar à posição original
          </button>
        </div>
      )}
      {aoAjustar && !sel && <p className="text-xs text-slate-500">Toque na foto ou no preço para mover.</p>}
    </div>
  );
}
