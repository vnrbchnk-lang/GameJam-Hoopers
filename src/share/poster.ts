/**
 * Газета как картинка. Рисуем Canvas 2D вручную: без html2canvas и без
 * сторонних библиотек. Тот же бумажный язык, что на экране итогов.
 */

export interface PosterData {
  headline: string;
  sub: string;
  kicker: string;
  date: string;
  stars: number;
  score: number;
  weather: string;
  stats: { label: string; value: string }[];
  people: { name: string; story: string }[];
  decisions: string[];
  routeLine: string;
  stops?: { name: string; time: string }[];
}

const W = 1080;
const H = 1350;
const INK = '#14181c';
const PAPER = '#f6efdf';
const RED = '#b84634';
const YELLOW = '#d99a2b';
const MUTED = 'rgba(20,24,28,0.58)';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !current) {
      current = next;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function lines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  max = 4,
): number {
  const rows = wrap(ctx, text, maxWidth).slice(0, max);
  rows.forEach((row, index) => {
    ctx.fillText(row, x, y + index * lineHeight);
  });
  return y + Math.max(1, rows.length) * lineHeight;
}

export function drawPoster(data: PosterData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Бумажное зерно.
  ctx.save();
  ctx.globalAlpha = 0.04;
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 97.13) % W;
    const y = (i * 53.71) % H;
    ctx.fillStyle = i % 3 === 0 ? '#000' : '#8a6a3a';
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.restore();

  const left = 72;
  const right = W - 72;
  const contentW = right - left;

  // Шапка.
  ctx.fillStyle = INK;
  ctx.font = '800 18px Unbounded, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ОМСК · ВЕЧЕРНИЙ РЕЙС', left, 84);
  ctx.font = '600 15px Onest, sans-serif';
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'right';
  ctx.fillText(data.date, right, 82);
  ctx.fillText(data.weather, right, 104);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(left, 124);
  ctx.lineTo(right, 124);
  ctx.stroke();

  // Рубрика.
  ctx.textAlign = 'left';
  ctx.fillStyle = RED;
  ctx.font = '800 16px Unbounded, sans-serif';
  ctx.fillText(data.kicker.toUpperCase(), left, 170);

  // Заголовок: подбираем кегль под длину.
  let size = 64;
  ctx.fillStyle = INK;
  do {
    ctx.font = `900 ${size}px Unbounded, sans-serif`;
    if (wrap(ctx, data.headline, contentW).length <= 3) break;
    size -= 4;
  } while (size > 40);
  let y = lines(ctx, data.headline, left, 246, contentW, size * 1.06, 3);

  // Подзаголовок.
  ctx.fillStyle = MUTED;
  ctx.font = '600 21px Onest, sans-serif';
  y = lines(ctx, data.sub, left, y + 18, contentW * 0.92, 29, 3);

  // Линейка.
  ctx.strokeStyle = 'rgba(20,24,28,0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(left, y + 18);
  ctx.lineTo(right, y + 18);
  ctx.stroke();
  y += 56;

  // Статистика.
  const colW = contentW / Math.max(1, data.stats.length);
  data.stats.slice(0, 6).forEach((stat, index) => {
    const x = left + index * colW;
    ctx.fillStyle = MUTED;
    ctx.font = '700 12px Onest, sans-serif';
    ctx.fillText(stat.label.toUpperCase(), x, y);
    ctx.fillStyle = INK;
    ctx.font = '900 31px Unbounded, sans-serif';
    ctx.fillText(stat.value, x, y + 38);
  });
  y += 72;

  // Звёзды.
  ctx.fillStyle = YELLOW;
  ctx.font = '900 42px Unbounded, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('★'.repeat(data.stars) + '☆'.repeat(Math.max(0, 3 - data.stars)), left, y + 24);
  if (data.score > 0) {
    ctx.fillStyle = INK;
    ctx.font = '900 22px Unbounded, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${data.score.toLocaleString('ru-RU')} очков`, right, y + 20);
  }
  y += 64;

  // Истории.
  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(20,24,28,0.22)';
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(right, y);
  ctx.stroke();
  y += 34;
  const people = data.people.length > 0 ? data.people.slice(0, 3) : [];
  if (people.length === 0) {
    ctx.fillStyle = MUTED;
    ctx.font = '500 18px Onest, sans-serif';
    ctx.fillText('В этот раз никто не доехал до своей остановки.', left, y);
    y += 42;
  }
  for (const person of people) {
    ctx.fillStyle = INK;
    ctx.font = '800 19px Unbounded, sans-serif';
    ctx.fillText(person.name, left, y);
    ctx.fillStyle = MUTED;
    ctx.font = '500 17px Onest, sans-serif';
    y = lines(ctx, person.story, left, y + 24, contentW * 0.94, 23, 2) + 16;
  }

  // Решения.
  if (data.decisions.length > 0) {
    ctx.fillStyle = MUTED;
    ctx.font = '600 15px Onest, sans-serif';
    ctx.fillText(`В пути: ${data.decisions.slice(0, 3).join(' · ')}`, left, y + 8);
    y += 38;
  }

  // Схема маршрута: заполняет нижнюю часть листа и напоминает, где шёл рейс.
  if (data.stops && data.stops.length > 0) {
    const diagramY = Math.min(Math.max(y + 74, 900), H - 220);
    const usable = contentW - 40;
    const step = usable / Math.max(1, data.stops.length - 1);
    ctx.strokeStyle = 'rgba(20,24,28,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, diagramY);
    ctx.lineTo(left + usable, diagramY);
    ctx.stroke();
    data.stops.forEach((stop, index) => {
      const x = left + index * step;
      ctx.fillStyle = index === 0 || index === data.stops!.length - 1 ? RED : INK;
      ctx.beginPath();
      ctx.arc(x, diagramY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = '800 11px Unbounded, sans-serif';
      ctx.textAlign = index === 0 ? 'left' : index === data.stops!.length - 1 ? 'right' : 'center';
      ctx.fillText(stop.name, x, diagramY - 14);
      ctx.fillStyle = MUTED;
      ctx.font = '600 10px Onest, sans-serif';
      ctx.fillText(stop.time, x, diagramY + 24);
    });
    ctx.textAlign = 'left';
  }

  // Подвал.
  const footY = H - 92;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, footY - 24);
  ctx.lineTo(right, footY - 24);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '800 14px Unbounded, sans-serif';
  ctx.fillText(data.routeLine, left, footY);
  ctx.fillStyle = MUTED;
  ctx.font = '600 13px Onest, sans-serif';
  ctx.fillText('ОМСК 347 · вечерний рейс · GitHub Pages', left, footY + 22);

  // Штамп.
  ctx.save();
  ctx.translate(right - 120, footY - 4);
  ctx.rotate(-0.06);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 3;
  ctx.strokeRect(-104, -34, 208, 54);
  ctx.fillStyle = RED;
  ctx.font = '900 16px Unbounded, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(data.stars === 3 ? 'ЛУЧШИЙ РЕЙС' : 'ВЕЧЕРНИЙ ВЫПУСК', 0, 4);
  ctx.restore();

  return canvas;
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function sharePoster(data: PosterData): Promise<'shared' | 'downloaded' | 'failed'> {
  try {
    await document.fonts.ready;
    const canvas = drawPoster(data);
    const blob = await canvasBlob(canvas);
    if (!blob) return 'failed';
    const file = new File([blob], 'omsk-347-vecherniy-reys.png', { type: 'image/png' });
    const nav = navigator as Navigator & {
      canShare?: (data: { files?: File[] }) => boolean;
      share?: (data: { files?: File[]; text?: string; title?: string }) => Promise<void>;
    };
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      try {
        await nav.share({ files: [file], title: 'ОМСК 347 — вечерний рейс' });
        return 'shared';
      } catch {
        /* пользователь отменил или браузер не дал — скачаем */
      }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'omsk-347-vecherniy-reys.png';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
