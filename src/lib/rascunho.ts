import type { ItemArte, Marca, Zona } from './types.ts';

/** Rascunho da tela Criar artes, guardado no navegador (IndexedDB aceita as fotos em Blob).
 * Dentro do Hub o iframe recarrega ao trocar de ferramenta; sem isso o trabalho se perderia. */
export type Rascunho = {
  /** Editando uma arte da galeria (salvar substitui essa arte). */
  editarId?: string | null;
  pastaId?: string | null;
  marca?: Marca | null;
  layoutId: string;
  porArte: number;
  /** Quantidade por arte, quando não é igual para todas. */
  caps?: number[];
  /** Guias próprias da arte aberta da galeria. */
  zonasArte?: Record<string, Zona[] | null> | null;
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
    const semBlob = (u?: string | null) => (u?.startsWith('blob:') ? null : u ?? null);
    const itens = r.itens.map((i) => ({
      ...i,
      fotoUrl: semBlob(i.fotoUrl),
      fotoOriginalUrl: semBlob(i.fotoOriginalUrl),
      fotoSemFundoUrl: semBlob(i.fotoSemFundoUrl),
      fotoIaUrl: semBlob(i.fotoIaUrl),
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
    const url = (u: string | null | undefined, b?: Blob | null) => u ?? (b ? URL.createObjectURL(b) : null);
    r.itens = r.itens.map((i) => ({
      ...i,
      fotoUrl: url(i.fotoUrl, i.fotoBlob),
      fotoOriginalUrl: url(i.fotoOriginalUrl, i.fotoOriginalBlob),
      fotoSemFundoUrl: url(i.fotoSemFundoUrl, i.fotoSemFundoBlob),
      fotoIaUrl: url(i.fotoIaUrl, i.fotoIaBlob),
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
