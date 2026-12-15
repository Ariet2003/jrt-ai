'use client';

import { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { createCanvasTexture, fitText } from './textures';

// ============================================================
// Стена за спиной преподавателя (передняя, z = ROOM.front).
// Всё в локальных координатах стены: группа повернута на 180°,
// +x — правая сторона для того, кто смотрит на стену, +z — в класс.
// ============================================================

type Vec3 = [number, number, number];

const OAK = '#9a6a43';
const OAK_DARK = '#5b3b23';
const OAK_PANEL = '#b48455';
const FRAME_WHITE = '#f4f1ea';
const FONT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';

/** Где стоит низкий шкаф у стены (мировые координаты для обхода камерой) */
export function frontWallObstacles(front: number) {
  return [-1.05, 0, 1.05].map((x) => ({ x, z: front - 0.35, r: 0.5 }));
}

// ------------------------------------------------------------
// Дверь в коридор
// ------------------------------------------------------------

function Door({ position }: { position: Vec3 }) {
  const plate = useMemo(
    () =>
      createCanvasTexture(256, 96, (ctx, w, h) => {
        ctx.fillStyle = '#1f3b57';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f3efe6';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 44px ${FONT}`;
        ctx.fillText('№ 12', w / 2, h * 0.38);
        ctx.font = `600 22px ${FONT}`;
        ctx.fillText('КАБИНЕТ', w / 2, h * 0.76);
      }).texture,
    []
  );
  const width = 0.92;
  const height = 2.08;
  return (
    <group position={position}>
      {/* Наличник */}
      {[
        { p: [0, height + 0.05, 0.02], s: [width + 0.26, 0.1, 0.04] },
        { p: [-width / 2 - 0.08, height / 2, 0.02], s: [0.1, height + 0.1, 0.04] },
        { p: [width / 2 + 0.08, height / 2, 0.02], s: [0.1, height + 0.1, 0.04] },
      ].map((item, i) => (
        <mesh key={i} position={item.p as Vec3} castShadow>
          <boxGeometry args={item.s as Vec3} />
          <meshStandardMaterial color={FRAME_WHITE} roughness={0.5} />
        </mesh>
      ))}
      {/* Полотно */}
      <mesh position={[0, height / 2, 0.025]} castShadow receiveShadow>
        <boxGeometry args={[width, height, 0.045]} />
        <meshStandardMaterial color={OAK} roughness={0.55} />
      </mesh>
      {/* Филенки */}
      {[0.52, 1.25].map((y, i) => (
        <mesh key={y} position={[0, y, 0.05]}>
          <boxGeometry args={[width - 0.22, i === 0 ? 0.7 : 0.5, 0.012]} />
          <meshStandardMaterial color={OAK_DARK} roughness={0.6} />
        </mesh>
      ))}
      {/* Окошко в двери */}
      <mesh position={[0, 1.78, 0.05]}>
        <boxGeometry args={[width - 0.3, 0.38, 0.01]} />
        <meshPhysicalMaterial color="#dfe9ee" roughness={0.15} transmission={0} metalness={0.1} />
      </mesh>
      {/* Ручка */}
      <group position={[width / 2 - 0.1, 1.0, 0.06]}>
        <mesh>
          <boxGeometry args={[0.05, 0.16, 0.01]} />
          <meshStandardMaterial color="#c8ccd2" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[-0.05, 0.03, 0.035]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.012, 0.012, 0.12, 10]} />
          <meshStandardMaterial color="#c8ccd2" metalness={0.85} roughness={0.25} />
        </mesh>
      </group>
      {/* Табличка с номером кабинета */}
      <mesh position={[0, height + 0.3, 0.02]}>
        <planeGeometry args={[0.42, 0.16]} />
        <meshStandardMaterial map={plate} roughness={0.4} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------
// Флаг Кыргызстана в рамке
// ------------------------------------------------------------

function drawFlag(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#e8112d';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const sunR = h * 0.29;
  // 40 лучей солнца
  ctx.fillStyle = '#ffef00';
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const half = (Math.PI / 40) * 0.55;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - half) * sunR * 0.62, cy + Math.sin(a - half) * sunR * 0.62);
    ctx.lineTo(cx + Math.cos(a) * sunR, cy + Math.sin(a) * sunR);
    ctx.lineTo(cx + Math.cos(a + half) * sunR * 0.62, cy + Math.sin(a + half) * sunR * 0.62);
    ctx.closePath();
    ctx.fill();
  }
  // Диск солнца
  ctx.beginPath();
  ctx.arc(cx, cy, sunR * 0.6, 0, Math.PI * 2);
  ctx.fill();
  // Түндүк: кольцо и две тройки перекрещенных дуг
  const ring = sunR * 0.42;
  ctx.strokeStyle = '#e8112d';
  ctx.lineWidth = sunR * 0.07;
  ctx.beginPath();
  ctx.arc(cx, cy, ring, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, ring, 0, Math.PI * 2);
  ctx.clip();
  ctx.lineWidth = sunR * 0.05;
  for (const dir of [-1, 1]) {
    for (const offset of [-0.42, 0, 0.42]) {
      ctx.beginPath();
      const ox = cx + dir * ring * 1.55;
      ctx.arc(ox, cy + offset * ring, ring * 1.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function FlagFrame({ position }: { position: Vec3 }) {
  const texture = useMemo(() => createCanvasTexture(500, 300, drawFlag).texture, []);
  return (
    <group position={position}>
      <RoundedBox args={[0.98, 0.62, 0.04]} radius={0.01} smoothness={2} castShadow>
        <meshStandardMaterial color={OAK_DARK} roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0, 0.022]}>
        <planeGeometry args={[0.88, 0.528]} />
        <meshStandardMaterial map={texture} roughness={0.7} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------
// Расписание уроков
// ------------------------------------------------------------

const DAYS = ['Дүйшөмбү', 'Шейшемби', 'Шаршемби', 'Бейшемби', 'Жума'];
const LESSONS = [
  ['Математика', 'Кыргыз тили', 'Тарых', 'Англис тили', 'Физика'],
  ['Адабият', 'Математика', 'Химия', 'Математика', 'Кыргыз тили'],
  ['Биология', 'География', 'Математика', 'Адабият', 'Информатика'],
  ['Дене тарбия', 'Орус тили', 'Кыргыз тили', 'Биология', 'Математика'],
  ['Информатика', 'Физика', 'Англис тили', 'Тарых', 'Музыка'],
];

function drawTimetable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#fbf8f1';
  ctx.fillRect(0, 0, w, h);
  // Шапка
  ctx.fillStyle = '#2f6b4f';
  ctx.fillRect(0, 0, w, h * 0.17);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = 'САБАК ЖҮГҮРТМӨСҮ · 11-КЛАСС';
  fitText(ctx, title, w * 0.9, 46, '800', FONT);
  ctx.fillText(title, w / 2, h * 0.085);

  const top = h * 0.22;
  const colW = w / DAYS.length;
  const rowH = (h - top - h * 0.03) / (LESSONS.length + 1);
  const accents = ['#e8875f', '#19c39c', '#8c7bff', '#5b7cff', '#c58a2b'];
  DAYS.forEach((day, c) => {
    const x = c * colW;
    ctx.fillStyle = accents[c];
    ctx.fillRect(x + 8, top, colW - 16, rowH - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(day, x + colW / 2, top + (rowH - 8) / 2);
    LESSONS.forEach((row, r) => {
      const y = top + (r + 1) * rowH;
      ctx.fillStyle = r % 2 === 0 ? '#f0ebe0' : '#f7f3ea';
      ctx.fillRect(x + 8, y, colW - 16, rowH - 8);
      ctx.fillStyle = '#3a2f25';
      const text = `${r + 1}. ${row[c]}`;
      fitText(ctx, text, colW - 28, 20, '600', FONT);
      ctx.fillText(text, x + colW / 2, y + (rowH - 8) / 2);
    });
  });
}

function Timetable({ position }: { position: Vec3 }) {
  const texture = useMemo(() => createCanvasTexture(1024, 560, drawTimetable).texture, []);
  return (
    <group position={position}>
      <RoundedBox args={[1.92, 1.08, 0.04]} radius={0.015} smoothness={2} castShadow>
        <meshStandardMaterial color={OAK} roughness={0.5} />
      </RoundedBox>
      <mesh position={[0, 0, 0.022]}>
        <planeGeometry args={[1.82, 0.98]} />
        <meshStandardMaterial map={texture} roughness={0.8} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------
// Пословица над учительским столом
// ------------------------------------------------------------

function Proverb({ position, width }: { position: Vec3; width: number }) {
  const texture = useMemo(
    () =>
      createCanvasTexture(1024, 140, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#1f4e79');
        g.addColorStop(1, '#2c6a8f');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(255,239,0,0.8)';
        ctx.lineWidth = 4;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        ctx.fillStyle = '#fff6d8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const text = 'Билим — түгөнгүс байлык';
        fitText(ctx, text, w * 0.86, 64, '700', 'Georgia, "Times New Roman", serif');
        ctx.fillText(text, w / 2, h / 2 + 2);
      }).texture,
    []
  );
  return (
    <mesh position={position}>
      <planeGeometry args={[width, width * (140 / 1024)]} />
      <meshStandardMaterial map={texture} roughness={0.7} />
    </mesh>
  );
}

// ------------------------------------------------------------
// Полка с книгами и вешалка
// ------------------------------------------------------------

const BOOKS = ['#8e2c1f', '#1f4e79', '#2f6b4f', '#c58a2b', '#5a3d7a', '#b5543a', '#3f7f8c', '#2a2a2a'];

function WallShelf({ position, width }: { position: Vec3; width: number }) {
  const books = useMemo(() => {
    let x = -width / 2 + 0.06;
    const list: { x: number; w: number; h: number; color: string; tilt: number }[] = [];
    let i = 0;
    while (x < width * 0.15) {
      const w = 0.03 + ((i * 37) % 5) * 0.006;
      const h = 0.2 + ((i * 53) % 7) * 0.012;
      list.push({ x: x + w / 2, w, h, color: BOOKS[i % BOOKS.length], tilt: 0 });
      x += w + 0.004;
      i += 1;
    }
    list.push({ x: x + 0.07, w: 0.03, h: 0.22, color: BOOKS[3], tilt: -0.32 });
    return list;
  }, [width]);
  return (
    <group position={position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[width, 0.035, 0.24]} />
        <meshStandardMaterial color={OAK} roughness={0.5} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 - 0.12), -0.07, -0.06]}>
          <boxGeometry args={[0.025, 0.12, 0.1]} />
          <meshStandardMaterial color="#3b3f44" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {books.map((book, i) => (
        <mesh
          key={i}
          position={[book.x, 0.018 + book.h / 2, 0]}
          rotation-z={book.tilt}
          castShadow
        >
          <boxGeometry args={[book.w, book.h, 0.16]} />
          <meshStandardMaterial color={book.color} roughness={0.7} />
        </mesh>
      ))}
      {/* Песочные часы и кружка с карандашами */}
      <group position={[width * 0.33, 0.018, 0]}>
        <mesh position={[0, 0.06, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.035, 0.12, 16]} />
          <meshStandardMaterial color="#c85a3a" roughness={0.6} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[(i - 1) * 0.015, 0.15, (i % 2) * 0.01]} rotation-z={(i - 1) * 0.15}>
            <cylinderGeometry args={[0.005, 0.005, 0.14, 6]} />
            <meshStandardMaterial color={['#f2c230', '#2f6b4f', '#1f4e79'][i]} roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function CoatRack({ position }: { position: Vec3 }) {
  const coats = [
    { x: -0.32, color: '#3c5a7d', length: 0.78 },
    { x: 0.02, color: '#7d3c3c', length: 0.7 },
  ];
  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[1.05, 0.09, 0.025]} />
        <meshStandardMaterial color={OAK} roughness={0.5} />
      </mesh>
      {[-0.4, -0.2, 0, 0.2, 0.4].map((x) => (
        <mesh key={x} position={[x, -0.01, 0.05]} rotation-x={Math.PI / 2.6}>
          <cylinderGeometry args={[0.009, 0.009, 0.1, 8]} />
          <meshStandardMaterial color="#c8ccd2" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {/* Куртки: мягкие формы, висят на крючках */}
      {coats.map((coat) => (
        <group key={coat.x} position={[coat.x, -0.06, 0.09]}>
          <RoundedBox args={[0.34, coat.length, 0.1]} radius={0.045} smoothness={3} position={[0, -coat.length / 2, 0]} castShadow>
            <meshStandardMaterial color={coat.color} roughness={0.9} />
          </RoundedBox>
          <mesh position={[0, -0.03, 0.02]} rotation-x={-0.3}>
            <coneGeometry args={[0.12, 0.12, 12, 1, true]} />
            <meshStandardMaterial color={coat.color} roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      {/* Рюкзак */}
      <group position={[0.36, -0.3, 0.12]}>
        <RoundedBox args={[0.3, 0.38, 0.15]} radius={0.06} smoothness={3} castShadow>
          <meshStandardMaterial color="#e0a63a" roughness={0.8} />
        </RoundedBox>
        <RoundedBox args={[0.22, 0.14, 0.05]} radius={0.03} smoothness={2} position={[0, -0.08, 0.09]}>
          <meshStandardMaterial color="#c98d2c" roughness={0.8} />
        </RoundedBox>
      </group>
    </group>
  );
}

// ------------------------------------------------------------
// Низкий шкаф с глобусом
// ------------------------------------------------------------

function drawGlobe(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#4f8fc4';
  ctx.fillRect(0, 0, w, h);
  // Материки — условные пятна (это школьный глобус издалека)
  const land: [number, number, number, number][] = [
    [0.2, 0.32, 0.09, 0.14], [0.25, 0.62, 0.05, 0.14], [0.5, 0.3, 0.07, 0.1], [0.53, 0.55, 0.07, 0.17],
    [0.68, 0.3, 0.16, 0.13], [0.78, 0.68, 0.06, 0.06], [0.5, 0.92, 0.4, 0.05],
  ];
  ctx.fillStyle = '#d9c27a';
  for (const [x, y, rx, ry] of land) {
    ctx.beginPath();
    ctx.ellipse(x * w, y * h, rx * w, ry * h, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#7fae5c';
  for (const [x, y, rx, ry] of land.slice(0, 6)) {
    ctx.beginPath();
    ctx.ellipse(x * w + rx * w * 0.2, y * h, rx * w * 0.55, ry * h * 0.6, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, (i / 6) * h);
    ctx.lineTo(w, (i / 6) * h);
    ctx.stroke();
  }
}

function Globe({ position }: { position: Vec3 }) {
  const texture = useMemo(() => createCanvasTexture(512, 256, drawGlobe).texture, []);
  return (
    <group position={position}>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 0.04, 20]} />
        <meshStandardMaterial color={OAK_DARK} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.16, 8]} />
        <meshStandardMaterial color="#c9a54a" metalness={0.7} roughness={0.3} />
      </mesh>
      <group position={[0, 0.3, 0]} rotation-z={0.41}>
        <mesh castShadow>
          <sphereGeometry args={[0.15, 32, 20]} />
          <meshStandardMaterial map={texture} roughness={0.45} />
        </mesh>
        <mesh rotation-y={Math.PI / 2}>
          <torusGeometry args={[0.165, 0.006, 6, 40, Math.PI * 1.2]} />
          <meshStandardMaterial color="#c9a54a" metalness={0.7} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

function LowCabinet({ position, width }: { position: Vec3; width: number }) {
  const height = 0.82;
  const depth = 0.44;
  const doors = 4;
  return (
    <group position={position}>
      <RoundedBox args={[width, height, depth]} radius={0.015} smoothness={2} position={[0, height / 2, depth / 2]} castShadow receiveShadow>
        <meshStandardMaterial color={OAK_PANEL} roughness={0.55} />
      </RoundedBox>
      <RoundedBox args={[width + 0.04, 0.035, depth + 0.04]} radius={0.01} smoothness={2} position={[0, height + 0.017, depth / 2]} castShadow receiveShadow>
        <meshStandardMaterial color={OAK_DARK} roughness={0.45} />
      </RoundedBox>
      {Array.from({ length: doors }, (_, i) => {
        const w = width / doors;
        const x = -width / 2 + w * (i + 0.5);
        return (
          <group key={i} position={[x, height / 2 + 0.02, depth + 0.004]}>
            <mesh>
              <boxGeometry args={[w - 0.03, height - 0.1, 0.012]} />
              <meshStandardMaterial color="#c09062" roughness={0.5} />
            </mesh>
            <mesh position={[i % 2 === 0 ? w / 2 - 0.07 : -w / 2 + 0.07, 0.15, 0.012]}>
              <boxGeometry args={[0.015, 0.11, 0.015]} />
              <meshStandardMaterial color="#c8ccd2" metalness={0.8} roughness={0.3} />
            </mesh>
          </group>
        );
      })}
      {/* На шкафу: глобус, стопка книг, ваза с цветами */}
      <Globe position={[-width * 0.3, height + 0.035, depth / 2]} />
      <group position={[width * 0.05, height + 0.035, depth / 2]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 0.02 + i * 0.04, 0]} rotation-y={i * 0.25} castShadow>
            <boxGeometry args={[0.26 - i * 0.02, 0.038, 0.19]} />
            <meshStandardMaterial color={BOOKS[(i + 2) % BOOKS.length]} roughness={0.7} />
          </mesh>
        ))}
      </group>
      <group position={[width * 0.32, height + 0.035, depth / 2]}>
        <mesh position={[0, 0.09, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.065, 0.18, 18]} />
          <meshPhysicalMaterial color="#e9eef2" roughness={0.1} clearcoat={1} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return (
            <group key={i} position={[Math.cos(a) * 0.03, 0.26, Math.sin(a) * 0.03]} rotation={[Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3]}>
              <mesh position={[0, -0.04, 0]}>
                <cylinderGeometry args={[0.004, 0.004, 0.12, 5]} />
                <meshStandardMaterial color="#4c7d3a" />
              </mesh>
              <mesh position={[0, 0.03, 0]}>
                <sphereGeometry args={[0.03, 10, 8]} />
                <meshStandardMaterial color={['#e8112d', '#f2c230', '#f4f1ea', '#e8875f', '#c94f7c'][i]} roughness={0.8} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

// ------------------------------------------------------------
// Мелочи у двери: выключатель и огнетушитель
// ------------------------------------------------------------

function LightSwitch({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <RoundedBox args={[0.085, 0.085, 0.015]} radius={0.008} smoothness={2}>
        <meshStandardMaterial color="#f7f5f0" roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0, 0.01]}>
        <boxGeometry args={[0.04, 0.05, 0.01]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
    </group>
  );
}

function Extinguisher({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.22, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, 0.44, 18]} />
        <meshStandardMaterial color="#c8261d" roughness={0.35} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.46, 0]}>
        <cylinderGeometry args={[0.03, 0.05, 0.06, 12]} />
        <meshStandardMaterial color="#2a2a2a" roughness={0.4} />
      </mesh>
      <mesh position={[0.04, 0.5, 0]} rotation-z={-0.3}>
        <boxGeometry args={[0.1, 0.015, 0.03]} />
        <meshStandardMaterial color="#2a2a2a" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.25, -0.07]}>
        <boxGeometry args={[0.08, 0.08, 0.02]} />
        <meshStandardMaterial color="#3b3f44" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------
// Стена целиком
// ------------------------------------------------------------

export default function FrontWall({
  front,
  halfWidth,
  height,
}: {
  front: number;
  halfWidth: number;
  height: number;
}) {
  const wainscot = 0.78;
  // Дверь у окон (для смотрящего на стену — слева)
  const doorX = -3.55;
  const doorHalf = 0.6;
  const panels = useMemo(
    () => [
      { from: -halfWidth, to: doorX - doorHalf },
      { from: doorX + doorHalf, to: halfWidth },
    ],
    [doorX, halfWidth]
  );

  return (
    <group position={[0, 0, front]} rotation-y={Math.PI}>
      {/* Деревянные панели, как на остальных стенах, с проемом под дверь */}
      {panels.map(({ from, to }) => (
        <group key={from}>
          <mesh position={[(from + to) / 2, wainscot / 2, 0.03]} receiveShadow>
            <boxGeometry args={[to - from, wainscot, 0.06]} />
            <meshStandardMaterial color={OAK_PANEL} roughness={0.55} />
          </mesh>
          <mesh position={[(from + to) / 2, wainscot, 0.07]}>
            <boxGeometry args={[to - from, 0.05, 0.1]} />
            <meshStandardMaterial color={OAK_DARK} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {/* Карниз под потолком */}
      <mesh position={[0, height - 0.06, 0.05]}>
        <boxGeometry args={[halfWidth * 2, 0.12, 0.1]} />
        <meshStandardMaterial color="#f7f4ee" roughness={0.8} />
      </mesh>

      <Door position={[doorX, 0, 0]} />
      <LightSwitch position={[doorX + 0.72, 1.1, 0.01]} />
      <Extinguisher position={[doorX + 0.95, 0.06, 0.1]} />

      {/* Центр: флаг, расписание, шкаф с глобусом */}
      <FlagFrame position={[0, 2.42, 0.02]} />
      <Timetable position={[0, 1.42, 0.02]} />
      <LowCabinet position={[0, 0, 0.0]} width={2.9} />

      {/* Над учительским столом: пословица и полка с книгами */}
      <Proverb position={[2.9, 2.5, 0.012]} width={2.2} />
      <WallShelf position={[2.9, 1.72, 0.12]} width={1.5} />

      {/* У угла: вешалка с куртками и рюкзаком */}
      <CoatRack position={[4.55, 1.62, 0.02]} />
    </group>
  );
}
