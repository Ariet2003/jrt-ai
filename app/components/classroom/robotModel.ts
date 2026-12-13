import * as THREE from 'three';

/** Готовая риггованная модель робота (CC0, см. public/models/README.md) */
export const ROBOT_URL = '/models/robot-expressive.glb';

/** Масштаб ученика: сидящий робот ~1.45 м */
export const STUDENT_SCALE = 0.4;
/** Голова у исходной модели крупная (мультяшная) — уменьшаем для взрослых пропорций */
export const HEAD_SCALE = 0.76;

/**
 * Посадка за партой (метры, в системе места ученика: парта в начале координат,
 * ученик смотрит на +z).
 */
export const SEATING = {
  /** Где стоит начало координат модели (бедра оказываются над сиденьем) */
  modelZ: -0.4,
  chairZ: -0.72,
  /** Верх сиденья стула = низ бедра в позе Sitting */
  seatTop: 0.3,
  deskTop: 0.56,
} as const;

/**
 * Поправки к позе Sitting, чтобы предплечья лежали на парте (подобраны
 * численно по положению локтя и кисти). Углы Эйлера XYZ, радианы.
 */
export const DESK_ARMS = {
  UpperArmL: [0.352, 0.004, -0.984],
  LowerArmL: [-0.403, 0.116, -0.23],
  UpperArmR: [-0.055, -0.154, 0.769],
  LowerArmR: [-0.119, -0.056, 0.248],
} as const satisfies Record<string, readonly [number, number, number]>;

const LEG_BONES = /^(UpperLeg|LowerLeg|Foot|PoleTarget)/;

function trackNode(track: THREE.KeyframeTrack): string {
  return track.name.split('.')[0];
}

/** Копия клипа без мимики (лицом управляем сами) и, при желании, без ног */
export function cleanClip(clip: THREE.AnimationClip, keepLegs: boolean): THREE.AnimationClip {
  const result = clip.clone();
  result.tracks = result.tracks.filter((track) => {
    if (track.name.includes('morphTargetInfluences')) return false;
    if (!keepLegs && LEG_BONES.test(trackNode(track))) return false;
    return true;
  });
  return result;
}

/** Аддитивный клип верхней части тела поверх позы сидя */
export function upperBodyAdditive(clip: THREE.AnimationClip, nodes: RegExp): THREE.AnimationClip {
  const result = clip.clone();
  result.tracks = result.tracks.filter(
    (track) => !track.name.includes('morphTargetInfluences') && nodes.test(trackNode(track))
  );
  THREE.AnimationUtils.makeClipAdditive(result);
  return result;
}

export function findClip(clips: THREE.AnimationClip[], name: string): THREE.AnimationClip {
  const clip = clips.find((item) => item.name === name);
  if (!clip) throw new Error(`Нет анимации ${name} в модели робота`);
  return clip;
}

export interface RobotPaint {
  /** Основной корпус (в оригинале желтый) */
  body: string;
  /** Лицевая панель и ступни */
  trim: string;
  /** Глаза и визор */
  face: string;
}

/**
 * Переводит клон модели на собственные материалы: у каждого робота свои цвета,
 * а подсветка корпуса при ответе не задевает соседей.
 */
export function paintRobot(root: THREE.Object3D, paint: RobotPaint) {
  const made: Record<string, THREE.MeshStandardMaterial> = {
    Main: new THREE.MeshStandardMaterial({ color: paint.body, roughness: 0.38, metalness: 0.35 }),
    Grey: new THREE.MeshStandardMaterial({ color: paint.trim, roughness: 0.45, metalness: 0.2 }),
    Black: new THREE.MeshStandardMaterial({ color: paint.face, roughness: 0.15, metalness: 0.5 }),
  };
  const morphMeshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Кости двигают меши, а исходные рамки остаются в позе T — не отсекаем по ним
    mesh.frustumCulled = false;
    const original = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const replacement = made[original?.name ?? ''];
    if (replacement) mesh.material = replacement;
    if (mesh.morphTargetDictionary) morphMeshes.push(mesh);
  });
  return { materials: made, morphMeshes };
}

/** Плавно задает мимику: Angry / Surprised / Sad */
export function setExpression(
  meshes: THREE.Mesh[],
  target: Partial<Record<'Angry' | 'Surprised' | 'Sad', number>>,
  delta: number
) {
  for (const mesh of meshes) {
    const dict = mesh.morphTargetDictionary;
    const influences = mesh.morphTargetInfluences;
    if (!dict || !influences) continue;
    for (const key of ['Angry', 'Surprised', 'Sad'] as const) {
      const index = dict[key];
      if (index === undefined) continue;
      influences[index] = THREE.MathUtils.damp(influences[index], target[key] ?? 0, 6, delta);
    }
  }
}
