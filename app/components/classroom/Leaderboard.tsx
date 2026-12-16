'use client';

import { useEffect, useMemo } from 'react';
import { createCanvasTexture, fitText } from './textures';
import type { LeaderboardInfo, LeaderboardRow } from './leaderboard';

// ============================================================
// Табло лидеров над доской: электронный экран на стене
// ============================================================

const CANVAS_W = 2560;
const CANVAS_H = 200;

const SANS = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';
const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

const AMBER = '#fbbf24';
const TEXT = '#f4f6fa';
const MUTED = 'rgba(214,224,238,0.55)';

function drawCard(
  ctx: CanvasRenderingContext2D,
  info: LeaderboardInfo,
  row: LeaderboardRow,
  x: number,
  y: number,
  w: number,
  h: number
) {
  // Карточка участника
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  ctx.fillStyle = row.leader ? '#1f2633' : '#171d27';
  ctx.fill();
  if (row.leader) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(251,191,36,0.85)';
    ctx.stroke();
  }
  ctx.clip();
  // Цветная полоса модели слева
  ctx.fillStyle = row.accent;
  ctx.fillRect(x, y, 9, h);
  ctx.restore();

  // Место
  const rankX = x + 50;
  const rankY = y + 44;
  ctx.beginPath();
  ctx.arc(rankX, rankY, 26, 0, Math.PI * 2);
  ctx.fillStyle = row.leader ? AMBER : 'rgba(255,255,255,0.1)';
  ctx.fill();
  ctx.fillStyle = row.leader ? '#111' : TEXT;
  ctx.font = `800 32px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(row.rank), rankX, rankY + 1);

  // Итог справа
  ctx.textAlign = 'right';
  ctx.fillStyle = row.leader ? AMBER : TEXT;
  ctx.font = `700 54px ${MONO}`;
  const totalText = String(row.total);
  ctx.fillText(totalText, x + w - 22, y + 38);
  const totalWidth = ctx.measureText(totalText).width;
  ctx.fillStyle = MUTED;
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText(info.possible > 0 ? `/ ${info.possible}` : 'балл', x + w - 26 - totalWidth, y + 46);
  const suffixWidth = ctx.measureText(info.possible > 0 ? `/ ${info.possible}` : 'балл').width;

  // Имя модели
  ctx.textAlign = 'left';
  ctx.fillStyle = TEXT;
  const nameMax = w - 96 - 40 - totalWidth - suffixWidth;
  fitText(ctx, row.name, Math.max(80, nameMax), 34, '700', SANS);
  ctx.fillText(row.name, x + 88, y + 36);
  ctx.fillStyle = MUTED;
  ctx.font = `500 21px ${SANS}`;
  ctx.fillText(`${row.correct} туура жооп`, x + 88, y + 66);

  // Болжолдуу ЖРТ баллы (официальной формулы нет, поэтому «болжол»)
  if (row.zhrt !== null) {
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED;
    ctx.font = `500 18px ${SANS}`;
    ctx.fillText('болжол', x + w - 22, y + 75);
    const noteWidth = ctx.measureText('болжол').width;
    ctx.fillStyle = 'rgba(253,230,138,0.95)';
    ctx.font = `700 24px ${SANS}`;
    ctx.fillText(`≈ ЖРТ ${row.zhrt}`, x + w - 30 - noteWidth, y + 74);
  }

  // Пять предметов: ячейки, лучший по предмету подсвечен
  const pad = 16;
  const gap = 8;
  const cellY = y + 92;
  const cellH = h - 92 - 12;
  const cellW = (w - pad * 2 - gap * (info.sections.length - 1)) / info.sections.length;
  info.sections.forEach((section, i) => {
    const cx = x + pad + i * (cellW + gap);
    const score = row.sections[i];
    const lead = row.leads[i];
    ctx.beginPath();
    ctx.roundRect(cx, cellY, cellW, cellH, 10);
    ctx.fillStyle = lead ? 'rgba(251,191,36,0.2)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    if (section.state === 'live') {
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(56,189,248,0.85)';
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = lead ? AMBER : MUTED;
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText(section.short.toUpperCase(), cx + cellW / 2, cellY + 20);
    ctx.fillStyle = score === null ? 'rgba(214,224,238,0.3)' : lead ? AMBER : TEXT;
    ctx.font = `700 30px ${MONO}`;
    ctx.fillText(score === null ? '—' : String(score), cx + cellW / 2, cellY + cellH - 22);
  });
}

function drawLeaderboard(ctx: CanvasRenderingContext2D, w: number, h: number, info: LeaderboardInfo) {
  // Экран
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#111722');
  bg.addColorStop(1, '#0a0e15');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Заголовок слева
  const titleW = 330;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = `800 46px ${SANS}`;
  ctx.fillText('ЛИДЕРЛЕР', 34, h * 0.25);
  ctx.fillStyle = MUTED;
  ctx.font = `500 23px ${SANS}`;
  ctx.fillText('Жалпы жана бөлүмдөр', 36, h * 0.47);
  ctx.font = `500 19px ${SANS}`;
  ctx.fillText('≈ ЖРТ: болжол, 245тен', 36, h * 0.88);
  if (info.liveShort) {
    ctx.beginPath();
    ctx.arc(46, h * 0.69, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.fillStyle = TEXT;
    ctx.font = `600 23px ${SANS}`;
    ctx.fillText(`Азыр: ${info.liveShort}`, 66, h * 0.69);
  } else {
    ctx.fillStyle = MUTED;
    ctx.fillText(info.started > 0 ? `${info.started} / ${info.sections.length} бөлүм` : 'Экзамен башталган жок', 36, h * 0.69);
  }

  // Карточки по местам слева направо
  const gap = 20;
  const left = titleW + 10;
  const cardW = (w - left - 20 - gap * (info.rows.length - 1)) / Math.max(1, info.rows.length);
  info.rows.forEach((row, i) => {
    drawCard(ctx, info, row, left + i * (cardW + gap), 12, cardW, h - 24);
  });
}

/** Ширина табло на стене, м */
const WIDTH = 4.2;
const HEIGHT = (WIDTH * CANVAS_H) / CANVAS_W;

export default function Leaderboard({
  info,
  position,
}: {
  info: LeaderboardInfo;
  position: [number, number, number];
}) {
  const canvas = useMemo(
    () => createCanvasTexture(CANVAS_W, CANVAS_H, (ctx, w, h) => drawLeaderboard(ctx, w, h, info)),
    // Текстура создается один раз, дальше только перерисовывается
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    canvas.redraw((ctx, w, h) => drawLeaderboard(ctx, w, h, info));
  }, [info, canvas]);

  useEffect(() => () => canvas.texture.dispose(), [canvas]);

  const bezel = 0.022;
  return (
    <group position={position}>
      {/* Корпус экрана */}
      <mesh position={[0, 0, -0.012]} castShadow>
        <boxGeometry args={[WIDTH + bezel * 2, HEIGHT + bezel * 2, 0.035]} />
        <meshStandardMaterial color="#1c1f24" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* Светящаяся матрица: без освещения, как настоящий экран */}
      <mesh position={[0, 0, 0.007]}>
        <planeGeometry args={[WIDTH, HEIGHT]} />
        <meshBasicMaterial map={canvas.texture} toneMapped={false} color="#e8e8e8" />
      </mesh>
    </group>
  );
}

export const LEADERBOARD_HEIGHT = HEIGHT;
