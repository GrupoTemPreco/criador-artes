import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LogOut } from 'lucide-react';
import { configurado, supabase } from './lib/supabase.ts';
import { useCatalogo } from './lib/dados.ts';
import Login from './pages/Login.tsx';
import CriarArtes, { type Rascunho } from './pages/CriarArtes.tsx';
import Galeria from './pages/Galeria.tsx';
import Produtos from './pages/Produtos.tsx';
import Layouts from './pages/Layouts.tsx';
import Logos from './pages/Logos.tsx';

const TesteRender = lazy(() => import('./pages/TesteRender.tsx'));

const ABAS = [
  ['criar', 'Criar artes'],
  ['galeria', 'Galeria'],
  ['produtos', 'Produtos'],
  ['layouts', 'Layouts'],
  ['logos', 'Logos'],
] as const;
type Aba = (typeof ABAS)[number][0];

function Sistema({ aoSair }: { aoSair: () => void }) {
  const catalogo = useCatalogo();
  const [aba, setAba] = useState<Aba>('criar');
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const usarRascunho = useCallback(() => setRascunho(null), []);

  return (
    <div className="mx-auto max-w-6xl p-3 sm:p-6">
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-4 text-lg font-bold">Criador de Artes</h1>
        <nav className="flex flex-wrap gap-1">
          {ABAS.map(([id, rotulo]) => (
            <button key={id} onClick={() => setAba(id)}
              className={`rounded px-3 py-1.5 text-sm ${aba === id ? 'bg-slate-900 text-white' : 'bg-white'}`}>{rotulo}</button>
          ))}
        </nav>
        <button onClick={aoSair} title="Sair" className="ml-auto rounded p-2 text-slate-500"><LogOut size={18} /></button>
      </header>
      {catalogo.erro && (
        <p className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">
          Erro ao ler o banco: {catalogo.erro}. Se a mensagem fala de schema, o "artes" precisa estar liberado na API do Supabase.
        </p>
      )}
      {/* a tela de criar fica montada para não perder o trabalho ao trocar de aba */}
      <div hidden={aba !== 'criar'}><CriarArtes catalogo={catalogo} rascunho={rascunho} aoUsarRascunho={usarRascunho} /></div>
      {aba === 'galeria' && <Galeria layouts={catalogo.layouts} aoDuplicar={(r) => { setRascunho(r); setAba('criar'); }} />}
      {aba === 'produtos' && <Produtos />}
      {aba === 'layouts' && <Layouts catalogo={catalogo} />}
      {aba === 'logos' && <Logos catalogo={catalogo} />}
    </div>
  );
}

export default function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined);
  const [semAcesso, setSemAcesso] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sessao) return;
    supabase.rpc('tem_acesso').then(({ data }) => setSemAcesso(data !== true));
  }, [sessao]);

  if (import.meta.env.DEV && new URLSearchParams(location.search).has('teste'))
    return <Suspense fallback={null}><TesteRender /></Suspense>;
  if (!configurado) return <p className="p-6">Faltam as variáveis VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.</p>;
  if (sessao === undefined) return null;
  if (!sessao) return <Login />;
  if (semAcesso)
    return (
      <div className="p-6 text-sm">
        Seu usuário não tem acesso ao Criador de Artes (precisa ser admin no Hub ou ter a permissão marketing/artes).{' '}
        <button className="underline" onClick={() => supabase.auth.signOut()}>Sair</button>
      </div>
    );
  return <Sistema aoSair={() => supabase.auth.signOut()} />;
}
