import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { definirToken } from '../lib/hub.ts';
import { SUPABASE_CHAVE, SUPABASE_URL } from '../lib/supabase.ts';

/** Só em prévia/dev (VITE_LOGIN_TESTE=true), fora do Hub. Sessão só em memória. */
const clienteTeste = createClient(SUPABASE_URL ?? 'http://localhost', SUPABASE_CHAVE ?? 'sem-chave', {
  auth: { persistSession: false, autoRefreshToken: true, storageKey: 'criador-teste' },
});
clienteTeste.auth.onAuthStateChange((_e, s) => definirToken(s?.access_token ?? null));

export default function LoginTeste({ aoEntrar }: { aoEntrar: () => void }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEntrando(true);
    setErro('');
    const { data, error } = await clienteTeste.auth.signInWithPassword({ email: email.trim(), password: senha });
    setEntrando(false);
    if (error || !data.session) return setErro('E-mail ou senha inválidos.');
    definirToken(data.session.access_token);
    aoEntrar();
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={entrar} className="cartao w-full max-w-sm space-y-3 p-6">
        <h1 className="text-xl font-semibold">Criador de Artes — prévia</h1>
        <p className="text-sm text-texto-suave">Fora do Hub só na prévia. Entre com o mesmo e-mail e senha do Hub.</p>
        <input type="email" required placeholder="E-mail" className="campo" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" required placeholder="Senha" className="campo" value={senha} onChange={(e) => setSenha(e.target.value)} />
        {erro && <p className="text-sm text-chip-critico-texto">{erro}</p>}
        <button disabled={entrando} className="btn btn-primario w-full">
          {entrando && <Loader2 size={16} className="animate-spin" />} Entrar
        </button>
      </form>
    </div>
  );
}
