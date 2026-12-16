import type { ItemArte } from './types.ts';

/** Rascunho da tela Criar artes, guardado no navegador (IndexedDB aceita as fotos em Blob).
 * Dentro do Hub o iframe recarrega ao trocar de ferramenta; sem isso o trabalho se perderia. */
export type Rascunho = {
  layoutId: string;
  porArte: number;
  data: string;
  validade: string;
  itens: ItemArte[];
};

const BANCO = 'criador-artes';
const LOJA = 'rascunho';
const CHAVE = 'atual';

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LOJA);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function operar<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const req = f(db.transaction(LOJA, modo).objectStore(LOJA));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function salvarRascunho(r: Rascunho) {
  try {
    // URLs blob: não sobrevivem ao recarregar; guardamos os Blobs e recriamos as URLs ao abrir
    const itens = r.itens.map((i) => ({
      ...i,
      fotoUrl: i.fotoUrl?.startsWith('blob:') ? null : i.fotoUrl,
      fotoOriginalUrl: i.fotoOriginalUrl?.startsWith('blob:') ? null : i.fotoOriginalUrl,
    }));
    await operar('readwrite', (s) => s.put({ ...r, itens }, CHAVE));
  } catch {
    /* navegador sem IndexedDB: segue sem rascunho */
  }
}

export async function lerRascunho(): Promise<Rascunho | null> {
  try {
    const r = (await operar('readonly', (s) => s.get(CHAVE))) as Rascunho | undefined;
    if (!r) return null;
    r.itens = r.itens.map((i) => ({
      ...i,
      fotoUrl: i.fotoUrl ?? (i.fotoBlob ? URL.createObjectURL(i.fotoBlob) : null),
      fotoOriginalUrl: i.fotoOriginalUrl ?? (i.fotoOriginalBlob ? URL.createObjectURL(i.fotoOriginalBlob) : null),
    }));
    return r;
  } catch {
    return null;
  }
}

export async function apagarRascunho() {
  try {
    await operar('readwrite', (s) => s.delete(CHAVE));
  } catch {
    /* sem IndexedDB */
  }
}
