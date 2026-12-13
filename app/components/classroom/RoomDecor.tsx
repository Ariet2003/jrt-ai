'use client';

import { useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { createCanvasTexture } from './textures';

const FRAME = '#f4f2ee';
const OAK = '#9a6a43';
const OAK_DARK = '#5b3b23';

type Vec3 = [number, number, number];

function seeded(start: number) {
  let seed = start;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

// ============================================================
// Окно с дневным видом на горы
// ============================================================

function drawDayView(ctx: CanvasRenderingContext2D, w: number, h: number, variant: number) {
  const rand = seeded(31 + variant * 7);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7fb3e6');
  sky.addColorStop(0.55, '#cfe4f5');
  sky.addColorStop(1, '#eef3f2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Облака
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 5; i += 1) {
    const cx = rand() * w;
    const cy = h * (0.08 + rand() * 0.25);
    for (let j = 0; j < 4; j += 1) {
      ctx.beginPath();
      ctx.ellipse(cx + j * 22 - 33, cy + (j % 2) * 6, 34 + rand() * 18, 14 + rand() * 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Дальние снежные горы
  const ridge = (baseY: number, amp: number, color: string, snow: boolean) => {
    ctx.beginPath();
    ctx.moveTo(0, h);
    const points: [number, number][] = [];
    for (let x = 0; x <= w; x += w / 12) {
      const y = baseY - rand() * amp;
      points.push([x, y]);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (snow) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [x, y] of points) {
        if (y > baseY - amp * 0.55) continue;
        ctx.beginPath();
        ctx.moveTo(x - 18, y + 22);
        ctx.lineTo(x, y);
        ctx.lineTo(x + 18, y + 22);
        ctx.closePath();
        ctx.fill();
      }
    }
  };
  ridge(h * 0.6, h * 0.22, '#8ea5bf', true);
  ridge(h * 0.7, h * 0.1, '#6f8a74', false);

  // Деревья во дворе школы
  for (let i = 0; i < 9; i += 1) {
    const x = rand() * w;
    const y = h * (0.78 + rand() * 0.1);
    const r = 22 + rand() * 26;
    ctx.fillStyle = rand() > 0.5 ? '#4f7d46' : '#3f6b3c';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.8, r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#a9b59a';
  ctx.fillRect(0, h * 0.9, w, h * 0.1);
}

export function DayWindow({ position, variant = 0 }: { position: Vec3; variant?: number }) {
  const texture = useMemo(() => createCanvasTexture(384, 512, (ctx, w, h) => drawDayView(ctx, w, h, variant)).texture, [variant]);
  const width = 1.7;
  const height = 2.3;

  return (
    <group position={position} rotation-y={-Math.PI / 2}>
      {/* Вид за окном: светится сам, это источник дневного света */}
      <mesh position={[0, 0, -0.04]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {/* Стекло с легким бликом */}
      <mesh position={[0, 0, 0.0]}>
        <planeGeometry args={[width, height]} />
        <meshPhysicalMaterial color="#ffffff" transparent opacity={0.08} roughness={0.05} metalness={0} />
      </mesh>
      {/* Рама и переплет */}
      {(
        [
          [0, height / 2 + 0.05, width + 0.2, 0.1],
          [0, -height / 2 - 0.05, width + 0.2, 0.1],
          [width / 2 + 0.05, 0, 0.1, height + 0.2],
          [-width / 2 - 0.05, 0, 0.1, height + 0.2],
          [0, height * 0.2, width, 0.06],
          [0, -height * 0.15, 0.06, height * 0.7],
        ] as const
      ).map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.03]} castShadow>
          <boxGeometry args={[w, h, 0.08]} />
          <meshStandardMaterial color={FRAME} roughness={0.4} />
        </mesh>
      ))}
      {/* Подоконник */}
      <RoundedBox args={[width + 0.45, 0.05, 0.3]} radius={0.015} smoothness={2} position={[0, -height / 2 - 0.13, 0.12]} castShadow receiveShadow>
        <meshStandardMaterial color={FRAME} roughness={0.35} />
      </RoundedBox>
      {/* Шторы по бокам */}
      {[-1, 1].map((side) => (
        <Curtain key={side} position={[side * (width / 2 + 0.32), 0.05, 0.16]} height={height + 0.6} />
      ))}
      {/* Карниз */}
      <mesh position={[0, height / 2 + 0.38, 0.18]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.018, 0.018, width + 1.2, 10]} />
        <meshStandardMaterial color="#8d8a84" metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Штора из нескольких складок */
function Curtain({ position, height }: { position: Vec3; height: number }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.5, height, 24, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      pos.setZ(i, Math.sin(x * 40) * 0.035);
    }
    g.computeVertexNormals();
    return g;
  }, [height]);
  return (
    <mesh position={position} geometry={geometry} castShadow>
      <meshStandardMaterial color="#5d7a8c" roughness={0.95} side={THREE.DoubleSide} />
    </mesh>
  );
}

// ============================================================
// Книжный шкаф
// ============================================================

const BOOK_COLORS = ['#8e2c1f', '#1f4e79', '#2f6b4f', '#c58a2b', '#5a3d7a', '#2a2a2a', '#b5543a', '#3f7f8c'];

export function Bookshelf({ position, rotationY }: { position: Vec3; rotationY: number }) {
  const books = useMemo(() => {
    const rand = seeded(77);
    const items: { x: number; y: number; w: number; h: number; color: string; tilt: number }[] = [];
    const shelves = [0.32, 0.82, 1.32, 1.82];
    for (const shelfY of shelves) {
      let x = -0.72;
      while (x < 0.68) {
        const w = 0.035 + rand() * 0.045;
        const h = 0.26 + rand() * 0.14;
        if (rand() > 0.88) {
          x += 0.12;
          continue;
        }
        items.push({ x: x + w / 2, y: shelfY + h / 2, w, h, color: BOOK_COLORS[Math.floor(rand() * BOOK_COLORS.length)], tilt: 0 });
        x += w + 0.004;
      }
    }
    return items;
  }, []);

  return (
    <group position={position} rotation-y={rotationY}>
      {/* Корпус */}
      <mesh position={[0, 1.1, -0.17]} receiveShadow>
        <boxGeometry args={[1.6, 2.2, 0.02]} />
        <meshStandardMaterial color={OAK_DARK} roughness={0.7} />
      </mesh>
      {[-0.79, 0.79].map((x) => (
        <mesh key={x} position={[x, 1.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.04, 2.2, 0.36]} />
          <meshStandardMaterial color={OAK} roughness={0.6} />
        </mesh>
      ))}
      {[0.02, 0.3, 0.8, 1.3, 1.8, 2.18].map((y) => (
        <mesh key={y} position={[0, y, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.56, 0.04, 0.36]} />
          <meshStandardMaterial color={OAK} roughness={0.6} />
        </mesh>
      ))}
      {books.map((book, i) => (
        <mesh key={i} position={[book.x, book.y, 0.02]} castShadow>
          <boxGeometry args={[book.w, book.h, 0.24]} />
          <meshStandardMaterial color={book.color} roughness={0.8} />
        </mesh>
      ))}
      {/* Глобус наверху */}
      <group position={[0.4, 2.2, 0]}>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.07, 0.09, 0.05, 20]} />
          <meshStandardMaterial color={OAK_DARK} />
        </mesh>
        <mesh position={[0, 0.27, 0]} rotation-z={0.4}>
          <sphereGeometry args={[0.18, 32, 20]} />
          <meshStandardMaterial color="#3d7fb0" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.27, 0]} rotation-z={0.4}>
          <torusGeometry args={[0.2, 0.008, 6, 40, Math.PI]} />
          <meshStandardMaterial color="#b49a5a" metalness={0.7} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

// ============================================================
// Комнатное растение
// ============================================================

export function Plant({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  const leaves = useMemo(() => {
    const rand = seeded(13 + Math.round(position[0] * 10));
    return Array.from({ length: 14 }, () => {
      const angle = rand() * Math.PI * 2;
      const tilt = 0.4 + rand() * 0.7;
      return { angle, tilt, length: 0.45 + rand() * 0.35, shade: rand() > 0.5 ? '#3f7a44' : '#2f6338' };
    });
  }, [position]);

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.15, 0.44, 24]} />
        <meshStandardMaterial color="#e8e2d6" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.43, 0]}>
        <cylinderGeometry args={[0.185, 0.185, 0.02, 24]} />
        <meshStandardMaterial color="#3b2a1c" roughness={1} />
      </mesh>
      {leaves.map((leaf, i) => (
        <group key={i} position={[0, 0.44, 0]} rotation-y={leaf.angle}>
          <mesh position={[0, leaf.length * 0.5 * Math.cos(leaf.tilt), leaf.length * 0.5 * Math.sin(leaf.tilt)]} rotation-x={leaf.tilt} castShadow>
            <sphereGeometry args={[0.07, 10, 8]} />
            <meshStandardMaterial color={leaf.shade} roughness={0.7} />
          </mesh>
          <mesh
            position={[0, leaf.length * 0.5 * Math.cos(leaf.tilt), leaf.length * 0.5 * Math.sin(leaf.tilt)]}
            rotation-x={leaf.tilt}
            scale={[0.55, leaf.length * 4.2, 0.18]}
            castShadow
          >
            <sphereGeometry args={[0.07, 12, 10]} />
            <meshStandardMaterial color={leaf.shade} roughness={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ============================================================
// Светильники
// ============================================================

/** Подвесной линейный светильник над рядом парт */
export function LinearLamp({ position, length = 2.6, intensity = 6 }: { position: Vec3; length?: number; intensity?: number }) {
  return (
    <group position={position}>
      {[-length / 2 + 0.2, length / 2 - 0.2].map((x) => (
        <mesh key={x} position={[x, 0.45, 0]}>
          <cylinderGeometry args={[0.004, 0.004, 0.9, 4]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      ))}
      <RoundedBox args={[length, 0.06, 0.16]} radius={0.02} smoothness={2} castShadow>
        <meshStandardMaterial color="#2b2b2e" metalness={0.6} roughness={0.35} />
      </RoundedBox>
      <mesh position={[0, -0.031, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[length - 0.06, 0.11]} />
        <meshBasicMaterial color="#fff6e8" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {/* Один источник на светильник: дешевле для слабых устройств */}
      <pointLight position={[0, -0.3, 0]} intensity={intensity * 1.6} distance={9} decay={1.5} color="#fff0dc" />
    </group>
  );
}

/** Флаг-растяжка над доской с названием экзамена */
export function Banner({ position, text }: { position: Vec3; text: string }) {
  const texture = useMemo(
    () =>
      createCanvasTexture(1024, 128, (ctx, w, h) => {
        ctx.fillStyle = '#1f3a5f';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#e8c15a';
        ctx.fillRect(0, h - 10, w, 10);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 58px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.fillText(text, w / 2, h / 2);
      }).texture,
    [text]
  );
  return (
    <mesh position={position}>
      <planeGeometry args={[3.6, 0.45]} />
      <meshStandardMaterial map={texture} roughness={0.85} />
    </mesh>
  );
}
