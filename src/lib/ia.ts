import { supabase } from './supabase.ts';
import { reduzir } from './imagem.ts';

/** Manda a foto para a função /api/melhorar-foto (OpenAI). Devolve a foto tratada em fundo branco. */
export async function melhorarComIA(foto: Blob): Promise<Blob> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sessão expirada. Entre de novo.');
  const pequena = await reduzir(foto, 1024, 'image/jpeg', 0.9);
  const form = new FormData();
  form.append('imagem', pequena, 'produto.jpg');
  const resp = await fetch('/api/melhorar-foto', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(json.erro || `Erro ${resp.status} ao melhorar a foto`);
  const bin = Uint8Array.from(atob(json.imagem), (c) => c.charCodeAt(0));
  return new Blob([bin], { type: 'image/png' });
}
