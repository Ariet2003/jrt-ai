// Ракурсы камеры. Без three.js, чтобы ими мог пользоваться и HUD.

export interface CameraShot {
  position: [number, number, number];
  target: [number, number, number];
}

/** Высота глаз преподавателя (в масштабе класса: ученики сидя ~0.95 м) */
export const EYE_HEIGHT = 1.28;

/** Место преподавателя у доски, взгляд на класс */
export function overviewShot(aspect: number): CameraShot {
  if (aspect < 0.8) {
    // Вертикальный экран: отходим дальше, чтобы все парты были видны
    return { position: [0, EYE_HEIGHT, 5.6], target: [0, 0.7, -0.4] };
  }
  if (aspect < 1.3) {
    return { position: [0, EYE_HEIGHT, 5.1], target: [0, 0.72, -0.4] };
  }
  return { position: [0, EYE_HEIGHT, 4.6], target: [0, 0.75, -0.4] };
}

/** Подойти к парте агента и посмотреть ему через плечо на бланк */
export function agentShot(seat: { position: [number, number, number]; rotationY: number }): CameraShot {
  const [x, , z] = seat.position;
  const sin = Math.sin(seat.rotationY);
  const cos = Math.cos(seat.rotationY);
  // Точка перед партой (сторона преподавателя), чуть сбоку
  const localX = 0.45;
  const localZ = 1.25;
  return {
    position: [x + localX * cos + localZ * sin, EYE_HEIGHT, z - localX * sin + localZ * cos],
    target: [x, 0.62, z - 0.25 * cos],
  };
}
