'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import {
  createCanvasTexture,
  createPlankTexture,
  createStoneTexture,
  fitText,
} from './textures';
import { SEAT_ORDER, brandFor, seatFor } from './brand';
import { SEATING } from './robotModel';
import type { BoardInfo } from './types';

/** Размеры класса (метры) */
export const ROOM = {
  halfWidth: 9,
  back: -5,
  front: 10,
  height: 5.4,
};

const WOOD = '#6b4128';
const WOOD_DARK = '#3d2416';

// ============================================================
// Пол, стены, потолок
// ============================================================

function Shell() {
  const floorMap = useMemo(() => createPlankTexture(), []);
  const stoneMap = useMemo(() => {
    const texture = createStoneTexture();
    texture.repeat.set(4, 2.2);
    return texture;
  }, []);
  const sideStone = useMemo(() => {
    const texture = createStoneTexture();
    texture.repeat.set(3.4, 2.2);
    return texture;
  }, []);

  const depth = ROOM.front - ROOM.back;
  const centerZ = (ROOM.front + ROOM.back) / 2;

  return (
    <group>
      {/* Пол */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, centerZ]} receiveShadow>
        <planeGeometry args={[ROOM.halfWidth * 2, depth]} />
        <meshStandardMaterial map={floorMap} roughness={0.62} metalness={0.05} />
      </mesh>

      {/* Потолок */}
      <mesh rotation-x={Math.PI / 2} position={[0, ROOM.height, centerZ]}>
        <planeGeometry args={[ROOM.halfWidth * 2, depth]} />
        <meshStandardMaterial color="#1a120c" roughness={0.9} />
      </mesh>

      {/* Задняя стена (камень) */}
      <mesh position={[0, ROOM.height / 2, ROOM.back]} receiveShadow>
        <planeGeometry args={[ROOM.halfWidth * 2, ROOM.height]} />
        <meshStandardMaterial map={stoneMap} roughness={0.95} />
      </mesh>

      {/* Передняя стена — видна, когда преподаватель оборачивается */}
      <mesh position={[0, ROOM.height / 2, ROOM.front]} rotation-y={Math.PI}>
        <planeGeometry args={[ROOM.halfWidth * 2, ROOM.height]} />
        <meshStandardMaterial map={stoneMap} roughness={0.95} />
      </mesh>

      {/* Боковые стены */}
      <mesh position={[-ROOM.halfWidth, ROOM.height / 2, centerZ]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[depth, ROOM.height]} />
        <meshStandardMaterial map={sideStone} roughness={0.95} />
      </mesh>
      <mesh position={[ROOM.halfWidth, ROOM.height / 2, centerZ]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[depth, ROOM.height]} />
        <meshStandardMaterial map={sideStone} roughness={0.95} />
      </mesh>

      {/* Деревянные панели внизу стен */}
      <Wainscot />

      {/* Потолочные балки */}
      {[-1.5, 2.5, 6.5].map((z) => (
        <mesh key={z} position={[0, ROOM.height - 0.12, z]} castShadow>
          <boxGeometry args={[ROOM.halfWidth * 2, 0.24, 0.3]} />
          <meshStandardMaterial color={WOOD_DARK} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

function Wainscot() {
  const h = 1.05;
  const depth = ROOM.front - ROOM.back;
  const centerZ = (ROOM.front + ROOM.back) / 2;
  return (
    <group>
      <mesh position={[0, h / 2, ROOM.back + 0.03]}>
        <boxGeometry args={[ROOM.halfWidth * 2, h, 0.06]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.7} />
      </mesh>
      <mesh position={[-ROOM.halfWidth + 0.03, h / 2, centerZ]}>
        <boxGeometry args={[0.06, h, depth]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.7} />
      </mesh>
      <mesh position={[ROOM.halfWidth - 0.03, h / 2, centerZ]}>
        <boxGeometry args={[0.06, h, depth]} />
        <meshStandardMaterial color={WOOD_DARK} roughness={0.7} />
      </mesh>
      {/* Поручень */}
      <mesh position={[0, h, ROOM.back + 0.07]}>
        <boxGeometry args={[ROOM.halfWidth * 2, 0.06, 0.1]} />
        <meshStandardMaterial color={WOOD} roughness={0.5} />
      </mesh>
    </group>
  );
}

// ============================================================
// Доска с предметом и таймером
// ============================================================

function drawBoard(ctx: CanvasRenderingContext2D, w: number, h: number, board: BoardInfo) {
  // Грифельная поверхность
  const gradient = ctx.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w * 0.7);
  gradient.addColorStop(0, '#1f3a2e');
  gradient.addColorStop(1, '#13231c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  // Меловые разводы
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 18; i += 1) {
    ctx.beginPath();
    ctx.ellipse((i * 211) % w, (i * 137) % h, 160, 30, (i % 5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const chalk = '#f1efe6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = 'rgba(241,239,230,0.75)';
  fitText(ctx, 'ЖАЛПЫ РЕСПУБЛИКАЛЫК ТЕСТИРЛӨӨ · ЖРТ', w * 0.85, 64, '600');
  ctx.fillText('ЖАЛПЫ РЕСПУБЛИКАЛЫК ТЕСТИРЛӨӨ · ЖРТ', w / 2, h * 0.13);

  // Линия под заголовком
  ctx.strokeStyle = 'rgba(241,239,230,0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.2, h * 0.22);
  ctx.lineTo(w * 0.8, h * 0.22);
  ctx.stroke();

  ctx.fillStyle = chalk;
  fitText(ctx, board.title, w * 0.88, 120, '700');
  ctx.fillText(board.title, w / 2, h * 0.38);

  ctx.fillStyle = board.urgent ? '#ff8a80' : '#ffe7a3';
  ctx.font = `700 230px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace`;
  ctx.fillText(board.timer, w / 2, h * 0.64);

  ctx.fillStyle = 'rgba(241,239,230,0.8)';
  fitText(ctx, board.subtitle, w * 0.85, 62, '500');
  ctx.fillText(board.subtitle, w / 2, h * 0.88);
}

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

  const width = 5.6;
  const height = (width * 900) / 2048;

  return (
    <group position={[0, 2.75, ROOM.back + 0.06]}>
      {/* Рама */}
      <RoundedBox args={[width + 0.24, height + 0.24, 0.08]} radius={0.03} smoothness={3} castShadow>
        <meshStandardMaterial color={WOOD} roughness={0.55} />
      </RoundedBox>
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial map={canvas.texture} roughness={0.9} emissive="#ffffff" emissiveMap={canvas.texture} emissiveIntensity={0.18} />
      </mesh>
      {/* Полка для мела */}
      <mesh position={[0, -height / 2 - 0.14, 0.1]}>
        <boxGeometry args={[width * 0.9, 0.05, 0.14]} />
        <meshStandardMaterial color={WOOD} roughness={0.6} />
      </mesh>
      <mesh position={[0.9, -height / 2 - 0.1, 0.1]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.012, 0.012, 0.1, 8]} />
        <meshStandardMaterial color="#f4f1e8" />
      </mesh>
    </group>
  );
}

// ============================================================
// Часы с реальным временем
// ============================================================

function WallClock() {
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
    <group position={[0, 4.6, ROOM.back + 0.05]}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.36, 0.36, 0.06, 48]} />
        <meshStandardMaterial color="#2b1a10" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <circleGeometry args={[0.31, 48]} />
        <meshStandardMaterial color="#efe6d2" roughness={0.6} />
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

function NightWindow({ position }: { position: [number, number, number] }) {
  const texture = useMemo(
    () =>
      createCanvasTexture(256, 384, (ctx, w, h) => {
        const sky = ctx.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#0a1630');
        sky.addColorStop(1, '#16233f');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);
        let seed = 3;
        const rand = () => {
          seed = (seed * 16807) % 2147483647;
          return seed / 2147483647;
        };
        // Огни ночного города
        for (let i = 0; i < 90; i += 1) {
          ctx.fillStyle = rand() > 0.3 ? 'rgba(255,214,140,0.9)' : 'rgba(170,200,255,0.8)';
          const s = 1 + rand() * 3;
          ctx.fillRect(rand() * w, h * 0.55 + rand() * h * 0.45, s, s);
        }
      }).texture,
    []
  );

  return (
    <group position={position} rotation-y={-Math.PI / 2}>
      <mesh>
        <planeGeometry args={[1.5, 2.2]} />
        <meshStandardMaterial map={texture} emissive="#ffffff" emissiveMap={texture} emissiveIntensity={0.6} roughness={0.2} />
      </mesh>
      {/* Рама и переплет */}
      {[
        [0, 1.13, 1.7, 0.08],
        [0, -1.13, 1.7, 0.08],
        [0.8, 0, 0.08, 2.34],
        [-0.8, 0, 0.08, 2.34],
        [0, 0, 1.5, 0.05],
        [0, 0, 0.05, 2.2],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.03]}>
          <boxGeometry args={[w, h, 0.06]} />
          <meshStandardMaterial color={WOOD_DARK} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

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

function PendantLamp({ position, intensity = 14 }: { position: [number, number, number]; intensity?: number }) {
  const cordLength = ROOM.height - position[1];
  return (
    <group position={position}>
      <mesh position={[0, cordLength / 2, 0]}>
        <cylinderGeometry args={[0.008, 0.008, cordLength, 6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      {/* Плетеный абажур */}
      <mesh position={[0, -0.05, 0]}>
        <sphereGeometry args={[0.42, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial
          color="#b87532"
          emissive="#ff9a3c"
          emissiveIntensity={0.55}
          roughness={0.9}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, -0.1, 0]}>
        <sphereGeometry args={[0.07, 16, 16]} />
        <meshBasicMaterial color="#fff3d6" toneMapped={false} />
      </mesh>
      <pointLight position={[0, -0.25, 0]} intensity={intensity} distance={11} decay={1.6} color="#ffbb73" />
    </group>
  );
}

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
    <group position={[-5.4, 0, 5.2]} rotation-y={Math.PI + 0.35}>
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
  names,
}: {
  board: BoardInfo;
  names: Partial<Record<string, string>>;
}) {
  return (
    <group>
      <Shell />
      <Chalkboard board={board} />
      <WallClock />

      <NightWindow position={[ROOM.halfWidth - 0.04, 2.6, -1.8]} />
      <NightWindow position={[ROOM.halfWidth - 0.04, 2.6, 2.2]} />

      <Poster
        position={[-ROOM.halfWidth + 0.04, 2.6, -1.5]}
        rotationY={Math.PI / 2}
        title="МАТЕМАТИКА"
        lines={MATH_LINES}
        tint="#1f4e79"
      />
      <Poster
        position={[-ROOM.halfWidth + 0.04, 2.6, 1.0]}
        rotationY={Math.PI / 2}
        title="КЫРГЫЗ ТИЛИ"
        lines={LANG_LINES}
        tint="#8e2c1f"
      />

      <PendantLamp position={[-3.2, 4.1, -0.6]} />
      <PendantLamp position={[0, 4.25, 0.4]} intensity={16} />
      <PendantLamp position={[3.2, 4.1, -0.6]} />

      {SEAT_ORDER.map((provider) => {
        const seat = seatFor(provider);
        return (
          <group key={provider} position={seat.position} rotation-y={seat.rotationY}>
            <StudentDesk name={names[provider] ?? brandFor(provider).name} />
            <group position={[0, 0, SEATING.chairZ]}>
              <Chair />
            </group>
          </group>
        );
      })}

      <TeacherDesk />
    </group>
  );
}
