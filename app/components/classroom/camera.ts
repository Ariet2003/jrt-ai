// Ракурсы камеры. Без three.js, чтобы ими мог пользоваться и HUD.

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
