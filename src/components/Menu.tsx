import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MoreVertical } from 'lucide-react';

export type OpcaoMenu = { rotulo: string; icone: ReactNode; aoClicar: () => void; perigo?: boolean; desligado?: boolean };

/** Botão de 3 pontinhos com lista de opções. */
export default function Menu({ opcoes, titulo = 'Mais opções' }: { opcoes: OpcaoMenu[]; titulo?: string }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    window.addEventListener('pointerdown', fora);
    window.addEventListener('keydown', tecla);
    return () => {
      window.removeEventListener('pointerdown', fora);
      window.removeEventListener('keydown', tecla);
    };
  }, [aberto]);
  return (
    <div ref={ref} className="relative">
      <button title={titulo} aria-label={titulo} aria-haspopup="menu" aria-expanded={aberto} className="btn btn-sm btn-fantasma p-1.5" onClick={() => setAberto((a) => !a)}>
        <MoreVertical size={16} />
      </button>
      {aberto && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-borda bg-superficie-forte p-1 shadow-xl">
          {opcoes.map((o) => (
            <button key={o.rotulo} role="menuitem" disabled={o.desligado}
              className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-superficie-hover disabled:cursor-not-allowed disabled:opacity-40 ${o.perigo ? 'text-chip-critico-texto' : 'text-texto'}`}
              onClick={() => { setAberto(false); o.aoClicar(); }}>
              {o.icone} {o.rotulo}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
