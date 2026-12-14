'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ROOM, ROOM_OBSTACLES } from './Room';
import { SEAT_ORDER, seatFor } from './brand';
import { EYE_HEIGHT, overviewShot, type CameraShot } from './camera';
import { pointerDrag, walkInput } from './walkInput';

export type { CameraShot } from './camera';

const WALK_SPEED = 1.6; // м/с в масштабе класса
const RUN_FACTOR = 1.8;
const TURN_SPEED = 1.5; // рад/с со стрелок
const BODY_RADIUS = 0.3;
const PITCH_LIMIT = 1.25;

const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];

/** Препятствия для ходьбы: парты учеников и мебель класса (круги на полу) */
function obstacles() {
  const desks = SEAT_ORDER.map((provider) => {
    const seat = seatFor(provider);
    const [x, , z] = seat.position;
    // Центр «парта + стул»
    return {
      x: x - 0.3 * Math.sin(seat.rotationY),
      z: z - 0.3 * Math.cos(seat.rotationY),
      r: 0.85,
    };
  });
  return [...desks, ...ROOM_OBSTACLES];
}

function lookAngles(position: THREE.Vector3, target: THREE.Vector3) {
  const dir = target.clone().sub(position);
  const yaw = Math.atan2(-dir.x, -dir.z);
  const pitch = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
  return { yaw, pitch };
}

function shortestAngle(from: number, to: number) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d;
}

/**
 * Камера от первого лица: зритель — преподаватель, который ходит по классу.
 * - мышь/палец: перетаскивание — оглядеться;
 * - колесо, два пальца на тачпаде, щипок — шаг вперед/назад, жест вбок — шаг в сторону;
 * - WASD/стрелки — ходьба (стрелки влево/вправо — поворот), Shift — быстрее;
 * - на телефоне: джойстик для ходьбы, один палец — оглядеться, два пальца — идти;
 * - выбор агента — плавно подходим к его парте.
 */
export default function CameraRig({
  shot,
  shotKey,
}: {
  /** Куда подойти; null — остаться на месте */
  shot: CameraShot | null;
  /** Меняется при каждом новом запросе (даже к той же точке) */
  shotKey: number;
}) {
  const size = useThree((state) => state.size);
  const getState = useThree((state) => state.get);

  const view = useRef({
    position: new THREE.Vector3(0, EYE_HEIGHT, 4.6),
    yaw: 0,
    pitch: -0.2,
    /** Шаги от колеса/жестов, которые еще надо пройти (вперед, вбок) */
    pendingForward: 0,
    pendingSide: 0,
    placed: false,
  });
  const flight = useRef<{ position: THREE.Vector3; yaw: number; pitch: number } | null>(null);
  const keys = useRef<Set<string>>(new Set());
  const blockers = useRef(obstacles());

  const aspect = size.width / Math.max(1, size.height);

  // Поле зрения под форму экрана и стартовое место у доски
  useEffect(() => {
    const camera = getState().camera as THREE.PerspectiveCamera;
    camera.fov = aspect < 0.8 ? 70 : aspect < 1.3 ? 62 : 55;
    camera.updateProjectionMatrix();
    const v = view.current;
    if (!v.placed) {
      const start = overviewShot(aspect);
      v.position.set(...start.position);
      const angles = lookAngles(v.position, new THREE.Vector3(...start.target));
      v.yaw = angles.yaw;
      v.pitch = angles.pitch;
      v.placed = true;
    }
  }, [aspect, getState]);

  // Запрос подойти к точке
  useEffect(() => {
    if (!shot) return;
    const position = new THREE.Vector3(...shot.position);
    const angles = lookAngles(position, new THREE.Vector3(...shot.target));
    flight.current = {
      position,
      yaw: shortestAngle(view.current.yaw, angles.yaw),
      pitch: angles.pitch,
    };
  }, [shot, shotKey]);

  // Мышь, тачпад и пальцы на холсте
  useEffect(() => {
    const element = getState().gl.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDistance = 0;
    let pinchCenter = { x: 0, y: 0 };

    const stopFlight = () => {
      flight.current = null;
    };

    const down = (event: PointerEvent) => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      pointerDrag.distance = 0;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
        pinchCenter = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    };

    const move = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      pointerDrag.distance += Math.abs(dx) + Math.abs(dy);
      const v = view.current;

      if (pointers.size === 1) {
        // Оглядеться: тянем «мир» за курсором
        if (pointerDrag.distance < 4) return;
        stopFlight();
        const speed = event.pointerType === 'touch' ? 0.0055 : 0.0038;
        v.yaw += dx * speed;
        v.pitch = THREE.MathUtils.clamp(v.pitch + dy * speed, -PITCH_LIMIT, PITCH_LIMIT);
      } else if (pointers.size === 2) {
        // Два пальца: раздвинуть — шаг вперед, свести — назад, сдвиг — вбок
        stopFlight();
        const [a, b] = [...pointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinchDistance > 0) {
          v.pendingForward += (distance - pinchDistance) * 0.012;
          v.pendingSide -= (center.x - pinchCenter.x) * 0.006;
        }
        pinchDistance = distance;
        pinchCenter = center;
      }
    };

    const up = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinchDistance = 0;
    };

    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      stopFlight();
      const v = view.current;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      if (event.ctrlKey) {
        // Щипок на тачпаде
        v.pendingForward -= event.deltaY * unit * 0.02;
        return;
      }
      v.pendingForward -= event.deltaY * unit * 0.0045;
      v.pendingSide += event.deltaX * unit * 0.0045;
    };

    element.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      element.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      element.removeEventListener('wheel', wheel);
    };
  }, [getState]);

  // Клавиатура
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
      if (MOVE_KEYS.includes(event.code)) {
        keys.current.add(event.code);
        if (!event.code.startsWith('Shift')) flight.current = null;
        if (event.code.startsWith('Arrow')) event.preventDefault();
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
    step: new THREE.Vector3(),
  });

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const v = view.current;
    const camera = state.camera;
    const { forward, right, step } = vectors.current;

    // Подход к выбранной точке
    const f = flight.current;
    if (f) {
      const k = 1 - Math.exp(-delta * 2.8);
      v.position.lerp(f.position, k);
      v.yaw += (f.yaw - v.yaw) * k;
      v.pitch += (f.pitch - v.pitch) * k;
      if (v.position.distanceTo(f.position) < 0.01 && Math.abs(f.yaw - v.yaw) < 0.002) flight.current = null;
    }

    // Направления по взгляду (без наклона головы)
    forward.set(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));
    right.set(-forward.z, 0, forward.x);

    const pressed = keys.current;
    let moveForward = 0;
    let moveSide = 0;
    if (pressed.has('KeyW') || pressed.has('ArrowUp')) moveForward += 1;
    if (pressed.has('KeyS') || pressed.has('ArrowDown')) moveForward -= 1;
    if (pressed.has('KeyD')) moveSide += 1;
    if (pressed.has('KeyA')) moveSide -= 1;
    if (pressed.has('ArrowLeft')) v.yaw += TURN_SPEED * delta;
    if (pressed.has('ArrowRight')) v.yaw -= TURN_SPEED * delta;
    if (walkInput.active) {
      moveForward += walkInput.y;
      moveSide += walkInput.x;
      flight.current = null;
    }

    step.set(0, 0, 0);
    if (moveForward !== 0 || moveSide !== 0) {
      const run = pressed.has('ShiftLeft') || pressed.has('ShiftRight') ? RUN_FACTOR : 1;
      const len = Math.max(1, Math.hypot(moveForward, moveSide));
      step
        .addScaledVector(forward, moveForward / len)
        .addScaledVector(right, moveSide / len)
        .multiplyScalar(WALK_SPEED * run * delta);
    }
    // Шаги от колеса и жестов проходим плавно
    const take = 1 - Math.exp(-delta * 7);
    const stepForward = v.pendingForward * take;
    const stepSide = v.pendingSide * take;
    v.pendingForward -= stepForward;
    v.pendingSide -= stepSide;
    step.addScaledVector(forward, stepForward).addScaledVector(right, stepSide);
    v.position.add(step);

    // Не проходим сквозь парты и мебель
    for (const block of blockers.current) {
      const dx = v.position.x - block.x;
      const dz = v.position.z - block.z;
      const min = block.r + BODY_RADIUS;
      const dist = Math.hypot(dx, dz);
      if (dist < min && dist > 1e-4) {
        v.position.x = block.x + (dx / dist) * min;
        v.position.z = block.z + (dz / dist) * min;
      }
    }
    // И не выходим из класса
    const margin = 0.45;
    v.position.x = THREE.MathUtils.clamp(v.position.x, -ROOM.halfWidth + margin, ROOM.halfWidth - margin);
    v.position.z = THREE.MathUtils.clamp(v.position.z, ROOM.back + margin, ROOM.front - margin);
    v.position.y = EYE_HEIGHT;

    // Легкое покачивание при ходьбе
    const walking = step.lengthSq() > 1e-7;
    const bob = walking ? Math.sin(state.clock.elapsedTime * 9) * 0.012 : 0;

    camera.position.set(v.position.x, v.position.y + bob, v.position.z);
    camera.rotation.set(v.pitch, v.yaw, 0, 'YXZ');
  });

  return null;
}
