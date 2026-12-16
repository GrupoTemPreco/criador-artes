import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configurado = Boolean(url && chave);

/** Cliente já apontando para o schema "artes". */
export const supabase = createClient(url ?? 'http://localhost', chave ?? 'sem-chave', {
  db: { schema: 'artes' },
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
