import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase.ts';

export default function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEntrando(true);
    setErro('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
    if (error) setErro('E-mail ou senha inválidos.');
    setEntrando(false);
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={entrar} className="w-full max-w-sm space-y-3 rounded-lg bg-white p-6 shadow">
        <h1 className="text-lg font-semibold">Criador de Artes</h1>
        <p className="text-sm text-slate-500">Entre com o mesmo e-mail e senha do Hub.</p>
        <input type="email" required placeholder="E-mail" className="w-full rounded border px-3 py-2" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input type="password" required placeholder="Senha" className="w-full rounded border px-3 py-2" value={senha} onChange={(e) => setSenha(e.target.value)} />
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <button disabled={entrando} className="flex w-full items-center justify-center gap-2 rounded bg-slate-900 py-2 font-semibold text-white">
          {entrando && <Loader2 size={16} className="animate-spin" />} Entrar
        </button>
      </form>
    </div>
  );
}
