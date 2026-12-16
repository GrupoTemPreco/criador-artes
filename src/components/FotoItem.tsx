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
    'linear-gradient(45deg,var(--xadrez) 25%,transparent 25%),linear-gradient(-45deg,var(--xadrez) 25%,transparent 25%),linear-gradient(45deg,transparent 75%,var(--xadrez) 75%),linear-gradient(-45deg,transparent 75%,var(--xadrez) 75%)',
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
    setTrabalhando('Tirando o fundo…');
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
    <div className="flex w-40 shrink-0 flex-col gap-1.5">
      <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-lg border border-borda" style={xadrez}>
        {item.fotoUrl ? (
          <img src={item.fotoUrl} className="max-h-full max-w-full object-contain" />
        ) : (
          <ImageIcon className="text-texto-fraco" />
        )}
        {ativo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/60 p-2 text-center text-[11px] text-white">
            <Loader2 className="animate-spin" size={18} />
            {trabalhando || 'Na fila…'}
          </div>
        )}
      </div>
      <span className={`chip w-fit ${item.fotoOrigem === 'ia' ? 'chip-roxo' : item.fotoOrigem === 'sem_fundo' ? 'chip-sucesso' : 'chip-info'}`}>{ROTULO[item.fotoOrigem]}</span>
      <div className="flex flex-wrap gap-1 text-[11px]">
        <button disabled={!!ativo} onClick={semFundo} className="btn btn-sm btn-secundario px-2">
          <Eraser size={12} /> Tirar fundo
        </button>
        <button disabled={!!ativo} onClick={usarOriginal} className="btn btn-sm btn-secundario px-2">
          Original
        </button>
        <button disabled={!!ativo} onClick={ia} className="btn btn-sm chip-roxo border px-2">
          <Sparkles size={12} /> Melhorar com IA
        </button>
      </div>
      {erro && <p className="text-[11px] text-chip-critico-texto">{erro}</p>}

      {comparar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-borda bg-superficie-forte p-5 text-texto">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Resultado da IA — confira o rótulo antes de aprovar</h3>
              <button className="btn btn-sm btn-fantasma" onClick={() => setComparar(null)}><X size={18} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <figure>
                <div className="flex h-72 items-center justify-center rounded-lg border border-borda" style={xadrez}>
                  <img src={item.fotoOriginalUrl ?? item.fotoUrl ?? ''} className="max-h-full max-w-full object-contain" />
                </div>
                <figcaption className="mt-1 text-center text-xs text-texto-suave">Original</figcaption>
              </figure>
              <figure>
                <div className="flex h-72 items-center justify-center rounded-lg border border-borda" style={xadrez}>
                  <img src={comparar.url} className="max-h-full max-w-full object-contain" />
                </div>
                <figcaption className="mt-1 text-center text-xs text-texto-suave">Melhorada</figcaption>
              </figure>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn btn-secundario" onClick={() => setComparar(null)}>Reprovar</button>
              <button className="btn btn-secundario" onClick={() => { setComparar(null); void ia(); }}>Tentar de novo</button>
              <button
                className="btn btn-sucesso"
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
