import { useState } from 'react';
import { Loader2, Sparkles, Image as ImageIcon, X } from 'lucide-react';
import { removerFundo } from '../lib/imagem.ts';
import { melhorarComIA } from '../lib/ia.ts';
import type { ItemArte } from '../lib/types.ts';

type Props = {
  item: ItemArte;
  /** Tirando o fundo pelo botão "Tirar o fundo de todas". */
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

/** Tira o fundo da foto original e guarda a versão no item (usado aqui e no "tirar de todas"). */
export async function calcularSemFundo(item: ItemArte): Promise<Partial<ItemArte>> {
  const b = await removerFundo(await blobOriginal(item));
  const url = URL.createObjectURL(b);
  return { fotoSemFundoBlob: b, fotoSemFundoUrl: url, fotoBlob: b, fotoUrl: url, fotoOrigem: 'sem_fundo' };
}

export default function FotoItem({ item, ocupado, aoMudar }: Props) {
  const [trabalhando, setTrabalhando] = useState('');
  const [erro, setErro] = useState('');
  const [comparar, setComparar] = useState<{ url: string; blob: Blob } | null>(null);

  // versões que já existem (a do banco conta como pronta)
  const temSemFundo = !!item.fotoSemFundoUrl || (item.fotoOrigem === 'sem_fundo' && !!item.fotoUrl);
  const temIA = !!item.fotoIaUrl || (item.fotoOrigem === 'ia' && !!item.fotoUrl);

  function original() {
    setErro('');
    const url = item.fotoOriginalUrl ?? item.fotoUrl;
    // guarda a versão atual antes de trocar, para voltar sem refazer
    const guardar: Partial<ItemArte> = {};
    if (item.fotoOrigem === 'sem_fundo' && !item.fotoSemFundoUrl) Object.assign(guardar, { fotoSemFundoUrl: item.fotoUrl, fotoSemFundoBlob: item.fotoBlob });
    if (item.fotoOrigem === 'ia' && !item.fotoIaUrl) Object.assign(guardar, { fotoIaUrl: item.fotoUrl, fotoIaBlob: item.fotoBlob });
    aoMudar({ ...guardar, fotoUrl: url, fotoBlob: item.fotoOriginalBlob ?? null, fotoOrigem: 'original' });
  }

  async function semFundo() {
    setErro('');
    if (item.fotoSemFundoUrl) {
      return aoMudar({ fotoUrl: item.fotoSemFundoUrl, fotoBlob: item.fotoSemFundoBlob ?? null, fotoOrigem: 'sem_fundo' });
    }
    if (item.fotoOrigem === 'sem_fundo') return;
    setTrabalhando('Tirando o fundo…');
    try {
      aoMudar(await calcularSemFundo(item));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setTrabalhando('');
    }
  }

  async function gerarIA() {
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

  function ia() {
    if (item.fotoIaUrl) return aoMudar({ fotoUrl: item.fotoIaUrl, fotoBlob: item.fotoIaBlob ?? null, fotoOrigem: 'ia' });
    if (item.fotoOrigem === 'ia') return;
    void gerarIA();
  }

  const ativo = !!trabalhando || !!ocupado;
  const opcao = (sel: boolean) =>
    `flex-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${sel ? 'bg-blue-600 text-white' : 'text-texto-suave hover:bg-superficie-hover hover:text-texto'}`;

  return (
    <div className="flex w-48 shrink-0 flex-col gap-1.5">
      <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-lg border border-borda" style={xadrez}>
        {item.fotoUrl ? <img src={item.fotoUrl} className="max-h-full max-w-full object-contain" /> : <ImageIcon className="text-texto-fraco" />}
        {ativo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/60 p-2 text-center text-[11px] text-white">
            <Loader2 className="animate-spin" size={18} />
            {trabalhando || 'Tirando o fundo…'}
          </div>
        )}
      </div>
      <div className="flex gap-0.5 rounded-md border border-borda bg-superficie p-0.5" role="group" aria-label="Versão da foto">
        <button disabled={ativo} onClick={original} className={opcao(item.fotoOrigem === 'original')}>Original</button>
        <button disabled={ativo} onClick={semFundo} className={opcao(item.fotoOrigem === 'sem_fundo')} title={temSemFundo ? 'Versão sem fundo já pronta' : 'Tirar o fundo (grátis)'}>
          Sem fundo
        </button>
        <button disabled={ativo} onClick={ia} className={`${opcao(item.fotoOrigem === 'ia')} inline-flex items-center justify-center gap-0.5`} title={temIA ? 'Versão da IA já pronta' : 'Melhorar com IA (pago)'}>
          <Sparkles size={11} /> IA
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
              {[
                ['Original', item.fotoOriginalUrl ?? item.fotoUrl ?? ''],
                ['Melhorada', comparar.url],
              ].map(([rotulo, src]) => (
                <figure key={rotulo}>
                  <div className="flex h-72 items-center justify-center rounded-lg border border-borda" style={xadrez}>
                    <img src={src} className="max-h-full max-w-full object-contain" />
                  </div>
                  <figcaption className="mt-1 text-center text-xs text-texto-suave">{rotulo}</figcaption>
                </figure>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button className="btn btn-secundario" onClick={() => setComparar(null)}>Reprovar</button>
              <button className="btn btn-secundario" onClick={() => { setComparar(null); void gerarIA(); }}>Tentar de novo</button>
              <button
                className="btn btn-sucesso"
                onClick={() => {
                  aoMudar({ fotoIaBlob: comparar.blob, fotoIaUrl: comparar.url, fotoBlob: comparar.blob, fotoUrl: comparar.url, fotoOrigem: 'ia' });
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
