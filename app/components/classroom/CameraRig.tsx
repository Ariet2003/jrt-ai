'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { ROOM } from './Room';

export interface CameraShot {
  position: [number, number, number];
  target: [number, number, number];
}

/** Общий вид на класс — с места преподавателя */
export function overviewShot(aspect: number): CameraShot {
  if (aspect < 0.8) {
    // Вертикальный экран: смотрим чуть сбоку, чтобы ряд парт помещался
    return { position: [4.6, 3.4, 9.2], target: [0, 1.0, -0.2] };
  }
  if (aspect < 1.3) {
    return { position: [0.8, 2.9, 8.6], target: [0, 1.05, -0.3] };
  }
  return { position: [0, 2.55, 7.0], target: [0, 1.1, -0.4] };
}

const KEY_SPEED = 3.2; // м/с

/**
 * Камера «преподавателя»:
 * - мышь/пальцы — вращение, колесо/щипок — приближение, правая кнопка — сдвиг;
 * - WASD/стрелки — ходьба по классу;
 * - плавный перелет к выбранному агенту и обратно к общему виду.
 */
export default function CameraRig({
  shot,
  shotKey,
}: {
  /** Куда лететь; null — оставить камеру как есть */
  shot: CameraShot | null;
  /** Меняется при каждом новом запросе перелета (даже к той же точке) */
  shotKey: number;
}) {
  const controls = useRef<OrbitControlsImpl>(null);
  const size = useThree((state) => state.size);
  const getState = useThree((state) => state.get);
  const flight = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const keys = useRef<Set<string>>(new Set());

  const aspect = size.width / Math.max(1, size.height);

  // Начальная позиция и поле зрения под форму экрана
  const initialShot = useMemo(() => overviewShot(aspect), [aspect]);
  const placed = useRef(false);
  useEffect(() => {
    const camera = getState().camera;
    const perspective = camera as THREE.PerspectiveCamera;
    perspective.fov = aspect < 0.8 ? 58 : 45;
    perspective.updateProjectionMatrix();
    if (!placed.current) {
      camera.position.set(...initialShot.position);
      controls.current?.target.set(...initialShot.target);
      controls.current?.update();
      placed.current = true;
    }
  }, [aspect, getState, initialShot]);

  // Запрос перелета
  useEffect(() => {
    if (!shot) return;
    flight.current = {
      position: new THREE.Vector3(...shot.position),
      target: new THREE.Vector3(...shot.target),
    };
  }, [shot, shotKey]);

  // Пользователь взялся за камеру — прерываем перелет
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const stop = () => {
      flight.current = null;
    };
    c.addEventListener('start', stop);
    return () => c.removeEventListener('start', stop);
  }, []);

  // Клавиатура: ходьба по классу
  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement;
      return (
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el instanceof HTMLElement && el.isContentEditable)
      );
    };
    const down = (event: KeyboardEvent) => {
      if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
      const code = event.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE'].includes(code)) {
        keys.current.add(code);
        flight.current = null;
        if (code.startsWith('Arrow')) event.preventDefault();
      }
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.code);
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);

  const vectors = useRef({
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    move: new THREE.Vector3(),
  });

  useFrame((state, rawDelta) => {
    const c = controls.current;
    if (!c) return;
    const camera = state.camera;
    const { forward, right, move } = vectors.current;
    const delta = Math.min(rawDelta, 0.05);

    // Перелет
    if (flight.current) {
      const k = 1 - Math.exp(-delta * 3.2);
      camera.position.lerp(flight.current.position, k);
      c.target.lerp(flight.current.target, k);
      if (
        camera.position.distanceTo(flight.current.position) < 0.01 &&
        c.target.distanceTo(flight.current.target) < 0.01
      ) {
        flight.current = null;
      }
    }

    // Ходьба
    const pressed = keys.current;
    if (pressed.size > 0) {
      camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      right.crossVectors(forward, camera.up).normalize();
      move.set(0, 0, 0);
      if (pressed.has('KeyW') || pressed.has('ArrowUp')) move.add(forward);
      if (pressed.has('KeyS') || pressed.has('ArrowDown')) move.sub(forward);
      if (pressed.has('KeyD') || pressed.has('ArrowRight')) move.add(right);
      if (pressed.has('KeyA') || pressed.has('ArrowLeft')) move.sub(right);
      if (pressed.has('KeyE')) move.y += 1;
      if (pressed.has('KeyQ')) move.y -= 1;
      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(KEY_SPEED * delta);
        camera.position.add(move);
        c.target.add(move);
      }
    }

    // Не выходим за пределы класса
    const margin = 0.4;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -ROOM.halfWidth + margin, ROOM.halfWidth - margin);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, ROOM.back + margin, ROOM.front - margin);
    camera.position.y = THREE.MathUtils.clamp(camera.position.y, 0.5, ROOM.height - 0.3);
    c.target.x = THREE.MathUtils.clamp(c.target.x, -ROOM.halfWidth + 1, ROOM.halfWidth - 1);
    c.target.z = THREE.MathUtils.clamp(c.target.z, ROOM.back + 0.5, ROOM.front - 1);
    c.target.y = THREE.MathUtils.clamp(c.target.y, 0.3, ROOM.height - 0.8);

    c.update();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.6}
      zoomSpeed={0.8}
      panSpeed={0.7}
      minDistance={1.2}
      maxDistance={13}
      maxPolarAngle={Math.PI * 0.49}
      screenSpacePanning={false}
    />
  );
}
