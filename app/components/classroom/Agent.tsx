'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { brandFor, seatFor } from './brand';
import {
  AVATAR_URL,
  DESK_ARMS,
  FACEPALM_ARM,
  JOY_ARMS,
  RAISED_ARM,
  SCRATCH_ARM,
  SLUMP_BEND,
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
import { labelAnchors } from './labels';

/** Сколько длится реакция на ответ, мс */
const FLASH_MS = 1700;
/** Радость после верного ответа и разочарование после неверного, мс */
const JOY_MS = 1900;
const SAD_MS = 2600;
/** Через сколько секунд на одном вопросе агент начинает чесать затылок */
const HARD_AFTER_S = 6;
/** Цикл раздумья: сколько секунд чешет из каждых SCRATCH_CYCLE_S */
const SCRATCH_CYCLE_S = 7;
const SCRATCH_ON_S = 2.8;

/** Плавный подъем, удержание и спад реакции: 0..1 по возрасту в мс */
function envelope(age: number, duration: number, rise = 260, fall = 520): number {
  if (age < 0 || age >= duration) return 0;
  const up = THREE.MathUtils.smoothstep(age, 0, rise);
  const down = 1 - THREE.MathUtils.smoothstep(age, duration - fall, duration);
  return Math.min(up, down);
}

/** Кости корпуса и головы, которые наклоняются при реакциях */
const BODY_BONES = ['Spine1', 'Spine2', 'Neck', 'Head'] as const;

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
  joy: THREE.Quaternion | null;
  scratch: THREE.Quaternion | null;
  facepalm: THREE.Quaternion | null;
}

interface BodyBone {
  name: (typeof BODY_BONES)[number];
  bone: THREE.Object3D;
  /** Наклон, добавленный в прошлом кадре: снимаем его перед обновлением миксера */
  applied: THREE.Quaternion;
}

interface Rig {
  mixer: THREE.AnimationMixer;
  yes: THREE.AnimationAction;
  no: THREE.AnimationAction;
  /** Руками управляем сами (миксер их не трогает): парта, письмо, поднятая рука */
  arms: ArmBone[];
  body: BodyBone[];
  eyes: AvatarEyes | null;
  dispose: () => void;
}

const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpInverse = new THREE.Quaternion();

const toQuat = (q: readonly number[] | undefined) => (q ? new THREE.Quaternion().fromArray(q) : null);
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
  const scratch = useRef(0);
  const seenFlash = useRef(0);
  // С какого момента агент решает текущий вопрос (для раздумья над трудным)
  const question = useRef<{ number: number | null; since: number }>({ number: null, since: 0 });
  const ring = useRef<THREE.Mesh>(null);
  const flashRing = useRef<THREE.Mesh>(null);
  const thought = useRef<THREE.Group>(null);
  const labelAnchor = useRef<THREE.Group>(null);

  // Сообщаем странице, где голова агента, чтобы поставить подпись
  useEffect(() => {
    const anchor = labelAnchor.current;
    if (!anchor) return;
    labelAnchors.set(agent.provider, anchor);
    return () => {
      if (labelAnchors.get(agent.provider) === anchor) labelAnchors.delete(agent.provider);
    };
  }, [agent.provider]);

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
      return [
        {
          name,
          bone: target,
          desk: new THREE.Quaternion().fromArray(q),
          raised: toQuat(RAISED_ARM[name]),
          joy: toQuat(JOY_ARMS[name]),
          scratch: toQuat(SCRATCH_ARM[name]),
          facepalm: toQuat(FACEPALM_ARM[name]),
        },
      ];
    });

    const body = BODY_BONES.flatMap((name) => {
      const target = bone(root, name);
      return target ? [{ name, bone: target, applied: new THREE.Quaternion() }] : [];
    });

    rig.current = {
      mixer,
      yes: once(clips.yes),
      no: once(clips.no),
      arms,
      body,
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

    // Реакции: радость на верный ответ, разочарование на неверный,
    // легкое разочарование (без ладони на лбу) на ошибку модели
    const joy = agent.lastFlash === 'correct' ? envelope(flashAge, JOY_MS) : 0;
    const sad =
      agent.lastFlash === 'wrong'
        ? envelope(flashAge, SAD_MS, 420, 700)
        : agent.lastFlash === 'error'
          ? 0.5 * envelope(flashAge, SAD_MS, 420, 700)
          : 0;
    const palm = agent.lastFlash === 'wrong' ? sad : 0;

    // Раздумье: долго на одном вопросе — периодически чешет затылок
    if (agent.currentQuestion !== question.current.number) {
      question.current = { number: agent.currentQuestion, since: t };
    }
    const onQuestion = agent.mood === 'thinking' && agent.currentQuestion !== null ? t - question.current.since : 0;
    const cycle = (onQuestion - HARD_AFTER_S + phase) % SCRATCH_CYCLE_S;
    const wantsScratch = onQuestion > HARD_AFTER_S && cycle < SCRATCH_ON_S ? 1 : 0;
    scratch.current = damp(scratch.current, wantsScratch * (1 - Math.max(joy, sad)), 4, delta);
    const scratchW = scratch.current;

    if (r) {
      // Снимаем прошлый наклон корпуса: миксер пишет кости только при изменении
      for (const part of r.body) {
        part.bone.quaternion.multiply(tmpInverse.copy(part.applied).invert());
      }

      // Новый проверенный ответ: кивок или «нет» головой
      if (flash && agent.lastFlashAt !== seenFlash.current) {
        seenFlash.current = agent.lastFlashAt;
        const action = flash === 'correct' ? r.yes : r.no;
        action.reset().setEffectiveWeight(1).play();
      }
      r.mixer.update(delta);

      // Наклон корпуса и головы поверх позы сидя и дыхания
      for (const part of r.body) {
        let pitch = (SLUMP_BEND[part.name] ?? 0) * sad;
        let roll = 0;
        if (part.name === 'Spine1') pitch -= 0.07 * joy; // радость: откинулся назад
        if (part.name === 'Neck') pitch -= 0.06 * joy;
        if (part.name === 'Head') {
          pitch -= 0.14 * joy; // смотрит вверх
          pitch += 0.05 * scratchW;
          roll = 0.12 * scratchW; // склонил голову к руке
        }
        part.applied.setFromEuler(tmpEuler.set(pitch, 0, roll));
        part.bone.quaternion.multiply(part.applied);
      }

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
        if (arm.scratch && scratchW > 0.001) {
          arm.bone.quaternion.slerp(arm.scratch, scratchW);
          // Пальцы скребут макушку
          if (arm.name === 'RightHand') {
            arm.bone.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(0, Math.sin(t * 15) * 0.28 * scratchW, 0)));
          } else if (arm.name === 'RightForeArm') {
            arm.bone.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(0, 0, Math.sin(t * 7.5) * 0.05 * scratchW)));
          }
        }
        if (arm.joy && joy > 0.001) {
          arm.bone.quaternion.slerp(arm.joy, joy);
          // Кулаки покачиваются над головой
          if (arm.name.endsWith('ForeArm')) {
            const side = arm.name.startsWith('Left') ? -1 : 1;
            arm.bone.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(0, 0, side * Math.sin(t * 11) * 0.12 * joy)));
          }
        }
        if (arm.facepalm && palm > 0.001) {
          arm.bone.quaternion.slerp(arm.facepalm, palm);
        }
      }

      // Моргание: раз в несколько секунд у каждого агента в свое время
      if (r.eyes) {
        const cycle = (t + phase * 1.9) % 4.3;
        const blink = cycle < 0.14 ? Math.abs(Math.cos((cycle / 0.14) * Math.PI)) : 1;
        // Разочарованный прикрывает глаза
        const lid = Math.max(0.08, agent.mood === 'failed' ? 0.35 : Math.min(blink, 1 - 0.55 * sad));
        for (const eye of r.eyes.lids) eye.scale.setY(lid);
      }

      // Радость: подпрыгивает на стуле
      const model = modelRef.current;
      if (model) model.position.y = joy * 0.035 * Math.abs(Math.sin((flashAge / 1000) * 9));

      // Цвет корпуса всегда цвет модели: экзамен его не меняет.
      // Итог ответа видно по кивку и по волне на полу.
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

      {/* Точка над головой: по ней страница ставит подпись (labels.tsx) */}
      <group ref={labelAnchor} position={[0, 1.1, centerZ]} />
    </group>
  );
}

useGLTF.preload(AVATAR_URL);
