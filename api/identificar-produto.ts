/**
 * POST /api/identificar-produto  (multipart: imagem)
 * Header Authorization: Bearer <token do Supabase vindo do Hub>.
 * Lê a embalagem com um modelo de texto+visão barato e devolve { nome, descricao }.
 */

const CUSTO_ESTIMADO_USD = Number(process.env.CUSTO_IDENTIFICAR_USD ?? '0.002');

const INSTRUCOES = [
  'Você identifica produtos de farmácia pela foto da embalagem para montar artes de oferta.',
  'Responda em português do Brasil.',
  'nome: marca + produto, como está escrito na embalagem, curto (até 6 palavras), com iniciais maiúsculas. Ex.: "Fralda Plenitud Classic", "Sabonete Granado Bebê", "Repelente Off Family Loção".',
  'descricao: só tamanho, quantidade ou variação visível. Ex.: "90g", "C/16 Unidades", "200ml", "Tamanho G". Vazio se não aparecer.',
  'Não invente: se não der para ler, devolva strings vazias.',
].join(' ');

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
    if (!chave) return json(503, { erro: 'IA ainda não ligada (falta a chave da OpenAI)' });

    const form = await request.formData();
    const imagem = form.get('imagem');
    if (!(imagem instanceof Blob)) return json(400, { erro: 'Envie a imagem' });
    if (imagem.size > 3 * 1024 * 1024) return json(413, { erro: 'Imagem muito grande' });
    const b64 = Buffer.from(await imagem.arrayBuffer()).toString('base64');

    const modelo = process.env.OPENAI_TEXT_MODEL || 'gpt-5-mini';
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: modelo,
        reasoning_effort: 'low',
        messages: [
          { role: 'system', content: INSTRUCOES },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Identifique o produto desta foto.' },
              { type: 'image_url', image_url: { url: `data:${imagem.type || 'image/jpeg'};base64,${b64}` } },
            ],
          },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'produto',
            strict: true,
            schema: {
              type: 'object',
              properties: { nome: { type: 'string' }, descricao: { type: 'string' } },
              required: ['nome', 'descricao'],
              additionalProperties: false,
            },
          },
        },
      }),
    });
    const dados = (await resp.json().catch(() => ({}))) as {
      choices?: { message?: { content?: string } }[];
      error?: { message?: string };
    };
    const texto = dados.choices?.[0]?.message?.content;
    if (!resp.ok || !texto) {
      return json(502, { erro: 'A IA não conseguiu ler a foto: ' + (dados.error?.message ?? `OpenAI respondeu ${resp.status}`) });
    }
    const produto = JSON.parse(texto) as { nome: string; descricao: string };

    await fetch(`${acesso.url}/rest/v1/uso_ia`, {
      method: 'POST',
      headers: { ...acesso.headers, 'content-type': 'application/json', 'Content-Profile': 'artes', Prefer: 'return=minimal' },
      body: JSON.stringify({ tipo: 'identificar_produto', modelo, custo_estimado_usd: CUSTO_ESTIMADO_USD }),
    }).catch(() => undefined);

    return json(200, produto);
  } catch (e) {
    return json(500, { erro: e instanceof Error ? e.message : 'Erro inesperado' });
  }
}
