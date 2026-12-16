import { useState } from 'react';
import { Loader2, Sparkles, Eraser, Image as ImageIcon, X } from 'lucide-react';
import { removerFundo } from '../lib/imagem.ts';
import { melhorarComIA } from '../lib/ia.ts';
import type { ItemArte } from '../lib/types.ts';

type Props = {
  item: ItemArte;
  ocupado?: boolean;
  aoMudar: (parcial: Partial<ItemArte>) => void;
};

const xadrez = {
  backgroundImage:
    'linear-gradient(45deg,#e5e7eb 25%,transparent 25%),linear-gradient(-45deg,#e5e7eb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e5e7eb 75%),linear-gradient(-45deg,transparent 75%,#e5e7eb 75%)',
  backgroundSize: '14px 14px',
  backgroundPosition: '0 0,0 7px,7px -7px,-7px 0',
};

async function blobOriginal(item: ItemArte): Promise<Blob> {
  if (item.fotoOriginalBlob) return item.fotoOriginalBlob;
  const url = item.fotoOriginalUrl ?? item.fotoUrl;
  if (!url) throw new Error('Produto sem foto');
  const r = await fetch(url);
  return r.blob();
}

const ROTULO = { original: 'Original', sem_fundo: 'Sem fundo', ia: 'Melhorada (IA)' } as const;

export default function FotoItem({ item, ocupado, aoMudar }: Props) {
  const [trabalhando, setTrabalhando] = useState('');
  const [erro, setErro] = useState('');
  const [comparar, setComparar] = useState<{ url: string; blob: Blob } | null>(null);

  async function semFundo() {
    setErro('');
    setTrabalhando('Removendo fundo…');
    try {
      const b = await removerFundo(await blobOriginal(item));
      aoMudar({ fotoBlob: b, fotoUrl: URL.createObjectURL(b), fotoOrigem: 'sem_fundo' });
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setTrabalhando('');
    }
  }

  async function usarOriginal() {
    const b = await blobOriginal(item);
    aoMudar({ fotoBlob: b, fotoUrl: item.fotoOriginalUrl ?? URL.createObjectURL(b), fotoOrigem: 'original' });
  }

  async function ia() {
    setErro('');
    setTrabalhando('IA tratando a foto (até 1 min)…');
    try {
      const tratada = await melhorarComIA(await blobOriginal(item));
      setTrabalhando('Tirando o fundo branco…');
      const sem = await removerFundo(tratada);
      setComparar({ url: URL.createObjectURL(sem), blob: sem });
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setTrabalhando('');
    }
  }

  const ativo = trabalhando || ocupado;

  return (
    <div className="flex w-36 shrink-0 flex-col gap-1">
      <div className="relative flex h-32 items-center justify-center overflow-hidden rounded border bg-white" style={xadrez}>
        {item.fotoUrl ? (
          <img src={item.fotoUrl} className="max-h-full max-w-full object-contain" />
        ) : (
          <ImageIcon className="text-slate-300" />
        )}
        {ativo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/80 p-2 text-center text-[11px]">
            <Loader2 className="animate-spin" size={18} />
            {trabalhando || 'Na fila…'}
          </div>
        )}
      </div>
      <span className="text-[11px] text-slate-500">{ROTULO[item.fotoOrigem]}</span>
      <div className="flex flex-wrap gap-1 text-[11px]">
        <button disabled={!!ativo} onClick={semFundo} className="flex items-center gap-1 rounded border px-1.5 py-0.5 disabled:opacity-40">
          <Eraser size={12} /> Tirar fundo
        </button>
        <button disabled={!!ativo} onClick={usarOriginal} className="rounded border px-1.5 py-0.5 disabled:opacity-40">
          Original
        </button>
        <button disabled={!!ativo} onClick={ia} className="flex items-center gap-1 rounded border border-violet-300 bg-violet-50 px-1.5 py-0.5 text-violet-800 disabled:opacity-40">
          <Sparkles size={12} /> Melhorar com IA
        </button>
      </div>
      {erro && <p className="text-[11px] text-red-600">{erro}</p>}

      {comparar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Resultado da IA — confira o rótulo antes de aprovar</h3>
              <button onClick={() => setComparar(null)}><X /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <figure>
                <div className="flex h-72 items-center justify-center rounded border" style={xadrez}>
                  <img src={item.fotoOriginalUrl ?? item.fotoUrl ?? ''} className="max-h-full max-w-full object-contain" />
                </div>
                <figcaption className="mt-1 text-center text-xs">Original</figcaption>
              </figure>
              <figure>
                <div className="flex h-72 items-center justify-center rounded border" style={xadrez}>
                  <img src={comparar.url} className="max-h-full max-w-full object-contain" />
                </div>
                <figcaption className="mt-1 text-center text-xs">Melhorada</figcaption>
              </figure>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className="rounded border px-3 py-1.5" onClick={() => setComparar(null)}>Reprovar</button>
              <button className="rounded border px-3 py-1.5" onClick={() => { setComparar(null); void ia(); }}>Tentar de novo</button>
              <button
                className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                onClick={() => {
                  aoMudar({ fotoBlob: comparar.blob, fotoUrl: comparar.url, fotoOrigem: 'ia' });
                  setComparar(null);
                }}
              >
                Aprovar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
