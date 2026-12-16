/** Reduz a imagem para no máximo "max" px no maior lado (evita mandar foto gigante para a IA). */
export async function reduzir(blob: Blob, max = 1024, tipo = 'image/png', qualidade = 0.92): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Falha ao converter imagem'))), tipo, qualidade));
}

/** Corta as bordas transparentes (ou brancas) para a foto ocupar bem o espaço na arte. */
export async function aparar(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const vazio = data[i + 3] < 12 || (data[i] > 246 && data[i + 1] > 246 && data[i + 2] > 246);
      if (!vazio) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  if (x1 < 0) return blob;
  const m = 4;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m);
  x1 = Math.min(width - 1, x1 + m); y1 = Math.min(height - 1, y1 + m);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('Falha ao aparar'))), 'image/png'));
}

/** Remove o fundo no próprio navegador (gratuito). O modelo (~40 MB) é baixado uma vez e fica em cache. */
export async function removerFundo(blob: Blob): Promise<Blob> {
  const { removeBackground } = await import('@imgly/background-removal');
  const entrada = await reduzir(blob, 1024);
  const sem = await removeBackground(entrada, { model: 'isnet_quint8', output: { format: 'image/png' } });
  return aparar(sem);
}

export function canvasParaBlob(c: HTMLCanvasElement, tipo = 'image/png', q = 0.95): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Falha ao gerar PNG'))), tipo, q));
}
