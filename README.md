# Criador de Artes

Artes de oferta das bandeiras Tempreço e Ultra Popular. As artes semanais são montadas só por código (fundo do layout + foto + nome + preço); a IA (OpenAI) entra apenas no botão "Melhorar com IA" da foto do produto.

- Front: React + Vite + TS + Tailwind. Desenho da arte em `src/lib/render.ts` (canvas).
- Banco: Supabase "Bd central", schema `artes` (migrations em `supabase/migrations`). Acesso: admin do Hub ou permissão `marketing/artes` em `shell.permissoes`.
- Função: `api/melhorar-foto.ts` (Vercel) chama a OpenAI com `OPENAI_API_KEY`.
- Remoção de fundo gratuita no navegador (`@imgly/background-removal`).
- Teste visual sem banco: `npm run dev` e abrir `/?teste` (fotos de exemplo em `public/teste`, fora do git).

Variáveis: ver `.env.example`.
