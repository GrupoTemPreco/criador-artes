/**
 * Ponte com o Hub (postMessage). Contrato do hub-temprego (hooks/usePonteFerramenta.ts):
 *  ferramenta -> hub: { tipo: 'criador-pronto' }
 *  hub -> ferramenta: { tipo: 'hub-sessao', access_token: string | null, tema?: 'escuro' | 'claro' }
 *  hub -> ferramenta: { tipo: 'hub-tema', tema: 'escuro' | 'claro' }
 * O token fica só em memória (nunca em localStorage). Quem renova é o Hub.
 */

export type Tema = 'escuro' | 'claro';
export type EstadoHub = 'fora-do-hub' | 'aguardando' | 'conectado' | 'sem-sessao' | 'sem-resposta';

export const dentroDoHub = typeof window !== 'undefined' && window.self !== window.top;

const ORIGENS_DO_HUB = [
  'https://hub-tempreco.vercel.app',
  'http://localhost:3000',
  ...String(import.meta.env.VITE_HUB_ORIGENS ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
];

let token: string | null = null;
let estado: EstadoHub = dentroDoHub ? 'aguardando' : 'fora-do-hub';
const ouvintesEstado = new Set<(e: EstadoHub) => void>();
const esperandoToken = new Set<(t: string | null) => void>();

export function tokenAtual() {
  return token;
}

/** Usado pelo login de teste (só em prévia/dev, fora do Hub). */
export function definirToken(t: string | null) {
  token = t;
  for (const r of esperandoToken) r(t);
  esperandoToken.clear();
}

function mudarEstado(e: EstadoHub) {
  estado = e;
  for (const f of ouvintesEstado) f(e);
}

export function ouvirEstado(f: (e: EstadoHub) => void) {
  ouvintesEstado.add(f);
  f(estado);
  return () => {
    ouvintesEstado.delete(f);
  };
}

export function aplicarTema(tema: Tema) {
  document.documentElement.dataset.tema = tema;
}

function avisarPronto() {
  window.parent.postMessage({ tipo: 'criador-pronto' }, '*'); // não leva dado nenhum
}

/** Pede um token novo ao Hub (ex.: depois de um 401 por token vencido). Espera até 6 s. */
export function pedirTokenNovo(): Promise<string | null> {
  if (!dentroDoHub) return Promise.resolve(token);
  token = null;
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      esperandoToken.delete(resolve);
      resolve(null);
    }, 6000);
    esperandoToken.add((novo) => {
      clearTimeout(t);
      resolve(novo);
    });
    avisarPronto();
  });
}

let iniciada = false;
export function iniciarPonte() {
  if (iniciada || !dentroDoHub) return;
  iniciada = true;
  window.addEventListener('message', (event: MessageEvent) => {
    if (!ORIGENS_DO_HUB.includes(event.origin) || event.source !== window.parent) return;
    const msg = event.data as { tipo?: string; access_token?: string | null; tema?: Tema };
    if (msg?.tipo === 'hub-sessao') {
      if (msg.tema) aplicarTema(msg.tema);
      definirToken(msg.access_token ?? null);
      mudarEstado(msg.access_token ? 'conectado' : 'sem-sessao');
    } else if (msg?.tipo === 'hub-tema' && msg.tema) {
      aplicarTema(msg.tema);
    }
  });
  avisarPronto();
  setTimeout(() => {
    if (estado === 'aguardando') mudarEstado('sem-resposta');
  }, 10000);
}
