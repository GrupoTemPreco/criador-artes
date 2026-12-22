import { AlignCenter, AlignLeft, AlignRight } from 'lucide-react';
import type { Alinhamento } from '../lib/types.ts';

const OPCOES = [
  ['left', AlignLeft, 'Alinhar à esquerda'],
  ['center', AlignCenter, 'Centralizar'],
  ['right', AlignRight, 'Alinhar à direita'],
] as const;

export default function BotoesAlinhar({ valor, aoMudar }: { valor: Alinhamento; aoMudar: (a: Alinhamento) => void }) {
  return (
    <span className="inline-flex rounded-md border border-borda">
      {OPCOES.map(([al, Icone, titulo]) => (
        <button key={al} type="button" title={titulo} aria-label={titulo} aria-pressed={valor === al} onClick={() => aoMudar(al)}
          className={`rounded p-1 transition-colors ${valor === al ? 'bg-blue-600 text-white' : 'text-texto-suave hover:bg-superficie-hover hover:text-texto'}`}>
          <Icone size={13} />
        </button>
      ))}
    </span>
  );
}
