import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { configurado, supabase } from './lib/supabase.ts';
import { aplicarTema, dentroDoHub, iniciarPonte, ouvirEstado, type EstadoHub } from './lib/hub.ts';
import { useCatalogo } from './lib/dados.ts';
import LoginTeste from './pages/LoginTeste.tsx';
import CriarArtes, { type Duplicacao } from './pages/CriarArtes.tsx';
import Galeria from './pages/Galeria.tsx';
import Produtos from './pages/Produtos.tsx';
import Layouts from './pages/Layouts.tsx';
import Logos from './pages/Logos.tsx';

const TesteRender = lazy(() => import('./pages/TesteRender.tsx'));

const LOGIN_TESTE = import.meta.env.DEV || import.meta.env.VITE_LOGIN_TESTE === 'true';
const URL_HUB = 'https://hub-tempreco.vercel.app';

const ABAS = [
  ['criar', 'Criar artes', 'Monte a leva da semana: escolha o layout, cole as fotos e coloque os preços.'],
  ['galeria', 'Galeria', 'Artes salvas, organizadas em pastas. Edite direto ou duplique para criar outra a partir dela.'],
  ['produtos', 'Produtos', 'Fotos e nomes guardados para reaproveitar.'],
  ['layouts', 'Layouts', 'Fundos das campanhas e onde entram produtos e validade.'],
  ['logos', 'Logos', 'Versões das logos de cada bandeira.'],
] as const;
type Aba = (typeof ABAS)[number][0];

function Sistema() {
  const catalogo = useCatalogo();
  const [aba, setAba] = useState<Aba>('criar');
  const [duplicacao, setDuplicacao] = useState<Duplicacao | null>(null);
  const [pastaAberta, setPastaAberta] = useState<string | null>(null);
  const usarDuplicacao = useCallback(() => setDuplicacao(null), []);
  const [tema, setTema] = useState(document.documentElement.dataset.tema ?? 'escuro');
  const info = ABAS.find((a) => a[0] === aba)!;

  return (
    <main className="min-w-0 flex-1 p-4 text-texto md:p-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Criador de Artes</h1>
          <p className="mt-1 text-sm text-texto-suave">{info[2]}</p>
        </div>
        <div className="flex items-center gap-2">
          <nav className="flex rounded-lg border border-borda bg-superficie p-1">
            {ABAS.map(([id, rotulo]) => (
              <button key={id} onClick={() => setAba(id)}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${aba === id ? 'bg-blue-600 text-white' : 'text-texto-suave hover:bg-superficie-hover hover:text-texto'}`}>
                {rotulo}
              </button>
            ))}
          </nav>
          {!dentroDoHub && (
            <button title="Trocar tema" className="btn btn-secundario p-2"
              onClick={() => { const t = tema === 'escuro' ? 'claro' : 'escuro'; aplicarTema(t); setTema(t); }}>
              {tema === 'escuro' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          )}
        </div>
      </header>
      {catalogo.erro && (
        <p className="mb-4 rounded-md border border-chip-critico-borda bg-chip-critico-fundo p-3 text-sm text-chip-critico-texto">
          Erro ao ler o banco: {catalogo.erro}
        </p>
      )}
      {catalogo.carregando && !catalogo.layouts.length ? (
        <p className="text-sm text-texto-suave">Carregando...</p>
      ) : (
        <>
          {/* a tela de criar fica montada para não perder o trabalho ao trocar de aba */}
          <div hidden={aba !== 'criar'}>
            <CriarArtes catalogo={catalogo} duplicacao={duplicacao} aoUsarDuplicacao={usarDuplicacao} ativo={aba === 'criar'} />
          </div>
          {aba === 'galeria' && <Galeria catalogo={catalogo} pastaAberta={pastaAberta} aoAbrirPasta={setPastaAberta} aoDuplicar={(r) => { setDuplicacao(r); setAba('criar'); }} />}
          {aba === 'produtos' && <Produtos />}
          {aba === 'layouts' && <Layouts catalogo={catalogo} />}
          {aba === 'logos' && <Logos catalogo={catalogo} />}
        </>
      )}
    </main>
  );
}

function Aviso({ titulo, texto, link }: { titulo: string; texto: string; link?: boolean }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="cartao max-w-md p-6 text-center">
        <h1 className="text-lg font-semibold">{titulo}</h1>
        <p className="mt-2 text-sm text-texto-suave">{texto}</p>
        {link && <a href={URL_HUB} className="btn btn-primario mt-4">Abrir o Hub</a>}
      </div>
    </div>
  );
}

export default function App() {
  const [estado, setEstado] = useState<EstadoHub>(dentroDoHub ? 'aguardando' : 'fora-do-hub');
  const [logadoTeste, setLogadoTeste] = useState(false);
  const [acesso, setAcesso] = useState<'verificando' | 'sim' | 'nao'>('verificando');

  useEffect(() => {
    iniciarPonte();
    return ouvirEstado(setEstado);
  }, []);

  const conectado = estado === 'conectado' || logadoTeste;

  useEffect(() => {
    if (!conectado) return;
    setAcesso('verificando');
    supabase.rpc('tem_acesso').then(({ data }) => setAcesso(data === true ? 'sim' : 'nao'));
  }, [conectado]);

  if (import.meta.env.DEV && new URLSearchParams(location.search).has('teste'))
    return <Suspense fallback={null}><TesteRender /></Suspense>;
  if (!configurado) return <Aviso titulo="Configuração incompleta" texto="Faltam as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY." />;

  if (estado === 'fora-do-hub' && !logadoTeste) {
    if (LOGIN_TESTE) return <LoginTeste aoEntrar={() => setLogadoTeste(true)} />;
    return <Aviso titulo="Abra pelo Hub" texto="O Criador de Artes funciona dentro do Hub, em Marketing." link />;
  }
  if (estado === 'aguardando') return <Aviso titulo="Aguardando o Hub…" texto="Conectando com a sua sessão." />;
  if (estado === 'sem-resposta') return <Aviso titulo="A sessão do Hub não chegou" texto="Recarregue a página do Hub e abra o Criador de novo." />;
  if (estado === 'sem-sessao') return <Aviso titulo="Sessão encerrada" texto="Entre de novo no Hub para continuar." />;
  if (acesso === 'verificando') return <Aviso titulo="Carregando..." texto="Conferindo seu acesso." />;
  if (acesso === 'nao')
    return <Aviso titulo="Sem permissão para acessar" texto="Peça a um admin do Hub para ligar Marketing > Criador de Artes no seu usuário." />;
  return <Sistema />;
}
