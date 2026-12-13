'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ROBOT_URL, cleanClip, findClip, paintRobot, upperBodyAdditive } from './robotModel';

/** Преподаватель-наблюдатель: выше учеников, строгие цвета */
const TEACHER_SCALE = 0.4;
const TEACHER_HEAD = 0.8;

/**
 * Маршрут обхода: проход за спинами учеников, между классом и доской.
 * Спереди не ходит, чтобы не загораживать парты от камеры.
 */
const ROUTE: [number, number][] = [
  [-5.3, 1.4],
  [-5.3, -2.2],
  [-1.6, -2.45],
  [1.6, -2.45],
  [5.3, -2.2],
  [5.3, 1.4],
];

/** Шаг анимации Walking ≈ 3.1 единицы модели в секунду при timeScale 1 */
const WALK_TIME_SCALE = 0.8;
const WALK_SPEED = 3.09 * TEACHER_SCALE * WALK_TIME_SCALE;

interface Patrol {
  index: number;
  step: 1 | -1;
  pauseUntil: number;
  walking: boolean;
  nodded: boolean;
}

interface TeacherRig {
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction;
  idle: THREE.AnimationAction;
  nod: THREE.AnimationAction;
  dispose: () => void;
}

const damp = THREE.MathUtils.damp;

function dampAngle(current: number, target: number, lambda: number, delta: number) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * (1 - Math.exp(-lambda * delta));
}

export default function Teacher() {
  const gltf = useGLTF(ROBOT_URL);
  const model = useMemo(() => cloneSkinned(gltf.scene), [gltf.scene]);
  const clips = useMemo(
    () => ({
      walk: cleanClip(findClip(gltf.animations, 'Walking'), true),
      idle: cleanClip(findClip(gltf.animations, 'Idle'), true),
      nod: upperBodyAdditive(findClip(gltf.animations, 'Yes'), /^(Neck|Head)$/),
    }),
    [gltf.animations]
  );

  const groupRef = useRef<THREE.Group>(null);
  const modelRef = useRef<THREE.Group>(null);
  const rig = useRef<TeacherRig | null>(null);
  const patrol = useRef<Patrol>({ index: 0, step: 1, pauseUntil: 2, walking: false, nodded: false });

  useEffect(() => {
    const root = modelRef.current;
    if (!root) return;
    const { materials } = paintRobot(root, { body: '#33415a', trim: '#eef0f3', face: '#12141a' });
    root.getObjectByName('Head')?.scale.setScalar(TEACHER_HEAD);

    const mixer = new THREE.AnimationMixer(root);
    const walk = mixer.clipAction(clips.walk);
    walk.timeScale = WALK_TIME_SCALE;
    walk.setEffectiveWeight(0);
    walk.play();
    const idle = mixer.clipAction(clips.idle);
    idle.play();
    const nod = mixer.clipAction(clips.nod);
    nod.setLoop(THREE.LoopOnce, 1);

    rig.current = {
      mixer,
      walk,
      idle,
      nod,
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
  }, [clips]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const group = groupRef.current;
    const r = rig.current;
    if (!group || !r) return;
    const t = state.clock.elapsedTime;
    const p = patrol.current;
    const [tx, tz] = ROUTE[p.index];
    const dx = tx - group.position.x;
    const dz = tz - group.position.z;
    const distance = Math.hypot(dx, dz);

    let faceYaw: number;
    if (t < p.pauseUntil) {
      // Стоит и смотрит на класс; иногда одобрительно кивает
      p.walking = false;
      faceYaw = Math.atan2(0 - group.position.x, -0.6 - group.position.z);
      if (!p.nodded && p.pauseUntil - t < 1.6) {
        p.nodded = true;
        r.nod.reset().play();
      }
    } else if (distance < 0.05) {
      // Дошел до точки: пауза, потом следующая (туда и обратно по маршруту)
      const corner = p.index === 0 || p.index === ROUTE.length - 1;
      p.pauseUntil = t + (corner ? 4.5 : 2.2) + ((p.index * 1.37) % 1.5);
      p.nodded = Math.sin(t * 7.1) > 0.2;
      const next = p.index + p.step;
      if (next < 0 || next >= ROUTE.length) p.step = p.step === 1 ? -1 : 1;
      p.index += p.step;
      faceYaw = group.rotation.y;
    } else {
      p.walking = true;
      const move = Math.min(distance, WALK_SPEED * delta);
      group.position.x += (dx / distance) * move;
      group.position.z += (dz / distance) * move;
      faceYaw = Math.atan2(dx, dz);
    }

    group.rotation.y = dampAngle(group.rotation.y, faceYaw, 6, delta);
    r.walk.setEffectiveWeight(damp(r.walk.getEffectiveWeight(), p.walking ? 1 : 0, 8, delta));
    r.idle.setEffectiveWeight(1 - r.walk.getEffectiveWeight());
    r.mixer.update(delta);
  });

  return (
    <group ref={groupRef} position={[ROUTE[0][0], 0, ROUTE[0][1]]}>
      <group scale={TEACHER_SCALE}>
        <primitive ref={modelRef} object={model} />
      </group>
    </group>
  );
}
