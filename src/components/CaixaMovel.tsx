import { useRef } from 'react';
import type { Rect } from '../lib/types.ts';

type Props = {
  rotulo: string;
  cor: string;
  r: Rect;
  /** px da tela por px do layout. */
  k: number;
  /** Mantém a proporção ao redimensionar. */
  proporcional?: boolean;
  aoMover: (r: Rect) => void;
  aoSoltar: () => void;
};

/** Caixa por cima da prévia: arrasta para mover, puxa o canto para mudar o tamanho. */
export default function CaixaMovel({ rotulo, cor, r, k, proporcional, aoMover, aoSoltar }: Props) {
  const inicio = useRef<{ x: number; y: number; r: Rect; tamanho: boolean } | null>(null);
  const apertar = (tamanho: boolean) => (e: React.PointerEvent) => {
    e.stopPropagation();
    inicio.current = { x: e.clientX, y: e.clientY, r, tamanho };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const mover = (e: React.PointerEvent) => {
    const a = inicio.current;
    if (!a) return;
    e.stopPropagation();
    const dx = (e.clientX - a.x) / k;
    const dy = (e.clientY - a.y) / k;
    if (!a.tamanho) return aoMover({ ...a.r, x: a.r.x + dx, y: a.r.y + dy });
    if (proporcional) {
      const s = Math.max(0.2, 1 + (dx / a.r.w + dy / a.r.h) / 2);
      return aoMover({ ...a.r, w: a.r.w * s, h: a.r.h * s });
    }
    aoMover({ ...a.r, w: Math.max(40, a.r.w + dx), h: Math.max(20, a.r.h + dy) });
  };
  const soltar = () => {
    if (!inicio.current) return;
    inicio.current = null;
    aoSoltar();
  };
  return (
    <div data-caixa={rotulo} className="absolute cursor-move touch-none border-2 border-dashed"
      style={{ left: r.x * k, top: r.y * k, width: r.w * k, height: r.h * k, borderColor: cor }}
      onPointerDown={apertar(false)} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
      <span className="absolute -top-4 left-0 whitespace-nowrap px-1 text-[10px] font-semibold leading-4 text-white" style={{ background: cor }}>{rotulo}</span>
      <span data-alca className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize touch-none border-2 bg-white" style={{ borderColor: cor }}
        onPointerDown={apertar(true)} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} />
    </div>
  );
}
