/**
 * POST /api/melhorar-foto  (multipart: imagem)
 * Header Authorization: Bearer <token do Supabase vindo do Hub>. Só quem tem acesso ao criador de artes usa.
 * Chama a OpenAI (edição de imagem) e devolve { imagem: base64 PNG }.
 */

const PROMPT = [
  'Clean product photo for a pharmacy retail ad.',
  'Keep the exact same product: identical packaging, shape, proportions, colors, logos and every printed word.',
  'Do not redraw, translate, add or remove any text on the package.',
  'Only: replace the background with pure solid white (#FFFFFF); straighten and center the product in a front view;',
  'fix lighting, white balance, glare and sharpness; remove hands, fingers, price stickers and clutter.',
  'No shadows, no props, no extra text, no border.',
].join(' ');

const CUSTO_ESTIMADO_USD = Number(process.env.CUSTO_FOTO_IA_USD ?? '0.09');

function json(status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
}

async function usuarioComAcesso(token: string) {
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error('Supabase não configurado no servidor');
  const headers = { apikey: anon, Authorization: `Bearer ${token}` };
  const r = await fetch(`${url}/rest/v1/rpc/tem_acesso`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json', 'Content-Profile': 'artes' },
    body: '{}',
  });
  if (r.status === 401) return 'expirado' as const;
  if (!r.ok || (await r.json()) !== true) return null;
  return { url, headers };
}

export async function POST(request: Request): Promise<Response> {
  try {
    const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json(401, { erro: 'Não autenticado' });
    const acesso = await usuarioComAcesso(token);
    if (acesso === 'expirado') return json(401, { erro: 'Sessão expirada' });
    if (!acesso) return json(403, { erro: 'Sem acesso ao criador de artes' });

    const chave = process.env.OPENAI_API_KEY;
    if (!chave) return json(503, { erro: 'IA ainda não ligada (falta a chave da OpenAI na Vercel)' });

    const form = await request.formData();
    const imagem = form.get('imagem');
    if (!(imagem instanceof Blob)) return json(400, { erro: 'Envie a imagem' });
    if (imagem.size > 4 * 1024 * 1024) return json(413, { erro: 'Imagem muito grande' });

    const modelo = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2';
    const corpo = new FormData();
    corpo.append('model', modelo);
    corpo.append('image', imagem, 'produto.jpg');
    corpo.append('prompt', PROMPT);
    corpo.append('quality', process.env.OPENAI_IMAGE_QUALITY || 'medium');
    corpo.append('size', '1024x1024');
    corpo.append('output_format', 'png');
    corpo.append('n', '1');

    const resp = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}` },
      body: corpo,
    });
    const dados = (await resp.json().catch(() => ({}))) as {
      data?: { b64_json?: string }[];
      error?: { message?: string };
    };
    if (!resp.ok || !dados.data?.[0]?.b64_json) {
      const msg = dados.error?.message ?? `OpenAI respondeu ${resp.status}`;
      return json(502, { erro: 'A IA não conseguiu tratar a foto: ' + msg });
    }

    // registro de uso (para acompanhar o gasto); falha aqui não atrapalha
    await fetch(`${acesso.url}/rest/v1/uso_ia`, {
      method: 'POST',
      headers: { ...acesso.headers, 'content-type': 'application/json', 'Content-Profile': 'artes', Prefer: 'return=minimal' },
      body: JSON.stringify({ tipo: 'melhorar_foto', modelo, custo_estimado_usd: CUSTO_ESTIMADO_USD }),
    }).catch(() => undefined);

    return json(200, { imagem: dados.data[0].b64_json });
  } catch (e) {
    return json(500, { erro: e instanceof Error ? e.message : 'Erro inesperado' });
  }
}
