import { pedirTokenNovo, tokenAtual } from './hub.ts';
import { reduzir } from './imagem.ts';

async function chamar(rota: string, foto: Blob, max: number): Promise<Record<string, string>> {
  const pequena = await reduzir(foto, max, 'image/jpeg', 0.88);
  const enviar = async (token: string | null) => {
    if (!token) throw new Error('Sessão expirada. Recarregue o Hub.');
    const form = new FormData();
    form.append('imagem', pequena, 'produto.jpg');
    return fetch(rota, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  };
  let resp = await enviar(tokenAtual());
  if (resp.status === 401) resp = await enviar(await pedirTokenNovo());
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(json.erro || `Erro ${resp.status}`);
  return json;
}

/** Foto tratada pela IA (fundo branco). */
export async function melhorarComIA(foto: Blob): Promise<Blob> {
  const json = await chamar('/api/melhorar-foto', foto, 1024);
  const bin = Uint8Array.from(atob(json.imagem), (c) => c.charCodeAt(0));
  return new Blob([bin], { type: 'image/png' });
}

/** Lê a embalagem e sugere nome e descrição. */
export async function identificarProduto(foto: Blob): Promise<{ nome: string; descricao: string }> {
  const json = await chamar('/api/identificar-produto', foto, 768);
  return { nome: json.nome ?? '', descricao: json.descricao ?? '' };
}
