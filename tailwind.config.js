/** @type {import('tailwindcss').Config} */
const v = (n) => `var(--${n})`;
const chip = (c) => ({ [`chip-${c}-fundo`]: v(`chip-${c}-fundo`), [`chip-${c}-texto`]: v(`chip-${c}-texto`), [`chip-${c}-borda`]: v(`chip-${c}-borda`) });
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Arial', 'Helvetica', 'sans-serif'] },
      colors: {
        fundo: v('fundo'),
        superficie: v('superficie'),
        'superficie-hover': v('superficie-hover'),
        'superficie-forte': v('superficie-forte'),
        texto: v('texto'),
        'texto-suave': v('texto-suave'),
        'texto-fraco': v('texto-fraco'),
        borda: v('borda'),
        'input-bg': v('input-bg'),
        'input-fg': v('input-fg'),
        'input-placeholder': v('input-placeholder'),
        ...chip('info'), ...chip('sucesso'), ...chip('atencao'), ...chip('critico'), ...chip('roxo'),
      },
    },
  },
  plugins: [],
};
