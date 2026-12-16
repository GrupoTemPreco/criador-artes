import { createClient } from '@supabase/supabase-js';
import { pedirTokenNovo, tokenAtual } from './hub.ts';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const SUPABASE_CHAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configurado = Boolean(SUPABASE_URL && SUPABASE_CHAVE);

/** Se a chamada voltar 401 (token vencido), pede um token novo ao Hub e repete uma vez. */
async function fetchComRenovacao(input: RequestInfo | URL, init?: RequestInit) {
  const resp = await fetch(input, init);
  if (resp.status !== 401) return resp;
  const novo = await pedirTokenNovo();
  if (!novo) return resp;
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${novo}`);
  return fetch(input, { ...init, headers });
}

/** Cliente no schema "artes". O login é do Hub: o token chega por postMessage e fica só em memória. */
export const supabase = createClient(SUPABASE_URL ?? 'http://localhost', SUPABASE_CHAVE ?? 'sem-chave', {
  db: { schema: 'artes' },
  accessToken: async () => tokenAtual(),
  global: { fetch: fetchComRenovacao },
});

export const BUCKET = 'artes';

export async function enviarArquivo(caminho: string, blob: Blob): Promise<string> {
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, blob, {
    upsert: true,
    contentType: blob.type || 'image/png',
    cacheControl: '31536000',
  });
  if (error) throw new Error('Falha ao enviar arquivo: ' + error.message);
  return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
}

export function novoId() {
  return crypto.randomUUID();
}
