'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { brandFor, seatFor } from './brand';
import {
  AVATAR_URL,
  DESK_ARMS,
  RAISED_ARM,
  SEATING,
  STUDENT_SCALE,
  additiveClip,
  applySeatedPose,
  attachEyes,
  type AvatarEyes,
  bone,
  paintAvatar,
} from './avatarModel';
import type { AgentVisual } from './types';
import { pointerDrag } from './walkInput';

/** Сколько длится реакция на ответ, мс */
const FLASH_MS = 1700;

const damp = THREE.MathUtils.damp;

const FLASH_COLORS = {
  correct: '#2bd47a',
  wrong: '#ff4d5e',
  error: '#ffb020',
} as const;

interface ArmBone {
  name: string;
  bone: THREE.Object3D;
  desk: THREE.Quaternion;
  raised: THREE.Quaternion | null;
}

interface Rig {
  mixer: THREE.AnimationMixer;
  yes: THREE.AnimationAction;
  no: THREE.AnimationAction;
  /** Руками управляем сами (миксер их не трогает): парта, письмо, поднятая рука */
  arms: ArmBone[];
  body: THREE.MeshPhysicalMaterial;
  eyes: AvatarEyes | null;
  dispose: () => void;
}

const tmpQuat = new THREE.Quaternion();
const labelPos = new THREE.Vector3();
const labelCam = new THREE.Vector3();
const labelDir = new THREE.Vector3();

/** Отступы подписи от краев экрана: сверху пульт экзамена, снизу табло */
const LABEL_EDGE = { side: 76, top: 104, bottom: 236 };

/**
 * Где на экране стоит подпись агента. Подпись всегда остается в кадре:
 * если агент у края или за краем экрана, она прижимается к краю, а не
 * пропадает. Агент за спиной — подпись прячется (drei скрывает ее сам).
 */
function labelScreenPosition(el: THREE.Object3D, camera: THREE.Camera, size: { width: number; height: number }) {
  labelPos.setFromMatrixPosition(el.matrixWorld);
  labelCam.setFromMatrixPosition(camera.matrixWorld);
  camera.getWorldDirection(labelDir);
  if (labelCam.subVectors(labelPos, labelCam).dot(labelDir) <= 0) return [-9999, -9999];
  labelPos.project(camera);
  const x = ((labelPos.x + 1) / 2) * size.width;
  const y = ((1 - labelPos.y) / 2) * size.height;
  const bottom = Math.max(LABEL_EDGE.top + 24, size.height - LABEL_EDGE.bottom);
  return [
    THREE.MathUtils.clamp(x, LABEL_EDGE.side, Math.max(LABEL_EDGE.side, size.width - LABEL_EDGE.side)),
    THREE.MathUtils.clamp(y, LABEL_EDGE.top, bottom),
  ];
}
const tmpEuler = new THREE.Euler();
const tmpColor = new THREE.Color();

/** Ученик-агент: человекоподобная риггованная модель, сидит за партой и пишет ответы */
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
  const gltf = useGLTF(AVATAR_URL);
  const model = useMemo(() => cloneSkinned(gltf.scene), [gltf.scene]);
  const clips = useMemo(
    () => ({
      breathe: additiveClip(gltf.animations, 'idle', ['Spine2', 'Neck', 'Head']),
      yes: additiveClip(gltf.animations, 'agree', ['Neck', 'Head']),
      no: additiveClip(gltf.animations, 'headShake', ['Neck', 'Head']),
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
  const raise = useRef(0);
  const seenFlash = useRef(0);
  const ring = useRef<THREE.Mesh>(null);
  const flashRing = useRef<THREE.Mesh>(null);
  const thought = useRef<THREE.Group>(null);

  // Материалы, поза и анимации для этого экземпляра
  useEffect(() => {
    const root = modelRef.current;
    if (!root) return;
    const materials = paintAvatar(root, { body: brand.accent, joints: '#2a2e35' });

    // Поза сидя ставится до запуска миксера: он запоминает ее как исходную
    // и добавляет дыхание и кивки поверх.
    applySeatedPose(root);
    const eyes = attachEyes(root);

    const mixer = new THREE.AnimationMixer(root);
    const breathe = mixer.clipAction(clips.breathe);
    breathe.time = phase;
    breathe.setEffectiveWeight(0.8);
    breathe.play();

    const once = (clip: THREE.AnimationClip) => {
      const action = mixer.clipAction(clip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
      return action;
    };

    const arms = Object.entries(DESK_ARMS).flatMap(([name, q]) => {
      const target = bone(root, name);
      if (!target) return [];
      const raised = RAISED_ARM[name];
      return [
        {
          name,
          bone: target,
          desk: new THREE.Quaternion().fromArray(q),
          raised: raised ? new THREE.Quaternion().fromArray(raised) : null,
        },
      ];
    });

    rig.current = {
      mixer,
      yes: once(clips.yes),
      no: once(clips.no),
      arms,
      body: materials.body,
      eyes,
      dispose: () => {
        eyes?.dispose();
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
        materials.body.dispose();
        materials.joints.dispose();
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
      r.mixer.update(delta);

      // Победитель предмета поднимает руку; остальные пишут
      const winner = agent.mood === 'winner';
      raise.current = damp(raise.current, winner ? 1 : 0, 3.5, delta);
      const writing = agent.mood === 'thinking';
      const scribble = writing ? Math.sin(t * 9 + phase) * 0.07 + Math.sin(t * 2.3 + phase) * 0.06 : 0;
      for (const arm of r.arms) {
        arm.bone.quaternion.copy(arm.desk);
        if (arm.raised) {
          // Покачивание поднятой кистью
          arm.bone.quaternion.slerp(arm.raised, raise.current);
          if (arm.name === 'RightHand' && raise.current > 0.01) {
            arm.bone.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(0, 0, Math.sin(t * 7) * 0.35 * raise.current)));
          }
        }
        if (scribble !== 0 && raise.current < 0.5) {
          if (arm.name === 'RightHand') {
            arm.bone.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(scribble * 0.6, scribble, 0)));
          } else if (arm.name === 'RightForeArm') {
            arm.bone.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(0, scribble * 0.35, 0)));
          }
        }
      }

      // Моргание: раз в несколько секунд у каждого агента в свое время
      if (r.eyes) {
        const cycle = (t + phase * 1.9) % 4.3;
        const blink = cycle < 0.14 ? Math.abs(Math.cos((cycle / 0.14) * Math.PI)) : 1;
        const lid = Math.max(0.08, agent.mood === 'failed' ? 0.35 : blink);
        for (const eye of r.eyes.lids) eye.scale.setY(lid);
      }

      // Подсветка корпуса при проверке ответа
      const glow = flash ? Math.max(0, 1 - flashAge / FLASH_MS) : 0;
      if (flash) r.body.emissive.set(FLASH_COLORS[flash]);
      else if (winner) r.body.emissive.set('#ffd54a');
      r.body.emissiveIntensity = winner && !flash ? 0.16 + Math.sin(t * 3) * 0.05 : glow * 0.5;
      const failed = agent.mood === 'failed';
      r.body.color.lerp(tmpColor.set(failed ? '#6b6e76' : brand.accent), 1 - Math.exp(-4 * delta));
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
  const centerZ = SEATING.modelZ + 0.1;

  return (
    <group position={seat.position} rotation-y={seat.rotationY}>
      <group
        onClick={(event) => {
          event.stopPropagation();
          // Перетаскивание (осмотр класса) — не клик
          if (pointerDrag.distance > 6) return;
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
        <mesh position={[0, 0.55, centerZ]}>
          <boxGeometry args={[0.9, 1.1, 0.9]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <group position={[0, 0, SEATING.modelZ]} scale={STUDENT_SCALE}>
          <primitive ref={modelRef} object={model} />
        </group>

        {/* Мысли над головой */}
        <group ref={thought} position={[0.2, 1.02, SEATING.modelZ + 0.1]} scale={0.0001}>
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
        <ringGeometry args={[0.7, 0.76, 64]} />
        <meshBasicMaterial color={brand.accent} transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={flashRing} rotation-x={-Math.PI / 2} position={[0, 0.015, centerZ]}>
        <ringGeometry args={[0.5, 0.56, 64]} />
        <meshBasicMaterial color="#2bd47a" transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>

      {/* Подпись над головой */}
      <Html
        position={[0, 1.22, centerZ]}
        center
        calculatePosition={labelScreenPosition}
        zIndexRange={[20, 0]}
        style={{ pointerEvents: 'none' }}
      >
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

useGLTF.preload(AVATAR_URL);
