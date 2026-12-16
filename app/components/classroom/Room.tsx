'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { SUBJECTS } from '@/lib/test-config';
import {
  chalkDust,
  createCanvasTexture,
  createPlankTexture,
  createPlasterTexture,
  fitText,
} from './textures';
import { Bookshelf, CeilingLight, DayWindow, DrawingsGarland, Plant, Rug, WINDOW_SIZE } from './RoomDecor';
import Outdoors from './Outdoors';
import FrontWall, { frontWallObstacles } from './FrontWall';
import { Backpack, Bin, DeskItems, Radiator, SillPlant, SmokeDetector, Socket } from './Details';
import { SEAT_ORDER, brandFor, seatFor } from './brand';
import { SEATING } from './avatarModel';
import type { BoardInfo } from './types';
import Leaderboard from './Leaderboard';
import type { LeaderboardInfo } from './leaderboard';

/** Стол преподавателя: впереди слева, рядом с местом у доски */
const TEACHER_DESK = { x: -2.9, z: 4.7 };

/** Размеры класса (метры) */
export const ROOM = {
  halfWidth: 5.4,
  back: -3.3,
  front: 6.2,
  height: 3.05,
};

/** Мебель, сквозь которую не ходит камера преподавателя (круги на полу) */
export const ROOM_OBSTACLES = [
  { x: TEACHER_DESK.x, z: TEACHER_DESK.z, r: 0.85 },
  { x: -ROOM.halfWidth + 0.3, z: 2.6, r: 0.6 },
  ...frontWallObstacles(ROOM.front),
];

const WOOD = '#8a5a36';
const WOOD_DARK = '#4a2e1b';
const OAK_PANEL = '#b48455';
const ALUMINIUM = '#b8bcc2';

// ============================================================
// Пол, стены, потолок
// ============================================================

function Shell() {
  const floorMap = useMemo(() => createPlankTexture(), []);
  const wallMap = useMemo(() => {
    // Теплый кремовый цвет вместо серого бетона
    const texture = createPlasterTexture('#f2e2c4');
    texture.repeat.set(4, 1.5);
    return texture;
  }, []);

  const depth = ROOM.front - ROOM.back;
  const centerZ = (ROOM.front + ROOM.back) / 2;

  return (
    <group>
      {/* Пол */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, centerZ]} receiveShadow>
        <planeGeometry args={[ROOM.halfWidth * 2, depth]} />
        <meshStandardMaterial map={floorMap} roughness={0.5} metalness={0.04} />
      </mesh>

      {/* Потолок */}
      <mesh rotation-x={Math.PI / 2} position={[0, ROOM.height, centerZ]}>
        <planeGeometry args={[ROOM.halfWidth * 2, depth]} />
        <meshStandardMaterial color="#fbf6ec" roughness={0.95} />
      </mesh>

      {/* Задняя стена (с доской) */}
      <mesh position={[0, ROOM.height / 2, ROOM.back]} receiveShadow>
        <planeGeometry args={[ROOM.halfWidth * 2, ROOM.height]} />
        <meshStandardMaterial map={wallMap} roughness={0.92} />
      </mesh>

      {/* Передняя стена — видна, когда преподаватель оборачивается */}
      <mesh position={[0, ROOM.height / 2, ROOM.front]} rotation-y={Math.PI}>
        <planeGeometry args={[ROOM.halfWidth * 2, ROOM.height]} />
        <meshStandardMaterial map={wallMap} roughness={0.92} />
      </mesh>

      {/* Боковые стены */}
      <mesh position={[-ROOM.halfWidth, ROOM.height / 2, centerZ]} rotation-y={Math.PI / 2} receiveShadow>
        <planeGeometry args={[depth, ROOM.height]} />
        <meshStandardMaterial map={wallMap} roughness={0.92} />
      </mesh>
      <WindowWall wallMap={wallMap} />

      {/* Деревянные панели внизу стен */}
      <Wainscot />

      {/* Карниз под потолком */}
      {[
        { position: [0, ROOM.height - 0.06, ROOM.back + 0.05] as const, size: [ROOM.halfWidth * 2, 0.12, 0.1] as const },
        { position: [-ROOM.halfWidth + 0.05, ROOM.height - 0.06, centerZ] as const, size: [0.1, 0.12, depth] as const },
        { position: [ROOM.halfWidth - 0.05, ROOM.height - 0.06, centerZ] as const, size: [0.1, 0.12, depth] as const },
      ].map((item, i) => (
        <mesh key={i} position={[...item.position]}>
          <boxGeometry args={[...item.size]} />
          <meshStandardMaterial color="#f7f4ee" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/** Рюкзаки учеников: спокойные школьные цвета */
const BACKPACKS = ['#2f5d8a', '#b5543a', '#3f7a5a', '#6b4f8a'];

/** Окна в правой стене: центры по z, высота центра и масштаб */
const WINDOWS = { z: [-1.7, 1.0, 3.7], y: 1.6, scale: 0.72 };
/** Толщина стены в проемах */
const WALL_THICKNESS = 0.3;

/** Правая стена с прямоугольными проемами под окна и откосами */
function WindowWall({ wallMap }: { wallMap: THREE.Texture }) {
  const depth = ROOM.front - ROOM.back;
  const centerZ = (ROOM.front + ROOM.back) / 2;
  const openW = WINDOW_SIZE.width * WINDOWS.scale;
  const openH = WINDOW_SIZE.height * WINDOWS.scale;

  const geometry = useMemo(() => {
    // Координаты в плоскости стены: x — вдоль класса (z мира), y — высота
    const shape = new THREE.Shape();
    shape.moveTo(-depth / 2, -ROOM.height / 2);
    shape.lineTo(depth / 2, -ROOM.height / 2);
    shape.lineTo(depth / 2, ROOM.height / 2);
    shape.lineTo(-depth / 2, ROOM.height / 2);
    shape.closePath();
    for (const z of WINDOWS.z) {
      const cx = z - centerZ;
      const cy = WINDOWS.y - ROOM.height / 2;
      const hole = new THREE.Path();
      hole.moveTo(cx - openW / 2, cy - openH / 2);
      hole.lineTo(cx - openW / 2, cy + openH / 2);
      hole.lineTo(cx + openW / 2, cy + openH / 2);
      hole.lineTo(cx + openW / 2, cy - openH / 2);
      hole.closePath();
      shape.holes.push(hole);
    }
    const g = new THREE.ShapeGeometry(shape);
    // UV ShapeGeometry — в метрах; приводим к 0..1, как у остальных стен
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) {
      uv.setXY(i, uv.getX(i) / depth + 0.5, uv.getY(i) / ROOM.height + 0.5);
    }
    return g;
  }, [centerZ, depth, openH, openW]);

  return (
    <group>
      {/* Плоскость повернута так, что ее +x идет вдоль +z мира */}
      <mesh geometry={geometry} position={[ROOM.halfWidth, ROOM.height / 2, centerZ]} rotation-y={-Math.PI / 2} receiveShadow>
        <meshStandardMaterial map={wallMap} roughness={0.92} />
      </mesh>
      {/* Откосы: толщина стены видна в проеме */}
      {WINDOWS.z.map((z) => (
        <group key={z} position={[ROOM.halfWidth + WALL_THICKNESS / 2, WINDOWS.y, z]}>
          {[
            { position: [0, openH / 2, 0], size: [WALL_THICKNESS, 0.03, openW + 0.03] },
            { position: [0, -openH / 2, 0], size: [WALL_THICKNESS, 0.03, openW + 0.03] },
            { position: [0, 0, openW / 2], size: [WALL_THICKNESS, openH, 0.03] },
            { position: [0, 0, -openW / 2], size: [WALL_THICKNESS, openH, 0.03] },
          ].map((side, i) => (
            <mesh key={i} position={side.position as [number, number, number]}>
              <boxGeometry args={side.size as [number, number, number]} />
              <meshStandardMaterial color="#efe1c6" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Wainscot() {
  const h = 0.78;
  const depth = ROOM.front - ROOM.back;
  const centerZ = (ROOM.front + ROOM.back) / 2;
  // Филенки: вертикальные планки поверх панели
  const step = 0.6;
  const backSlats = Array.from({ length: Math.floor((ROOM.halfWidth * 2 - 0.4) / step) + 1 }, (_, i) => -ROOM.halfWidth + 0.2 + i * step);
  const sideSlats = Array.from({ length: Math.floor((depth - 0.4) / step) + 1 }, (_, i) => ROOM.back + 0.2 + i * step);
  return (
    <group>
      <mesh position={[0, h / 2, ROOM.back + 0.03]} receiveShadow>
        <boxGeometry args={[ROOM.halfWidth * 2, h, 0.06]} />
        <meshStandardMaterial color={OAK_PANEL} roughness={0.55} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (ROOM.halfWidth - 0.03), h / 2, centerZ]} receiveShadow>
          <boxGeometry args={[0.06, h, depth]} />
          <meshStandardMaterial color={OAK_PANEL} roughness={0.55} />
        </mesh>
      ))}
      {backSlats.map((x) => (
        <mesh key={`b${x}`} position={[x, h / 2, ROOM.back + 0.065]}>
          <boxGeometry args={[0.04, h - 0.1, 0.012]} />
          <meshStandardMaterial color={WOOD} roughness={0.6} />
        </mesh>
      ))}
      {[-1, 1].flatMap((side) =>
        sideSlats.map((z) => (
          <mesh key={`${side}${z}`} position={[side * (ROOM.halfWidth - 0.065), h / 2, z]}>
            <boxGeometry args={[0.012, h - 0.1, 0.04]} />
            <meshStandardMaterial color={WOOD} roughness={0.6} />
          </mesh>
        ))
      )}
      {/* Поручень */}
      <mesh position={[0, h, ROOM.back + 0.07]}>
        <boxGeometry args={[ROOM.halfWidth * 2, 0.05, 0.1]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.5} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (ROOM.halfWidth - 0.07), h, centerZ]}>
          <boxGeometry args={[0.1, 0.05, depth]} />
          <meshStandardMaterial color={WOOD_DARK} roughness={0.5} />
        </mesh>
      ))}
      {/* Плинтус */}
      <mesh position={[0, 0.05, ROOM.back + 0.07]}>
        <boxGeometry args={[ROOM.halfWidth * 2, 0.1, 0.03]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.6} />
      </mesh>
    </group>
  );
}

// ============================================================
// Доска с предметом и таймером
// ============================================================

function drawBoard(ctx: CanvasRenderingContext2D, w: number, h: number, board: BoardInfo) {
  // Грифельная поверхность
  const gradient = ctx.createRadialGradient(w / 2, h * 0.45, 80, w / 2, h / 2, w * 0.75);
  gradient.addColorStop(0, '#2a4a3b');
  gradient.addColorStop(1, '#183026');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
  chalkDust(ctx, w, h);

  const chalk = '#f3f1e8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Дата слева, как пишут на уроке
  const now = new Date();
  const date = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(243,241,232,0.7)';
  ctx.font = '500 52px "Segoe Print", "Comic Sans MS", system-ui, sans-serif';
  ctx.fillText(date, w * 0.04, h * 0.1);
  ctx.textAlign = 'right';
  ctx.fillText('ЖРТ', w * 0.96, h * 0.1);
  ctx.textAlign = 'center';

  ctx.fillStyle = 'rgba(243,241,232,0.78)';
  fitText(ctx, 'ЖАЛПЫ РЕСПУБЛИКАЛЫК ТЕСТИРЛӨӨ', w * 0.6, 60, '600');
  ctx.fillText('ЖАЛПЫ РЕСПУБЛИКАЛЫК ТЕСТИРЛӨӨ', w / 2, h * 0.1);

  // Волнистая меловая черта под заголовком
  ctx.strokeStyle = 'rgba(243,241,232,0.4)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let x = w * 0.22; x <= w * 0.78; x += 12) {
    const y = h * 0.19 + Math.sin(x / 37) * 3;
    if (x === w * 0.22) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = chalk;
  fitText(ctx, board.title, w * 0.86, 124, '700');
  ctx.fillText(board.title, w / 2, h * 0.34);

  // Таймер в меловой рамке
  ctx.font = `700 220px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`;
  const timerWidth = Math.max(ctx.measureText(board.timer).width, 420);
  const boxW = timerWidth + 140;
  const boxH = 270;
  const boxX = w / 2 - boxW / 2;
  const boxY = h * 0.61 - boxH / 2;
  ctx.strokeStyle = board.urgent ? 'rgba(255,138,128,0.75)' : 'rgba(255,231,163,0.6)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 36);
  ctx.stroke();
  ctx.fillStyle = board.urgent ? '#ff8a80' : '#ffe7a3';
  ctx.fillText(board.timer, w / 2, h * 0.62);

  ctx.fillStyle = 'rgba(243,241,232,0.82)';
  fitText(ctx, board.subtitle, w * 0.85, 60, '500');
  ctx.fillText(board.subtitle, w / 2, h * 0.89);
}

/** Доска чуть ниже и уже, чтобы над ней поместилось табло лидеров */
const BOARD = { width: 3.4, y: 1.68 };

function Chalkboard({ board }: { board: BoardInfo }) {
  const canvas = useMemo(
    () => createCanvasTexture(2048, 900, (ctx, w, h) => drawBoard(ctx, w, h, board)),
    // Текстура создается один раз, дальше только перерисовывается
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    canvas.redraw((ctx, w, h) => drawBoard(ctx, w, h, board));
  }, [board, canvas]);

  const width = BOARD.width;
  const height = (width * 900) / 2048;
  const profile = 0.07;

  return (
    <group position={[0, BOARD.y, ROOM.back + 0.06]}>
      {/* Подложка */}
      <mesh position={[0, 0, -0.01]}>
        <boxGeometry args={[width + 0.1, height + 0.1, 0.03]} />
        <meshStandardMaterial color="#1a1a1a" />
      </mesh>
      {/* Поверхность доски */}
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial map={canvas.texture} roughness={0.95} emissive="#ffffff" emissiveMap={canvas.texture} emissiveIntensity={0.12} />
      </mesh>
      {/* Алюминиевая рама */}
      {(
        [
          [0, height / 2 + profile / 2, width + profile * 2, profile],
          [0, -height / 2 - profile / 2, width + profile * 2, profile],
          [width / 2 + profile / 2, 0, profile, height],
          [-width / 2 - profile / 2, 0, profile, height],
        ] as const
      ).map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.025]} castShadow>
          <boxGeometry args={[w, h, 0.05]} />
          <meshStandardMaterial color={ALUMINIUM} metalness={0.85} roughness={0.32} />
        </mesh>
      ))}
      {/* Полка для мела */}
      <group position={[0, -height / 2 - profile - 0.02, 0.09]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[width * 0.94, 0.03, 0.14]} />
          <meshStandardMaterial color={ALUMINIUM} metalness={0.85} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.025, 0.065]}>
          <boxGeometry args={[width * 0.94, 0.03, 0.01]} />
          <meshStandardMaterial color={ALUMINIUM} metalness={0.85} roughness={0.35} />
        </mesh>
        {/* Мелки */}
        {(
          [
            [0.8, '#f6f4ec', 0.2],
            [0.95, '#f6f4ec', -0.1],
            [1.08, '#f3d36b', 0.05],
            [1.2, '#f2a6b8', 0.3],
          ] as const
        ).map(([x, color, rot], i) => (
          <mesh key={i} position={[x, 0.028, 0]} rotation={[0, rot, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.011, 0.011, 0.085, 10]} />
            <meshStandardMaterial color={color} roughness={0.95} />
          </mesh>
        ))}
        {/* Губка */}
        <group position={[-1.1, 0.05, 0]} rotation-y={0.12}>
          <RoundedBox args={[0.24, 0.05, 0.09]} radius={0.01} smoothness={2} castShadow>
            <meshStandardMaterial color={WOOD} roughness={0.6} />
          </RoundedBox>
          <mesh position={[0, -0.03, 0]}>
            <boxGeometry args={[0.23, 0.02, 0.085]} />
            <meshStandardMaterial color="#3b3b3b" roughness={1} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Пробковая доска с расписанием экзамена */
function CorkBoard({ position }: { position: [number, number, number] }) {
  const texture = useMemo(
    () =>
      createCanvasTexture(600, 720, (ctx, w, h) => {
        ctx.fillStyle = '#b88a57';
        ctx.fillRect(0, 0, w, h);
        let seed = 41;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return seed / 2147483647;
        };
        for (let i = 0; i < 5000; i += 1) {
          ctx.fillStyle = rand() > 0.5 ? 'rgba(90,55,25,0.25)' : 'rgba(230,190,140,0.25)';
          ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3);
        }
        // Лист с расписанием
        ctx.save();
        ctx.translate(w * 0.5, h * 0.44);
        ctx.rotate(-0.02);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(-232, -238, 472, 492);
        ctx.fillStyle = '#fbfaf5';
        ctx.fillRect(-240, -246, 472, 492);
        ctx.fillStyle = '#1f3a5f';
        ctx.fillRect(-240, -246, 472, 70);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 32px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.fillText('ЭКЗАМЕН ТАРТИБИ', -4, -211);
        ctx.textAlign = 'left';
        SUBJECTS.forEach((subject, i) => {
          const y = -132 + i * 82;
          ctx.fillStyle = '#1f3a5f';
          ctx.font = '700 30px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
          ctx.fillText(`${i + 1}`, -214, y);
          ctx.fillStyle = '#222';
          fitText(ctx, subject.title, 300, 26, '600');
          ctx.fillText(subject.title, -176, y - 12);
          ctx.fillStyle = '#6b6b6b';
          ctx.font = '500 22px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
          ctx.fillText(`${subject.durationMin} мүнөт`, -176, y + 20);
          ctx.fillStyle = '#e5e1d6';
          ctx.fillRect(-214, y + 42, 420, 2);
        });
        ctx.restore();
        // Кнопки
        [
          [w * 0.14, h * 0.1, '#d9473a'],
          [w * 0.86, h * 0.1, '#2f6fd6'],
        ].forEach(([x, y, color]) => {
          ctx.fillStyle = color as string;
          ctx.beginPath();
          ctx.arc(x as number, y as number, 12, 0, Math.PI * 2);
          ctx.fill();
        });
        // Стикер
        ctx.save();
        ctx.translate(w * 0.72, h * 0.88);
        ctx.rotate(0.06);
        ctx.fillStyle = '#f6e27a';
        ctx.fillRect(-90, -55, 180, 110);
        ctx.fillStyle = '#4a4022';
        ctx.textAlign = 'center';
        ctx.font = '600 24px "Segoe Print", "Comic Sans MS", system-ui, sans-serif';
        ctx.fillText('Ийгилик!', 0, 0);
        ctx.restore();
      }).texture,
    []
  );

  return (
    <group position={position}>
      <mesh position={[0, 0, -0.01]} castShadow>
        <boxGeometry args={[1.42, 1.72, 0.04]} />
        <meshStandardMaterial color={WOOD} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0, 0.012]}>
        <planeGeometry args={[1.3, 1.6]} />
        <meshStandardMaterial map={texture} roughness={0.95} />
      </mesh>
    </group>
  );
}

// ============================================================
// Часы с реальным временем
// ============================================================

function WallClock({ position }: { position: [number, number, number] }) {
  const hour = useRef<THREE.Group>(null);
  const minute = useRef<THREE.Group>(null);
  const second = useRef<THREE.Group>(null);

  useFrame(() => {
    const now = new Date();
    const s = now.getSeconds() + now.getMilliseconds() / 1000;
    const m = now.getMinutes() + s / 60;
    const hh = (now.getHours() % 12) + m / 60;
    if (second.current) second.current.rotation.z = -(s / 60) * Math.PI * 2;
    if (minute.current) minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    if (hour.current) hour.current.rotation.z = -(hh / 12) * Math.PI * 2;
  });

  return (
    <group position={position}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.36, 0.36, 0.06, 48]} />
        <meshStandardMaterial color="#2c2f34" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <circleGeometry args={[0.31, 48]} />
        <meshStandardMaterial color="#fbfaf6" roughness={0.6} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.sin(a) * 0.26, Math.cos(a) * 0.26, 0.04]} rotation-z={-a}>
            <boxGeometry args={[0.012, i % 3 === 0 ? 0.06 : 0.03, 0.005]} />
            <meshStandardMaterial color="#222" />
          </mesh>
        );
      })}
      <group ref={hour} position={[0, 0, 0.045]}>
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.022, 0.15, 0.006]} />
          <meshStandardMaterial color="#1b1b1b" />
        </mesh>
      </group>
      <group ref={minute} position={[0, 0, 0.05]}>
        <mesh position={[0, 0.1, 0]}>
          <boxGeometry args={[0.014, 0.22, 0.006]} />
          <meshStandardMaterial color="#1b1b1b" />
        </mesh>
      </group>
      <group ref={second} position={[0, 0, 0.055]}>
        <mesh position={[0, 0.09, 0]}>
          <boxGeometry args={[0.006, 0.24, 0.004]} />
          <meshStandardMaterial color="#c0392b" />
        </mesh>
      </group>
    </group>
  );
}

// ============================================================
// Окна, плакаты, лампы
// ============================================================

function Poster({
  position,
  rotationY,
  title,
  lines,
  tint,
}: {
  position: [number, number, number];
  rotationY: number;
  title: string;
  lines: string[];
  tint: string;
}) {
  const texture = useMemo(
    () =>
      createCanvasTexture(512, 700, (ctx, w, h) => {
        ctx.fillStyle = '#f3ead6';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = tint;
        ctx.fillRect(0, 0, w, 120);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        fitText(ctx, title, w * 0.9, 56, '800');
        ctx.fillText(title, w / 2, 62);
        ctx.fillStyle = '#2a2a2a';
        ctx.textAlign = 'left';
        lines.forEach((line, i) => {
          fitText(ctx, line, w * 0.84, 40, '600');
          ctx.fillText(line, w * 0.08, 190 + i * 82);
        });
      }).texture,
    [lines, tint, title]
  );

  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, 0, -0.01]}>
        <boxGeometry args={[1.1, 1.48, 0.03]} />
        <meshStandardMaterial color={WOOD_DARK} />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <planeGeometry args={[1.0, 1.37]} />
        <meshStandardMaterial map={texture} roughness={0.8} />
      </mesh>
    </group>
  );
}

const MATH_LINES = ['a² − b² = (a−b)(a+b)', 'S = πr²', 'x = (−b ± √D) / 2a', 'v = s / t', '% = бөлүк / бүтүн'];
const LANG_LINES = ['Зат атооч', 'Сын атооч', 'Этиш', 'Тактооч', 'Сан атооч'];

// ============================================================
// Парты, стулья, таблички
// ============================================================

function NamePlate({ name }: { name: string }) {
  const canvas = useMemo(
    () =>
      createCanvasTexture(512, 160, (ctx, w, h) => {
        ctx.fillStyle = '#f7f5ef';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1b1b1b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        fitText(ctx, name.toUpperCase(), w * 0.86, 84, '700');
        ctx.fillText(name.toUpperCase(), w / 2, h / 2 + 4);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    canvas.redraw((ctx, w, h) => {
      ctx.fillStyle = '#f7f5ef';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1b1b1b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      fitText(ctx, name.toUpperCase(), w * 0.86, 84, '700');
      ctx.fillText(name.toUpperCase(), w / 2, h / 2 + 4);
    });
  }, [canvas, name]);

  // Табличка-«домик» на краю парты
  return (
    <group position={[0, SEATING.deskTop + 0.04, 0.26]}>
      <mesh position={[0, 0.045, 0.02]} rotation-x={-0.35}>
        <planeGeometry args={[0.42, 0.13]} />
        <meshStandardMaterial map={canvas.texture} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.045, -0.025]} rotation-x={0.35}>
        <planeGeometry args={[0.42, 0.13]} />
        <meshStandardMaterial color="#e9e6dc" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function StudentDesk({ name }: { name: string }) {
  const top = SEATING.deskTop;
  return (
    <group>
      {/* Столешница */}
      <RoundedBox args={[1.35, 0.06, 0.7]} radius={0.02} smoothness={3} position={[0, top - 0.03, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={WOOD} roughness={0.45} metalness={0.05} />
      </RoundedBox>
      {/* Передняя панель */}
      <mesh position={[0, top / 2 + 0.04, 0.32]} castShadow receiveShadow>
        <boxGeometry args={[1.3, top - 0.14, 0.03]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.6} />
      </mesh>
      {/* Ножки */}
      {[
        [-0.62, -0.3],
        [0.62, -0.3],
        [-0.62, 0.3],
        [0.62, 0.3],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, (top - 0.06) / 2, z]} castShadow>
          <boxGeometry args={[0.05, top - 0.06, 0.05]} />
          <meshStandardMaterial color={WOOD_DARK} roughness={0.6} />
        </mesh>
      ))}
      {/* Бланк ответов */}
      <mesh position={[0.05, top + 0.003, 0]} rotation-x={-Math.PI / 2} rotation-z={0.05} receiveShadow>
        <planeGeometry args={[0.36, 0.48]} />
        <meshStandardMaterial color="#fbfaf6" roughness={0.9} />
      </mesh>
      {/* Строки на бланке */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[0.05, top + 0.004, -0.18 + i * 0.045]} rotation-x={-Math.PI / 2} rotation-z={0.05}>
          <planeGeometry args={[0.28, 0.004]} />
          <meshBasicMaterial color="#9aa7c4" />
        </mesh>
      ))}
      <NamePlate name={name} />
    </group>
  );
}

function Chair() {
  const seatTop = SEATING.seatTop;
  return (
    <group>
      <RoundedBox args={[0.5, 0.05, 0.46]} radius={0.02} smoothness={2} position={[0, seatTop - 0.025, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={WOOD} roughness={0.5} />
      </RoundedBox>
      <RoundedBox args={[0.5, 0.46, 0.04]} radius={0.02} smoothness={2} position={[0, seatTop + 0.3, -0.25]} rotation-x={-0.08} castShadow>
        <meshStandardMaterial color={WOOD} roughness={0.5} />
      </RoundedBox>
      {[
        [-0.21, -0.19],
        [0.21, -0.19],
        [-0.21, 0.19],
        [0.21, 0.19],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, (seatTop - 0.05) / 2, z]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, seatTop - 0.05, 8]} />
          <meshStandardMaterial color="#2a2a2a" metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
      {[-0.21, 0.21].map((x) => (
        <mesh key={x} position={[x, seatTop + 0.15, -0.23]} rotation-x={-0.08} castShadow>
          <cylinderGeometry args={[0.014, 0.014, 0.3, 8]} />
          <meshStandardMaterial color="#2a2a2a" metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

/** Стол преподавателя рядом с камерой по умолчанию */
function TeacherDesk() {
  return (
    <group position={[TEACHER_DESK.x, 0, TEACHER_DESK.z]} rotation-y={Math.PI + 0.35} scale={0.78}>
      <RoundedBox args={[1.9, 0.07, 0.9]} radius={0.02} smoothness={3} position={[0, 0.78, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={WOOD_DARK} roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[1.8, 0.76, 0.8]} />
        <meshStandardMaterial color="#2e1a10" roughness={0.6} />
      </mesh>
      {/* Стопка проверенных работ */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[0.4, 0.82 + i * 0.008, 0.05]} rotation-y={i * 0.05}>
          <boxGeometry args={[0.34, 0.006, 0.46]} />
          <meshStandardMaterial color={i % 2 ? '#f5f2ea' : '#ebe6da'} />
        </mesh>
      ))}
      {/* Настольная лампа */}
      <mesh position={[-0.6, 0.83, 0.1]}>
        <cylinderGeometry args={[0.1, 0.12, 0.03, 24]} />
        <meshStandardMaterial color="#1f2a24" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[-0.6, 1.05, 0.1]}>
        <cylinderGeometry args={[0.012, 0.012, 0.44, 8]} />
        <meshStandardMaterial color="#1f2a24" metalness={0.5} />
      </mesh>
      <mesh position={[-0.6, 1.28, 0.16]} rotation-x={0.5}>
        <coneGeometry args={[0.13, 0.16, 24, 1, true]} />
        <meshStandardMaterial color="#1f5c3d" side={THREE.DoubleSide} emissive="#ffcf7a" emissiveIntensity={0.15} />
      </mesh>
      <pointLight position={[-0.6, 1.15, 0.2]} intensity={2.2} distance={3} color="#ffd59a" />
    </group>
  );
}

// ============================================================
// Сборка класса
// ============================================================

export default function Room({
  board,
  leaderboard,
  names,
}: {
  board: BoardInfo;
  leaderboard: LeaderboardInfo;
  names: Partial<Record<string, string>>;
}) {
  return (
    <group>
      <Shell />
      <FrontWall front={ROOM.front} halfWidth={ROOM.halfWidth} height={ROOM.height} />
      <Chalkboard board={board} />
      <Leaderboard info={leaderboard} position={[0, 2.73, ROOM.back + 0.05]} />
      <group position={[-2.75, 1.62, ROOM.back + 0.04]} scale={0.72}>
        <CorkBoard position={[0, 0, 0]} />
      </group>
      <group position={[2.75, 2.25, ROOM.back + 0.05]} scale={0.75}>
        <WallClock position={[0, 0, 0]} />
      </group>
      <DrawingsGarland position={[2.75, 1.62, ROOM.back + 0.03]} width={1.5} />

      {/* Окна справа: проемы в стене, за ними двор и горы */}
      {WINDOWS.z.map((z) => (
        <DayWindow key={z} position={[ROOM.halfWidth - 0.07, WINDOWS.y, z]} scale={WINDOWS.scale} />
      ))}
      <Outdoors />
      {WINDOWS.z.map((z, i) => (
        <group key={`sill${z}`}>
          <Radiator position={[ROOM.halfWidth - 0.14, 0.4, z]} width={0.96} />
          <SillPlant position={[ROOM.halfWidth - 0.2, 0.705, z - 0.3]} kind={i} />
          <SillPlant position={[ROOM.halfWidth - 0.18, 0.705, z + 0.28]} kind={i + 1} />
        </group>
      ))}

      {/* Розетки, урна у учительского стола, датчики дыма */}
      <Socket position={[-ROOM.halfWidth + 0.065, 0.32, 0.9]} rotationY={Math.PI / 2} />
      <Socket position={[-ROOM.halfWidth + 0.065, 0.32, 4.6]} rotationY={Math.PI / 2} />
      <Socket position={[ROOM.halfWidth - 0.065, 0.32, ROOM.back + 1.2]} rotationY={-Math.PI / 2} />
      <Bin position={[TEACHER_DESK.x + 0.95, 0, TEACHER_DESK.z + 0.45]} />
      {[-1.3, 2.4].map((z) => (
        <SmokeDetector key={z} position={[1.3, ROOM.height, z]} />
      ))}

      <group position={[-ROOM.halfWidth + 0.04, 1.62, -1.6]} rotation-y={Math.PI / 2} scale={0.72}>
        <Poster position={[0, 0, 0]} rotationY={0} title="МАТЕМАТИКА" lines={MATH_LINES} tint="#1f4e79" />
      </group>
      <group position={[-ROOM.halfWidth + 0.04, 1.62, 0.4]} rotation-y={Math.PI / 2} scale={0.72}>
        <Poster position={[0, 0, 0]} rotationY={0} title="КЫРГЫЗ ТИЛИ" lines={LANG_LINES} tint="#8e2c1f" />
      </group>
      <DrawingsGarland position={[-ROOM.halfWidth + 0.03, 2.62, -0.6]} rotationY={Math.PI / 2} width={3.4} />
      <group position={[-ROOM.halfWidth + 0.22, 0, 2.6]} scale={0.75}>
        <Bookshelf position={[0, 0, 0]} rotationY={Math.PI / 2} />
      </group>

      <Plant position={[-ROOM.halfWidth + 0.45, 0, ROOM.back + 0.45]} />
      <Plant position={[ROOM.halfWidth - 0.45, 0, ROOM.back + 0.45]} />
      <Plant position={[ROOM.halfWidth - 0.45, 0, 5.4]} scale={0.9} />
      <Plant position={[-ROOM.halfWidth + 0.45, 0, 4.0]} scale={0.8} />

      {/* Ковер под партами */}
      <Rug position={[0, 0.004, -0.5]} size={[8.6, 2.9]} />

      {/* Теплый свет с потолка */}
      {[-2.6, 0, 2.6].flatMap((x) =>
        [-0.9, 2.6].map((z) => <CeilingLight key={`${x}:${z}`} position={[x, ROOM.height, z]} intensity={z < 0 ? 2.4 : 1.8} />)
      )}

      {SEAT_ORDER.map((provider) => {
        const seat = seatFor(provider);
        return (
          <group key={provider} position={seat.position} rotation-y={seat.rotationY}>
            <StudentDesk name={names[provider] ?? brandFor(provider).name} />
            <DeskItems top={SEATING.deskTop} variant={SEAT_ORDER.indexOf(provider)} />
            <group position={[0, 0, SEATING.chairZ]}>
              <Chair />
            </group>
            <Backpack position={[0.5, 0, SEATING.chairZ - 0.05]} rotationY={-0.5} color={BACKPACKS[SEAT_ORDER.indexOf(provider) % BACKPACKS.length]} />
          </group>
        );
      })}

      <TeacherDesk />
    </group>
  );
}
