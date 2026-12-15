'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createCanvasTexture } from './textures';

// ============================================================
// Двор школы за окнами: настоящий 3D-вид, а не картинка на стекле.
// Окна — проемы в правой стене, за ними земля, деревья, забор, дома,
// горы Ала-Тоо и небо. Всё нарисовано кодом, без внешних файлов.
// Туман класса на улицу не действует (fog={false}), даль делаем цветом.
// ============================================================

type Vec3 = [number, number, number];

function seeded(start: number) {
  let seed = start;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Уровень земли во дворе: класс на невысоком цоколе */
const GROUND_Y = -0.35;

/** Наружная плоскость стены с окнами (ROOM.halfWidth) */
const ROOM_EDGE = 5.4;

// ------------------------------------------------------------
// Небо: купол с плавным переходом от горизонта к зениту
// ------------------------------------------------------------

function SkyDome() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        uniforms: {
          zenith: { value: new THREE.Color('#4f8fd6') },
          horizon: { value: new THREE.Color('#dbe9f3') },
          ground: { value: new THREE.Color('#c9d3c4') },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 zenith;
          uniform vec3 horizon;
          uniform vec3 ground;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 sky = mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55));
            vec3 color = h < 0.0 ? mix(horizon, ground, clamp(-h * 6.0, 0.0, 1.0)) : sky;
            gl_FragColor = vec4(color, 1.0);
          }
        `,
      }),
    []
  );
  return (
    <mesh renderOrder={-10} material={material}>
      <sphereGeometry args={[52, 32, 16]} />
    </mesh>
  );
}

/** Облака: мягкие пятна, всегда повернуты к зрителю */
function Clouds() {
  const texture = useMemo(
    () =>
      createCanvasTexture(256, 128, (ctx, w, h) => {
        const rand = seeded(77);
        for (let i = 0; i < 14; i += 1) {
          const x = w * (0.18 + rand() * 0.64);
          const y = h * (0.45 + rand() * 0.25);
          const r = 18 + rand() * 30;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, 'rgba(255,255,255,0.95)');
          g.addColorStop(0.6, 'rgba(255,255,255,0.55)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }).texture,
    []
  );
  const clouds = useMemo(() => {
    const rand = seeded(19);
    return Array.from({ length: 7 }, () => {
      const angle = (rand() - 0.5) * 2.6;
      const distance = 38 + rand() * 8;
      return {
        position: [Math.cos(angle) * distance, 11 + rand() * 9, Math.sin(angle) * distance] as Vec3,
        scale: [12 + rand() * 10, 5 + rand() * 3, 1] as Vec3,
      };
    });
  }, []);
  return (
    <group>
      {clouds.map((cloud, i) => (
        <sprite key={i} position={cloud.position} scale={cloud.scale} renderOrder={-9}>
          <spriteMaterial map={texture} transparent depthWrite={false} fog={false} toneMapped={false} opacity={0.9} />
        </sprite>
      ))}
    </group>
  );
}

// ------------------------------------------------------------
// Горы: снежный хребет на горизонте (лента-цилиндр с рисунком)
// ------------------------------------------------------------

function drawRidges(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = seeded(11);
  const ridge = (base: number, amp: number, roughness: number, fill: CanvasGradient | string, snowLine: number | null) => {
    const points: [number, number][] = [];
    let y = base - amp * 0.5;
    const step = w / 220;
    let peak = rand() * Math.PI * 2;
    for (let x = 0; x <= w + step; x += step) {
      peak += 0.035 + rand() * 0.02;
      y = base - amp * (0.55 + 0.45 * Math.sin(peak) * Math.sin(peak * 0.37 + 1.3)) - rand() * roughness;
      points.push([x, y]);
    }
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const [x, py] of points) ctx.lineTo(x, py);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (snowLine !== null) {
      // Снег на вершинах: светлая шапка с неровной нижней кромкой
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (const [x] of points) ctx.lineTo(x, snowLine + Math.sin(x * 0.05) * 6 + rand() * 10);
      ctx.lineTo(w, 0);
      ctx.closePath();
      const snow = ctx.createLinearGradient(0, base - amp, 0, snowLine + 20);
      snow.addColorStop(0, 'rgba(255,255,255,0.97)');
      snow.addColorStop(1, 'rgba(232,240,248,0.9)');
      ctx.fillStyle = snow;
      ctx.fill();
      ctx.restore();
    }
  };

  const far = ctx.createLinearGradient(0, h * 0.15, 0, h * 0.8);
  far.addColorStop(0, '#9fb3cc');
  far.addColorStop(1, '#c7d4e0');
  ridge(h * 0.72, h * 0.55, 4, far, h * 0.36);

  const mid = ctx.createLinearGradient(0, h * 0.45, 0, h);
  mid.addColorStop(0, '#7f96a8');
  mid.addColorStop(1, '#a8b8b6');
  ridge(h * 0.85, h * 0.28, 3, mid, h * 0.62);

  const foothills = ctx.createLinearGradient(0, h * 0.7, 0, h);
  foothills.addColorStop(0, '#7f9a84');
  foothills.addColorStop(1, '#9fb09a');
  ridge(h * 0.96, h * 0.12, 2, foothills, null);
}

function Mountains() {
  const texture = useMemo(() => {
    const t = createCanvasTexture(2048, 512, drawRidges).texture;
    t.wrapS = THREE.ClampToEdgeWrapping;
    return t;
  }, []);
  // Лента на радиусе 44 м вокруг класса, со стороны окон (+x)
  const span = Math.PI * 1.15;
  return (
    <mesh position={[0, GROUND_Y + 1.5, 0]} renderOrder={-8}>
      <cylinderGeometry args={[44, 44, 20, 64, 1, true, Math.PI / 2 - span / 2, span]} />
      <meshBasicMaterial map={texture} transparent side={THREE.BackSide} fog={false} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

// ------------------------------------------------------------
// Земля: трава и тротуар вдоль школы
// ------------------------------------------------------------

function Ground() {
  const grass = useMemo(() => {
    const t = createCanvasTexture(256, 256, (ctx, w, h) => {
      const rand = seeded(5);
      ctx.fillStyle = '#6f9a4f';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i += 1) {
        const shade = rand();
        ctx.fillStyle = shade > 0.66 ? '#82ad5c' : shade > 0.33 ? '#5f8a44' : '#77a052';
        ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3);
      }
    }).texture;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(28, 28);
    return t;
  }, []);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[26, GROUND_Y, 0]}>
        <planeGeometry args={[46, 90]} />
        <meshStandardMaterial map={grass} roughness={1} fog={false} />
      </mesh>
      {/* Тротуар из плитки у стены */}
      <mesh rotation-x={-Math.PI / 2} position={[6.6, GROUND_Y + 0.01, 0]}>
        <planeGeometry args={[2.4, 90]} />
        <meshStandardMaterial color="#b9b2a6" roughness={0.9} fog={false} />
      </mesh>
      {/* Бордюр */}
      <mesh position={[7.85, GROUND_Y + 0.06, 0]}>
        <boxGeometry args={[0.12, 0.12, 90]} />
        <meshStandardMaterial color="#d9d4cb" roughness={0.8} fog={false} />
      </mesh>
      {/* Цоколь здания под окнами */}
      <mesh position={[ROOM_EDGE + 0.2, GROUND_Y / 2, 0]}>
        <boxGeometry args={[0.4, -GROUND_Y + 0.02, 90]} />
        <meshStandardMaterial color="#9d8f7e" roughness={0.9} fog={false} />
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------
// Деревья: раскидистые карагачи и пирамидальные тополя
// ------------------------------------------------------------

interface Tree {
  x: number;
  z: number;
  height: number;
  poplar: boolean;
  tint: number;
}

function useTrees(): Tree[] {
  return useMemo(() => {
    const rand = seeded(42);
    const trees: Tree[] = [];
    // Аллея тополей вдоль забора
    for (let z = -26; z <= 26; z += 4.2 + rand() * 1.2) {
      trees.push({ x: 12.5 + rand() * 0.6, z, height: 8.5 + rand() * 2.5, poplar: true, tint: rand() });
    }
    // Деревья во дворе и за ним
    for (let i = 0; i < 46; i += 1) {
      const x = 15 + rand() * 22;
      const z = (rand() - 0.5) * 70;
      trees.push({ x, z, height: 4.5 + rand() * 3.5, poplar: rand() < 0.25, tint: rand() });
    }
    // Пара деревьев ближе к окнам
    trees.push({ x: 8.6, z: -3.4, height: 5.6, poplar: false, tint: 0.3 });
    trees.push({ x: 9.0, z: 5.2, height: 6.2, poplar: false, tint: 0.7 });
    return trees;
  }, []);
}

const LEAF_COLORS = ['#3f6f35', '#4c7d3a', '#5a8a3f', '#386431', '#6a9447'];

function Trees() {
  const trees = useTrees();
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);

  // Каждое дерево: ствол и 3 шара кроны (у тополя — вытянутые)
  const crownCount = trees.length * 3;

  useLayoutEffect(() => {
    const trunkMesh = trunks.current;
    const crownMesh = crowns.current;
    if (!trunkMesh || !crownMesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const color = new THREE.Color();
    const rand = seeded(9);
    trees.forEach((tree, i) => {
      const trunkHeight = tree.poplar ? tree.height * 0.25 : tree.height * 0.38;
      m.compose(p.set(tree.x, GROUND_Y + trunkHeight / 2, tree.z), q.identity(), s.set(1, trunkHeight, 1));
      trunkMesh.setMatrixAt(i, m);

      // Дальние деревья светлее и голубее: воздушная перспектива
      const haze = THREE.MathUtils.clamp((tree.x - 9) / 30, 0, 0.55);
      for (let k = 0; k < 3; k += 1) {
        const index = i * 3 + k;
        if (tree.poplar) {
          const r = tree.height * 0.14;
          m.compose(
            p.set(tree.x + (rand() - 0.5) * 0.3, GROUND_Y + tree.height * (0.45 + k * 0.17), tree.z + (rand() - 0.5) * 0.3),
            q.identity(),
            s.set(r * (1 - k * 0.18), tree.height * 0.26, r * (1 - k * 0.18))
          );
        } else {
          const r = tree.height * (0.27 - k * 0.04);
          m.compose(
            p.set(
              tree.x + (rand() - 0.5) * r,
              GROUND_Y + tree.height * (0.62 + k * 0.1),
              tree.z + (rand() - 0.5) * r
            ),
            q.setFromEuler(new THREE.Euler(0, rand() * Math.PI, 0)),
            s.set(r * 1.15, r * 0.9, r)
          );
        }
        crownMesh.setMatrixAt(index, m);
        color.set(LEAF_COLORS[Math.floor(tree.tint * LEAF_COLORS.length) % LEAF_COLORS.length]);
        color.offsetHSL(0, 0, (k - 1) * 0.025);
        color.lerp(new THREE.Color('#a9bfc8'), haze);
        crownMesh.setColorAt(index, color);
      }
    });
    trunkMesh.instanceMatrix.needsUpdate = true;
    crownMesh.instanceMatrix.needsUpdate = true;
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
  }, [trees]);

  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, trees.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.1, 0.16, 1, 7]} />
        <meshStandardMaterial color="#5c4634" roughness={0.95} fog={false} />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, crownCount]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial roughness={0.95} fog={false} />
      </instancedMesh>
    </group>
  );
}

// ------------------------------------------------------------
// Забор, фонари и дома по соседству
// ------------------------------------------------------------

function Fence() {
  const posts = useMemo(() => Array.from({ length: 31 }, (_, i) => -30 + i * 2), []);
  return (
    <group position={[9.4, GROUND_Y, 0]}>
      {posts.map((z) => (
        <mesh key={z} position={[0, 0.6, z]}>
          <boxGeometry args={[0.06, 1.2, 0.06]} />
          <meshStandardMaterial color="#2f4a3a" roughness={0.6} metalness={0.3} fog={false} />
        </mesh>
      ))}
      {[0.25, 1.05].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[0.04, 0.04, 60]} />
          <meshStandardMaterial color="#2f4a3a" roughness={0.6} metalness={0.3} fog={false} />
        </mesh>
      ))}
      {/* Вертикальные прутья — одной сеткой линий */}
      <FenceBars />
    </group>
  );
}

function FenceBars() {
  const geometry = useMemo(() => {
    const points: number[] = [];
    for (let z = -30; z <= 30; z += 0.16) points.push(0, 0.2, z, 0, 1.12, z);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return g;
  }, []);
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color="#2f4a3a" fog={false} />
    </lineSegments>
  );
}

function StreetLamp({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 1.9, 0]}>
        <cylinderGeometry args={[0.05, 0.07, 3.8, 8]} />
        <meshStandardMaterial color="#3b3f44" metalness={0.5} roughness={0.5} fog={false} />
      </mesh>
      <mesh position={[-0.3, 3.75, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.03, 0.03, 0.6, 6]} />
        <meshStandardMaterial color="#3b3f44" metalness={0.5} roughness={0.5} fog={false} />
      </mesh>
      <mesh position={[-0.6, 3.7, 0]}>
        <boxGeometry args={[0.32, 0.08, 0.18]} />
        <meshStandardMaterial color="#e9e4d8" emissive="#fff4d6" emissiveIntensity={0.2} fog={false} />
      </mesh>
    </group>
  );
}

function House({ position, width, depth, wall, roof, rotationY = 0 }: {
  position: Vec3;
  width: number;
  depth: number;
  wall: string;
  roof: string;
  rotationY?: number;
}) {
  const height = 2.8;
  // Двускатная крыша: треугольная призма
  const roofGeometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2 - 0.3, 0);
    shape.lineTo(0, 1.4);
    shape.lineTo(width / 2 + 0.3, 0);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth + 0.4, bevelEnabled: false });
    g.translate(0, 0, -(depth + 0.4) / 2);
    return g;
  }, [width, depth]);
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, GROUND_Y + height / 2, 0]}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color={wall} roughness={0.9} fog={false} />
      </mesh>
      <mesh geometry={roofGeometry} position={[0, GROUND_Y + height, 0]}>
        <meshStandardMaterial color={roof} roughness={0.7} fog={false} />
      </mesh>
      {/* Окна домов */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * width * 0.25, GROUND_Y + 1.6, -depth / 2 - 0.01]} rotation-y={Math.PI}>
          <planeGeometry args={[0.8, 0.9]} />
          <meshStandardMaterial color="#5d7792" roughness={0.2} metalness={0.3} fog={false} />
        </mesh>
      ))}
    </group>
  );
}

const HOUSES = [
  { position: [24, 0, -14] as Vec3, width: 6, depth: 5, wall: '#efe6d6', roof: '#8e3b2c', rotationY: Math.PI / 2 },
  { position: [27, 0, -3] as Vec3, width: 7, depth: 5.5, wall: '#e4d7bd', roof: '#4f6b5a', rotationY: Math.PI / 2 },
  { position: [25, 0, 9] as Vec3, width: 5.5, depth: 5, wall: '#f3efe7', roof: '#8e3b2c', rotationY: Math.PI / 2 },
  { position: [31, 0, 19] as Vec3, width: 6.5, depth: 5, wall: '#dccdb3', roof: '#6b4a36', rotationY: Math.PI / 2 },
];

export default function Outdoors() {
  return (
    <group>
      <SkyDome />
      <Clouds />
      <Mountains />
      <Ground />
      <Fence />
      <Trees />
      {[-12, 0, 12].map((z) => (
        <StreetLamp key={z} position={[8.1, GROUND_Y, z + 1.4]} />
      ))}
      {HOUSES.map((house, i) => (
        <House key={i} {...house} />
      ))}
    </group>
  );
}
