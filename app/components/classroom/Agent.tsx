'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { brandFor, seatFor } from './brand';
import {
  DESK_ARMS,
  HEAD_SCALE,
  ROBOT_URL,
  SEATING,
  STUDENT_SCALE,
  cleanClip,
  findClip,
  paintRobot,
  setExpression,
  upperBodyAdditive,
} from './robotModel';
import type { AgentVisual } from './types';

/** Сколько длится реакция на ответ, мс */
const FLASH_MS = 1700;

const damp = THREE.MathUtils.damp;

const FLASH_COLORS = {
  correct: '#2bd47a',
  wrong: '#ff4d5e',
  error: '#ffb020',
} as const;

interface Rig {
  mixer: THREE.AnimationMixer;
  yes: THREE.AnimationAction;
  no: THREE.AnimationAction;
  wave: THREE.AnimationAction;
  /**
   * Кости рук с поправками. base — последнее значение от миксера: миксер
   * пишет в кость только когда поза меняется, поэтому перед каждым шагом
   * возвращаем ее к base, иначе поправки накапливаются.
   */
  arms: { name: string; bone: THREE.Object3D; base: THREE.Quaternion; offset: THREE.Quaternion }[];
  body: THREE.MeshStandardMaterial;
  morphMeshes: THREE.Mesh[];
  dispose: () => void;
}

const IDENTITY = new THREE.Quaternion();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpColor = new THREE.Color();

/** Ученик-робот: готовая риггованная модель, сидит за партой и пишет ответы */
export default function Agent({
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
  const gltf = useGLTF(ROBOT_URL);
  const model = useMemo(() => cloneSkinned(gltf.scene), [gltf.scene]);
  const clips = useMemo(
    () => ({
      sit: cleanClip(findClip(gltf.animations, 'Sitting'), true),
      breathe: upperBodyAdditive(findClip(gltf.animations, 'Idle'), /^(Body|Neck|Head)$/),
      yes: upperBodyAdditive(findClip(gltf.animations, 'Yes'), /^(Neck|Head)$/),
      no: upperBodyAdditive(findClip(gltf.animations, 'No'), /^(Neck|Head)$/),
      wave: upperBodyAdditive(
        findClip(gltf.animations, 'Wave'),
        /^(Head|ShoulderR|UpperArmR|LowerArmR|Middle\dR|Thumb\d?R|Index\dR|Ring\dR)$/
      ),
    }),
    [gltf.animations]
  );

  const phase = useMemo(
    () => ['OPENAI', 'GOOGLE', 'ANTHROPIC', 'DEEPSEEK'].indexOf(agent.provider) * 1.7,
    [agent.provider]
  );
  const [hovered, setHovered] = useState(false);

  const modelRef = useRef<THREE.Group>(null);
  const rig = useRef<Rig | null>(null);
  const armWeight = useRef(0);
  const seenFlash = useRef(0);
  const ring = useRef<THREE.Mesh>(null);
  const flashRing = useRef<THREE.Mesh>(null);
  const thought = useRef<THREE.Group>(null);

  // Материалы, кости и анимации для этого экземпляра
  useEffect(() => {
    const root = modelRef.current;
    if (!root) return;
    const { materials, morphMeshes } = paintRobot(root, {
      body: brand.accent,
      trim: '#e9ebef',
      face: '#14161b',
    });

    const head = root.getObjectByName('Head');
    head?.scale.setScalar(HEAD_SCALE);

    const mixer = new THREE.AnimationMixer(root);
    // Поза сидя: последний кадр Sitting, без вставания при каждом появлении
    const sit = mixer.clipAction(clips.sit);
    sit.play();
    sit.time = clips.sit.duration - 0.001;
    sit.timeScale = 0;

    const breathe = mixer.clipAction(clips.breathe);
    breathe.time = phase;
    breathe.play();

    const once = (clip: THREE.AnimationClip) => {
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
      return action;
    };
    const wave = mixer.clipAction(clips.wave);
    wave.setEffectiveWeight(0);
    wave.play();

    mixer.update(0);
    const arms = Object.entries(DESK_ARMS).flatMap(([name, euler]) => {
      const bone = root.getObjectByName(name);
      if (!bone) return [];
      return [
        {
          name,
          bone,
          base: bone.quaternion.clone(),
          offset: new THREE.Quaternion().setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2])),
        },
      ];
    });

    rig.current = {
      mixer,
      yes: once(clips.yes),
      no: once(clips.no),
      wave,
      arms,
      body: materials.Main,
      morphMeshes,
      dispose: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
        Object.values(materials).forEach((material) => material.dispose());
      },
    };

    return () => {
      rig.current?.dispose();
      rig.current = null;
    };
  }, [brand.accent, clips, phase]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const now = Date.now();
    const r = rig.current;
    const flashAge = now - agent.lastFlashAt;
    const flash = agent.lastFlash && flashAge < FLASH_MS ? agent.lastFlash : null;

    if (r) {
      // Новый проверенный ответ: кивок или «нет» головой
      if (flash && agent.lastFlashAt !== seenFlash.current) {
        seenFlash.current = agent.lastFlashAt;
        const action = flash === 'correct' ? r.yes : r.no;
        action.reset().setEffectiveWeight(1).play();
      }

      const winner = agent.mood === 'winner';
      r.wave.setEffectiveWeight(damp(r.wave.getEffectiveWeight(), winner ? 1 : 0, 4, delta));

      for (const arm of r.arms) arm.bone.quaternion.copy(arm.base);
      r.mixer.update(delta);
      for (const arm of r.arms) arm.base.copy(arm.bone.quaternion);

      // Руки на парте, пока идет экзамен; в конце откидывается назад
      const writing = agent.mood === 'thinking' || agent.mood === 'idle';
      armWeight.current = damp(armWeight.current, writing ? 1 : 0, 3, delta);
      const scribble =
        agent.mood === 'thinking' ? Math.sin(t * 9 + phase) * 0.06 + Math.sin(t * 2.3 + phase) * 0.05 : 0;
      for (const arm of r.arms) {
        tmpQuat.slerpQuaternions(IDENTITY, arm.offset, armWeight.current);
        arm.bone.quaternion.multiply(tmpQuat);
        // Правая рука «пишет»
        if (arm.name === 'LowerArmR' && scribble !== 0) {
          arm.bone.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(0, scribble, scribble * 0.5)));
        }
      }

      // Мимика
      const sad = flash === 'wrong' || agent.mood === 'failed' || agent.mood === 'timeout';
      const surprised = flash === 'correct' || winner;
      setExpression(r.morphMeshes, { Sad: sad ? 1 : 0, Surprised: surprised ? 0.7 : 0 }, delta);

      // Подсветка корпуса при проверке ответа
      const glow = flash ? Math.max(0, 1 - flashAge / FLASH_MS) : 0;
      if (flash) r.body.emissive.set(FLASH_COLORS[flash]);
      else if (winner) r.body.emissive.set('#ffd54a');
      r.body.emissiveIntensity = winner && !flash ? 0.18 + Math.sin(t * 3) * 0.06 : glow * 0.55;
      const failed = agent.mood === 'failed';
      r.body.color.lerp(tmpColor.set(failed ? '#5f6168' : brand.accent), 1 - Math.exp(-4 * delta));
    }

    // Пузырьки мыслей над головой
    const bubbles = thought.current;
    if (bubbles) {
      const visible = agent.mood === 'thinking' ? 1 : 0;
      const s = damp(bubbles.scale.x, visible, 6, delta);
      bubbles.scale.setScalar(Math.max(0.0001, s));
      bubbles.children.forEach((child, i) => {
        child.position.y = i * 0.06 + Math.sin(t * 3 + i * 1.3) * 0.015;
      });
    }

    // Кольцо выбора / наведения
    if (ring.current) {
      const ringMaterial = ring.current.material as THREE.MeshBasicMaterial;
      const targetOpacity = selected ? 0.85 : hovered ? 0.45 : 0;
      ringMaterial.opacity = damp(ringMaterial.opacity, targetOpacity, 8, delta);
      ring.current.rotation.z += delta * 0.6;
    }

    // Волна по полу при проверке ответа
    if (flashRing.current) {
      const flashMaterial = flashRing.current.material as THREE.MeshBasicMaterial;
      if (agent.lastFlash && flashAge < 1100) {
        const k = flashAge / 1100;
        flashRing.current.scale.setScalar(0.4 + k * 1.8);
        flashMaterial.opacity = (1 - k) * 0.8;
        flashMaterial.color.set(FLASH_COLORS[agent.lastFlash]);
      } else {
        flashMaterial.opacity = 0;
      }
    }
  });

  const progress = agent.total > 0 ? agent.answered / agent.total : 0;
  const centerZ = SEATING.modelZ - 0.15;

  return (
    <group position={seat.position} rotation-y={seat.rotationY}>
      <group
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
        {/* Невидимая область клика: проще попасть, чем по деталям модели */}
        <mesh position={[0, 0.75, centerZ]}>
          <boxGeometry args={[1.1, 1.5, 1.0]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <group position={[0, 0, SEATING.modelZ]} scale={STUDENT_SCALE}>
          <primitive ref={modelRef} object={model} />
        </group>

        {/* Мысли над головой */}
        <group ref={thought} position={[0.26, 1.5, SEATING.modelZ - 0.1]} scale={0.0001}>
          {[0.018, 0.026, 0.036].map((radius, i) => (
            <mesh key={radius} position={[i * 0.04, i * 0.06, 0]}>
              <sphereGeometry args={[radius, 14, 14]} />
              <meshStandardMaterial color={brand.accent} emissive={brand.accent} emissiveIntensity={0.9} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Кольцо выбора на полу */}
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.012, centerZ]}>
        <ringGeometry args={[0.8, 0.86, 64]} />
        <meshBasicMaterial color={brand.accent} transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={flashRing} rotation-x={-Math.PI / 2} position={[0, 0.015, centerZ]}>
        <ringGeometry args={[0.5, 0.56, 64]} />
        <meshBasicMaterial color="#2bd47a" transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>

      {/* Подпись над головой */}
      <Html position={[0, 1.78, centerZ]} center distanceFactor={7} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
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
  );
}

useGLTF.preload(ROBOT_URL);
