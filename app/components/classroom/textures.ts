import * as THREE from 'three';

/** Создает CanvasTexture и функцию перерисовки (тексты на доске, таблички, плакаты) */
export function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): { texture: THREE.CanvasTexture; redraw: (next?: typeof draw) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let current = draw;
  const redraw = (next?: typeof draw) => {
    if (next) current = next;
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    current(ctx, width, height);
    texture.needsUpdate = true;
  };
  redraw();

  return { texture, redraw };
}

/** Подбирает размер шрифта, чтобы строка влезла по ширине */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  weight = '700',
  family = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif'
): number {
  let size = startSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > 10 && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

/** Процедурная текстура деревянного пола (доски) */
export function createPlankTexture(): THREE.CanvasTexture {
  const { texture } = createCanvasTexture(1024, 1024, (ctx, w, h) => {
    const rows = 8;
    const rowH = h / rows;
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let r = 0; r < rows; r += 1) {
      let x = -rand() * 300;
      while (x < w) {
        const len = 260 + rand() * 260;
        const tone = 58 + rand() * 26;
        ctx.fillStyle = `hsl(25, 38%, ${tone * 0.42}%)`;
        ctx.fillRect(x, r * rowH, len, rowH);
        // Волокна древесины
        ctx.globalAlpha = 0.12;
        for (let g = 0; g < 7; g += 1) {
          ctx.strokeStyle = rand() > 0.5 ? '#2a170c' : '#7a5236';
          ctx.lineWidth = 1 + rand() * 2;
          const y = r * rowH + rand() * rowH;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.bezierCurveTo(x + len * 0.3, y + rand() * 8 - 4, x + len * 0.6, y + rand() * 8 - 4, x + len, y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // Стыки досок
        ctx.fillStyle = 'rgba(15,8,4,0.85)';
        ctx.fillRect(x, r * rowH, 3, rowH);
        x += len;
      }
      ctx.fillStyle = 'rgba(15,8,4,0.9)';
      ctx.fillRect(0, r * rowH, w, 3);
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  return texture;
}

/** Процедурная текстура каменной стены */
export function createStoneTexture(): THREE.CanvasTexture {
  const { texture } = createCanvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1b1714';
    ctx.fillRect(0, 0, w, h);
    let seed = 11;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const rowH = 64;
    for (let y = 0; y < h; y += rowH) {
      let x = -rand() * 80;
      while (x < w) {
        const sw = 90 + rand() * 110;
        const l = 14 + rand() * 12;
        ctx.fillStyle = `hsl(28, ${8 + rand() * 8}%, ${l}%)`;
        const r = 10;
        const x0 = x + 4;
        const y0 = y + 4;
        const ww = sw - 8;
        const hh = rowH - 8;
        ctx.beginPath();
        ctx.moveTo(x0 + r, y0);
        ctx.arcTo(x0 + ww, y0, x0 + ww, y0 + hh, r);
        ctx.arcTo(x0 + ww, y0 + hh, x0, y0 + hh, r);
        ctx.arcTo(x0, y0 + hh, x0, y0, r);
        ctx.arcTo(x0, y0, x0 + ww, y0, r);
        ctx.fill();
        x += sw;
      }
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
