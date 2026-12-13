'use client';

import { useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { brandFor, seatFor } from './brand';
import type { AgentVisual } from './types';

/** Сколько длится реакция на ответ (кивок / мотание головой), мс */
const FLASH_MS = 1700;

const damp = THREE.MathUtils.damp;

/** Простая детерминированная «случайность» по времени и фазе */
function wave(t: number, speed: number, phase: number): number {
  return Math.sin(t * speed + phase);
}

interface Pose {
  bodyLean: number; // наклон корпуса вперед
  bodyTwist: number;
  bodyY: number;
  headPitch: number; // + вниз
  headYaw: number;
  headRoll: number;
  lShoulderX: number;
  lShoulderZ: number;
  lElbow: number;
  rShoulderX: number;
  rShoulderZ: number;
  rElbow: number;
  eyeOpen: number;
  glow: number;
}

const BASE_POSE: Pose = {
  bodyLean: 0.12,
  bodyTwist: 0,
  bodyY: 0,
  headPitch: 0.15,
  headYaw: 0,
  headRoll: 0,
  lShoulderX: -0.75,
  lShoulderZ: 0.12,
  lElbow: -0.9,
  rShoulderX: -0.75,
  rShoulderZ: -0.12,
  rElbow: -0.9,
  eyeOpen: 1,
  glow: 1,
};

/**
 * Целевая поза агента в момент времени t.
 * Позы не переключаются резко: каждый кадр текущие углы плавно «догоняют» целевые.
 */
function targetPose(agent: AgentVisual, t: number, phase: number, now: number): Pose {
  const pose: Pose = { ...BASE_POSE };
  const breath = wave(t, 1.6, phase) * 0.012;
  pose.bodyY = breath;

  const flashAge = now - agent.lastFlashAt;
  const flash = agent.lastFlash && flashAge < FLASH_MS ? agent.lastFlash : null;

  switch (agent.mood) {
    case 'idle': {
      // Ждет начала: сидит ровно, оглядывается
      pose.headYaw = wave(t, 0.35, phase) * 0.45;
      pose.headPitch = -0.02 + wave(t, 0.5, phase * 2) * 0.05;
      pose.bodyLean = 0.04;
      pose.lShoulderX = -0.55;
      pose.rShoulderX = -0.55;
      pose.lElbow = -1.05;
      pose.rElbow = -1.05;
      break;
    }
    case 'thinking': {
      // Решает: склонился над бланком, правая рука пишет, иногда задумывается
      const cycle = (t + phase * 3) % 9;
      const pondering = cycle > 6.4;
      if (pondering) {
        pose.headPitch = -0.12;
        pose.headYaw = wave(t, 0.6, phase) * 0.25;
        pose.headRoll = 0.18;
        pose.bodyLean = 0.02;
        // Рука у подбородка
        pose.rShoulderX = -1.25;
        pose.rShoulderZ = -0.32;
        pose.rElbow = -2.15;
      } else {
        pose.headPitch = 0.42 + wave(t, 1.3, phase) * 0.04;
        pose.headYaw = wave(t, 0.9, phase) * 0.08;
        pose.bodyLean = 0.22;
        pose.rShoulderX = -0.95 + wave(t, 11, phase) * 0.04;
        pose.rShoulderZ = -0.05 + wave(t, 7, phase) * 0.06;
        pose.rElbow = -0.75 + wave(t, 13, phase) * 0.06;
        pose.lShoulderX = -0.85;
        pose.lElbow = -0.85;
      }
      pose.glow = 1.1 + wave(t, 5, phase) * 0.25;
      break;
    }
    case 'done': {
      pose.bodyLean = -0.06;
      pose.headPitch = -0.08;
      pose.headYaw = wave(t, 0.25, phase) * 0.2;
      pose.lShoulderX = -0.4;
      pose.rShoulderX = -0.4;
      pose.lElbow = -1.25;
      pose.rElbow = -1.25;
      pose.glow = 0.9;
      break;
    }
    case 'timeout': {
      pose.bodyLean = 0.05;
      pose.headPitch = 0.35;
      pose.headRoll = 0.08;
      pose.glow = 0.6;
      break;
    }
    case 'failed': {
      // Отключился: голова опущена, глаза тусклые
      pose.bodyLean = 0.18;
      pose.headPitch = 0.62;
      pose.headRoll = -0.2;
      pose.lShoulderX = -0.2;
      pose.rShoulderX = -0.2;
      pose.lElbow = -0.4;
      pose.rElbow = -0.4;
      pose.eyeOpen = 0.25;
      pose.glow = 0.15;
      break;
    }
    case 'winner': {
      // Победитель: руки вверх, подпрыгивает
      const bounce = Math.abs(wave(t, 4.2, phase));
      pose.bodyY = bounce * 0.05;
      pose.bodyLean = -0.08;
      pose.headPitch = -0.25;
      pose.headYaw = wave(t, 2.1, phase) * 0.2;
      pose.lShoulderX = -2.75 + bounce * 0.15;
      pose.rShoulderX = -2.75 + bounce * 0.15;
      pose.lShoulderZ = 0.35;
      pose.rShoulderZ = -0.35;
      pose.lElbow = -0.3;
      pose.rElbow = -0.3;
      pose.glow = 1.5;
      break;
    }
  }

  // Реакция на только что проверенный ответ
  if (flash === 'correct') {
    pose.headPitch = -0.05 + Math.max(0, wave(flashAge / 1000, 13, 0)) * 0.35;
    pose.headYaw = 0;
    pose.bodyLean = 0.02;
    pose.lShoulderX = -1.1;
    pose.lShoulderZ = 0.25;
    pose.lElbow = -1.9; // «yes!»
    pose.glow = 1.6;
  } else if (flash === 'wrong') {
    pose.headYaw = wave(flashAge / 1000, 16, 0) * 0.42;
    pose.headPitch = 0.15;
    pose.headRoll = 0;
    pose.glow = 1.2;
  } else if (flash === 'error') {
    pose.headRoll = wave(flashAge / 1000, 22, 0) * 0.12;
    pose.glow = 0.4 + Math.abs(wave(flashAge / 1000, 30, 0));
  }

  // Моргание
  const blink = (t + phase * 5) % 4.2;
  if (blink < 0.12) pose.eyeOpen *= 0.1;

  return pose;
}

function eyeColor(agent: AgentVisual, accent: string, now: number): string {
  const flashAge = now - agent.lastFlashAt;
  if (agent.lastFlash && flashAge < FLASH_MS) {
    if (agent.lastFlash === 'correct') return '#3cff8f';
    if (agent.lastFlash === 'wrong') return '#ff4d5e';
    return '#ffb020';
  }
  if (agent.mood === 'failed') return '#6b6b6b';
  if (agent.mood === 'winner') return '#ffd54a';
  return accent;
}

// ============================================================
// Модель робота
// ============================================================

export default function Robot({
  agent,
  selected,
  onSelect,
}: {
  agent: AgentVisual;
  selected: boolean;
  onSelect: (provider: string) => void;
}) {
  const brand = brandFor(agent.provider);
  const seat = seatFor(agent.provider);
  const phase = useMemo(() => ['OPENAI', 'GOOGLE', 'ANTHROPIC', 'DEEPSEEK'].indexOf(agent.provider) * 1.7, [agent.provider]);
  const [hovered, setHovered] = useState(false);

  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const lShoulder = useRef<THREE.Group>(null);
  const rShoulder = useRef<THREE.Group>(null);
  const lElbow = useRef<THREE.Group>(null);
  const rElbow = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const thought = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const flashRing = useRef<THREE.Mesh>(null);
  const antennaTip = useRef<THREE.Mesh>(null);
  const mouth = useRef<THREE.Mesh>(null);

  const materials = useMemo(
    () => ({
      shell: new THREE.MeshPhysicalMaterial({
        color: '#eef0f2',
        roughness: 0.28,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.15,
      }),
      joint: new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 0.35, metalness: 0.75 }),
      visor: new THREE.MeshPhysicalMaterial({
        color: '#07090d',
        roughness: 0.08,
        metalness: 0.4,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      }),
      jacket: new THREE.MeshStandardMaterial({ color: brand.jacket, roughness: 0.78 }),
      shirt: new THREE.MeshStandardMaterial({ color: brand.shirt, roughness: 0.7 }),
      eye: new THREE.MeshBasicMaterial({ color: brand.accent, toneMapped: false }),
      accent: new THREE.MeshStandardMaterial({
        color: brand.accent,
        emissive: brand.accent,
        emissiveIntensity: 1.2,
        roughness: 0.3,
      }),
      ring: new THREE.MeshBasicMaterial({ color: brand.accent, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }),
      flash: new THREE.MeshBasicMaterial({ color: '#3cff8f', transparent: true, opacity: 0, toneMapped: false, depthWrite: false }),
      pen: new THREE.MeshStandardMaterial({ color: '#1c2a4a', roughness: 0.3, metalness: 0.4 }),
    }),
    [brand]
  );

  const current = useRef<Pose>({ ...BASE_POSE });
  const tmpColor = useRef(new THREE.Color());

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const now = Date.now();
    const target = targetPose(agent, t, phase, now);
    const c = current.current;
    const speed = 7;
    (Object.keys(target) as (keyof Pose)[]).forEach((key) => {
      const s = key === 'eyeOpen' ? 30 : speed;
      c[key] = damp(c[key], target[key], s, delta);
    });

    if (body.current) {
      body.current.rotation.x = c.bodyLean;
      body.current.rotation.y = c.bodyTwist;
      body.current.position.y = c.bodyY;
    }
    if (head.current) {
      head.current.rotation.set(c.headPitch, c.headYaw, c.headRoll);
    }
    if (lShoulder.current) lShoulder.current.rotation.set(c.lShoulderX, 0, c.lShoulderZ);
    if (rShoulder.current) rShoulder.current.rotation.set(c.rShoulderX, 0, c.rShoulderZ);
    if (lElbow.current) lElbow.current.rotation.x = c.lElbow;
    if (rElbow.current) rElbow.current.rotation.x = c.rElbow;
    if (eyes.current) eyes.current.scale.y = Math.max(0.05, c.eyeOpen);

    // Цвет и яркость глаз (материалы общие для всех деталей робота)
    const color = tmpColor.current.set(eyeColor(agent, brand.accent, now));
    const eyeMesh = mouth.current;
    if (eyeMesh) {
      const eyeMaterial = eyeMesh.material as THREE.MeshBasicMaterial;
      eyeMaterial.color.copy(color).multiplyScalar(Math.max(0.25, c.glow));
    }
    const tip = antennaTip.current;
    if (tip) {
      const accentMaterial = tip.material as THREE.MeshStandardMaterial;
      accentMaterial.emissive.copy(color);
      accentMaterial.emissiveIntensity = 0.6 + c.glow * 0.8;
    }

    // Рот: улыбка при верном ответе и победе, грусть при ошибке
    if (mouth.current) {
      const flashAge = now - agent.lastFlashAt;
      const flash = agent.lastFlash && flashAge < FLASH_MS ? agent.lastFlash : null;
      const happy = flash === 'correct' || agent.mood === 'winner' || agent.mood === 'done';
      const sad = flash === 'wrong' || agent.mood === 'failed' || agent.mood === 'timeout';
      const targetRot = sad ? 0 : Math.PI;
      mouth.current.rotation.z = damp(mouth.current.rotation.z, targetRot, 10, delta);
      const targetScale = happy ? 1.2 : sad ? 0.8 : 0.6;
      mouth.current.scale.x = damp(mouth.current.scale.x, targetScale, 10, delta);
    }

    // Мысли над головой — пока решает
    if (thought.current) {
      const visible = agent.mood === 'thinking' ? 1 : 0;
      const s = damp(thought.current.scale.x, visible, 6, delta);
      thought.current.scale.setScalar(Math.max(0.0001, s));
      thought.current.children.forEach((child, i) => {
        child.position.y = i * 0.07 + Math.sin(t * 3 + i * 1.3) * 0.02;
      });
      thought.current.rotation.y = t * 0.8;
    }

    // Мигающий огонек антенны
    if (antennaTip.current) {
      const blinkOn = agent.mood === 'thinking' ? (Math.sin(t * 8 + phase) > 0 ? 1 : 0.3) : 0.6;
      antennaTip.current.scale.setScalar(0.8 + blinkOn * 0.4);
    }

    // Кольцо выбора / наведения
    if (ring.current) {
      const ringMaterial = ring.current.material as THREE.MeshBasicMaterial;
      const targetOpacity = selected ? 0.85 : hovered ? 0.45 : 0;
      ringMaterial.opacity = damp(ringMaterial.opacity, targetOpacity, 8, delta);
      ring.current.rotation.z += delta * 0.6;
    }

    // Вспышка-волна при проверке ответа
    if (flashRing.current) {
      const flashMaterial = flashRing.current.material as THREE.MeshBasicMaterial;
      const flashAge = now - agent.lastFlashAt;
      if (agent.lastFlash && flashAge < 1100) {
        const k = flashAge / 1100;
        flashRing.current.scale.setScalar(0.4 + k * 1.8);
        flashMaterial.opacity = (1 - k) * 0.8;
        flashMaterial.color.set(agent.lastFlash === 'correct' ? '#3cff8f' : agent.lastFlash === 'wrong' ? '#ff4d5e' : '#ffb020');
      } else {
        flashMaterial.opacity = 0;
      }
    }
  });

  const progress = agent.total > 0 ? agent.answered / agent.total : 0;

  return (
    <group position={seat.position} rotation-y={seat.rotationY}>
      {/* Робот сидит на стуле за партой */}
      <group
        position={[0, 0, -0.6]}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(agent.provider);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = '';
        }}
      >
        {/* Кольцо выбора на полу */}
        <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.012, 0.25]} material={materials.ring}>
          <ringGeometry args={[0.72, 0.78, 64]} />
        </mesh>
        <mesh ref={flashRing} rotation-x={-Math.PI / 2} position={[0, 0.015, 0.25]} material={materials.flash}>
          <ringGeometry args={[0.5, 0.56, 64]} />
        </mesh>

        {/* Ноги (под партой) */}
        {[-0.11, 0.11].map((x) => (
          <group key={x} position={[x, 0.52, 0.02]}>
            <mesh rotation-x={Math.PI / 2} position={[0, 0, 0.18]} material={materials.jacket} castShadow>
              <capsuleGeometry args={[0.075, 0.3, 6, 12]} />
            </mesh>
            <mesh position={[0, -0.25, 0.38]} material={materials.joint} castShadow>
              <capsuleGeometry args={[0.055, 0.38, 6, 12]} />
            </mesh>
          </group>
        ))}

        <group ref={body} position={[0, 0.5, 0]}>
          {/* Таз */}
          <mesh position={[0, 0.06, 0]} material={materials.jacket} castShadow>
            <sphereGeometry args={[0.17, 24, 16]} />
          </mesh>

          {/* Корпус в пиджаке */}
          <group position={[0, 0.0, 0]}>
            <mesh position={[0, 0.34, 0]} scale={[1.12, 1, 0.78]} material={materials.jacket} castShadow>
              <capsuleGeometry args={[0.19, 0.3, 8, 24]} />
            </mesh>
            {/* Рубашка-вставка */}
            <mesh position={[0, 0.45, 0.13]} rotation-x={-0.12} material={materials.shirt}>
              <coneGeometry args={[0.09, 0.26, 3, 1]} />
            </mesh>
            {/* Значок с фирменным цветом */}
            <mesh position={[0.1, 0.43, 0.145]} rotation-x={-0.1} material={materials.accent}>
              <circleGeometry args={[0.022, 20]} />
            </mesh>
            {/* Плечи */}
            {[-0.24, 0.24].map((x) => (
              <mesh key={x} position={[x, 0.55, 0]} material={materials.jacket} castShadow>
                <sphereGeometry args={[0.095, 20, 14]} />
              </mesh>
            ))}
          </group>

          {/* Шея */}
          <mesh position={[0, 0.7, 0]} material={materials.joint}>
            <cylinderGeometry args={[0.05, 0.06, 0.12, 16]} />
          </mesh>

          {/* Голова */}
          <group ref={head} position={[0, 0.78, 0]}>
            <group position={[0, 0.13, 0]}>
              <mesh scale={[1, 1.1, 1.02]} material={materials.shell} castShadow>
                <sphereGeometry args={[0.165, 40, 28]} />
              </mesh>
              {/* Визор */}
              <RoundedBox args={[0.26, 0.11, 0.12]} radius={0.05} smoothness={4} position={[0, 0.01, 0.105]} material={materials.visor} />
              {/* Глаза */}
              <group ref={eyes} position={[0, 0.015, 0.168]}>
                {[-0.055, 0.055].map((x) => (
                  <mesh key={x} position={[x, 0, 0]} rotation-z={Math.PI / 2} material={materials.eye}>
                    <capsuleGeometry args={[0.014, 0.03, 4, 10]} />
                  </mesh>
                ))}
              </group>
              {/* Рот */}
              <mesh ref={mouth} position={[0, -0.075, 0.148]} rotation-z={Math.PI} material={materials.eye}>
                <torusGeometry args={[0.03, 0.006, 6, 20, Math.PI]} />
              </mesh>
              {/* Уши-динамики */}
              {[-0.165, 0.165].map((x) => (
                <group key={x} position={[x, 0.01, 0]} rotation-z={Math.PI / 2}>
                  <mesh material={materials.joint}>
                    <cylinderGeometry args={[0.05, 0.05, 0.04, 24]} />
                  </mesh>
                  <mesh position={[0, x > 0 ? 0.021 : -0.021, 0]} material={materials.accent}>
                    <cylinderGeometry args={[0.032, 0.032, 0.005, 24]} />
                  </mesh>
                </group>
              ))}
              {/* Антенна */}
              <mesh position={[0.06, 0.2, -0.02]} rotation-z={-0.25} material={materials.joint}>
                <cylinderGeometry args={[0.006, 0.006, 0.1, 8]} />
              </mesh>
              <mesh ref={antennaTip} position={[0.074, 0.25, -0.02]} material={materials.accent}>
                <sphereGeometry args={[0.018, 12, 12]} />
              </mesh>

              {/* Пузырьки мыслей */}
              <group ref={thought} position={[0.16, 0.3, 0]} scale={0.0001}>
                {[0.018, 0.026, 0.036].map((r, i) => (
                  <mesh key={r} position={[i * 0.04, i * 0.07, 0]} material={materials.accent}>
                    <sphereGeometry args={[r, 14, 14]} />
                  </mesh>
                ))}
              </group>
            </group>
          </group>

          {/* Руки */}
          <Arm side={-1} shoulder={lShoulder} elbow={lElbow} materials={materials} />
          <Arm side={1} shoulder={rShoulder} elbow={rElbow} materials={materials} withPen />
        </group>

        {/* Подпись над головой */}
        <Html position={[0, 1.78, 0]} center distanceFactor={7} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="select-none whitespace-nowrap rounded-full border border-white/15 bg-black/60 px-3 py-1 text-[13px] font-semibold text-white shadow-lg backdrop-blur-md">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: brand.accent }} />
            {agent.name}
            <span className="ml-2 font-mono text-white/70">{agent.score} б</span>
            {agent.mood === 'thinking' && agent.currentQuestion !== null && (
              <span className="ml-2 text-white/60">№{agent.currentQuestion}</span>
            )}
            {agent.total > 0 && (
              <span className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-white/15">
                <span className="block h-full rounded-full" style={{ width: `${Math.round(progress * 100)}%`, background: brand.accent }} />
              </span>
            )}
          </div>
        </Html>
      </group>
    </group>
  );
}

function Arm({
  side,
  shoulder,
  elbow,
  materials,
  withPen = false,
}: {
  side: -1 | 1;
  shoulder: RefObject<THREE.Group | null>;
  elbow: RefObject<THREE.Group | null>;
  materials: Record<string, THREE.Material>;
  withPen?: boolean;
}) {
  return (
    <group ref={shoulder} position={[side * 0.27, 0.55, 0]}>
      {/* Плечо */}
      <mesh position={[0, -0.13, 0]} material={materials.jacket} castShadow>
        <capsuleGeometry args={[0.06, 0.18, 6, 14]} />
      </mesh>
      <group ref={elbow} position={[0, -0.27, 0]}>
        <mesh material={materials.joint}>
          <sphereGeometry args={[0.05, 14, 12]} />
        </mesh>
        {/* Предплечье (металл) */}
        <mesh position={[0, -0.12, 0]} material={materials.shell} castShadow>
          <capsuleGeometry args={[0.042, 0.16, 6, 14]} />
        </mesh>
        {/* Кисть */}
        <group position={[0, -0.25, 0]}>
          <mesh scale={[1, 1.15, 0.7]} material={materials.joint}>
            <sphereGeometry args={[0.048, 14, 12]} />
          </mesh>
          {withPen && (
            <mesh position={[0.01, -0.03, 0.04]} rotation-x={1.1} material={materials.pen}>
              <cylinderGeometry args={[0.007, 0.007, 0.15, 8]} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
}
