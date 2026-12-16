import * as THREE from 'three';

/**
 * Человекоподобная риггованная модель X Bot (Mixamo), см. public/models/README.md.
 * Скелет стандартный (mixamorig), в исходной позе T все локальные повороты нулевые,
 * поэтому позу сидя задаем поворотами костей, подобранными численно.
 */
export const AVATAR_URL = '/models/agent-xbot.glb';

/** Масштаб: модель ростом 1.8 м → ученик ~1.3 м под размер парт в классе */
export const STUDENT_SCALE = 0.72;

/**
 * Посадка за партой (метры, в системе места ученика: парта в начале координат,
 * ученик смотрит на +z).
 */
export const SEATING = {
  /** Где стоит начало координат модели */
  modelZ: -0.58,
  chairZ: -0.42,
  /** Верх сиденья = низ таза в позе сидя */
  seatTop: 0.285,
  deskTop: 0.53,
} as const;

/** Высота таза в позе сидя, в единицах скелета (сантиметры) */
export const SEATED_HIPS_Y = 57.64;

type Quat = readonly [number, number, number, number];

/** Ноги, спина, шея, голова: поза сидя (локальные кватернионы) */
export const SIT_POSE: Record<string, Quat> = {
  LeftUpLeg: [-0.7176, 0.0003, 0.043, 0.6952],
  LeftLeg: [0.6274, 0.0021, -0.032, 0.7781],
  LeftFoot: [-0.051, -0.0073, -0.0059, 0.9987],
  RightUpLeg: [-0.7176, -0.0003, -0.043, 0.6952],
  RightLeg: [0.6273, -0.0021, 0.032, 0.7781],
  RightFoot: [-0.051, 0.0073, 0.0059, 0.9987],
  Spine: [0.05, 0, 0, 0.9988],
  Spine1: [0.03, 0, 0, 0.9996],
  Spine2: [0.02, 0, 0, 0.9998],
  Neck: [0.05, 0, 0, 0.9988],
  Head: [0.1098, 0, 0, 0.994],
};

/** Руки лежат на парте, кисти на бланке ответов */
export const DESK_ARMS: Record<string, Quat> = {
  LeftArm: [0, -0.495, -0.2265, 0.8389],
  LeftForeArm: [0, -0.4363, 0.0646, 0.8975],
  LeftHand: [0, 0.05, 0.0378, 0.998],
  RightArm: [0, 0.495, 0.2265, 0.8389],
  RightForeArm: [0, 0.4363, -0.0646, 0.8975],
  RightHand: [0, -0.05, -0.0378, 0.998],
};

/** Поднятая правая рука (лучший результат по предмету) */
export const RAISED_ARM: Record<string, Quat> = {
  RightArm: [-0.3995, 0.2852, -0.5465, 0.6785],
  RightForeArm: [-0.0289, 0.0705, -0.0698, 0.9947],
  RightHand: [0.0027, -0.0027, -0.0556, 0.9984],
};

/** Зеркальная копия поворота кости: правая рука → левая */
function mirror(q: Quat): Quat {
  return [q[0], -q[1], -q[2], q[3]];
}

// ------------------------------------------------------------
// Реакции на ответ. Повороты подобраны по скелету модели (IK по
// точкам: кисть над плечами, пальцы на макушке, ладонь на лбу).
// ------------------------------------------------------------

const JOY_RIGHT: Record<string, Quat> = {
  RightArm: [-0.0018, 0.0696, -0.4928, 0.8674],
  RightForeArm: [-0.0001, -0.031, -0.1493, 0.9883],
  RightHand: [0, -0.0047, -0.0114, 0.9999],
};

/** Радость: обе руки вверх буквой V */
export const JOY_ARMS: Record<string, Quat> = {
  ...JOY_RIGHT,
  LeftArm: mirror(JOY_RIGHT.RightArm),
  LeftForeArm: mirror(JOY_RIGHT.RightForeArm),
  LeftHand: mirror(JOY_RIGHT.RightHand),
};

/** Раздумье над трудным вопросом: правая рука чешет макушку */
export const SCRATCH_ARM: Record<string, Quat> = {
  RightArm: [0.0022, 0.1635, -0.2266, 0.9602],
  RightForeArm: [0.0002, 0.0223, -0.8518, 0.5235],
  RightHand: [0.0118, 0.4658, 0.0175, 0.8846],
};

/** Разочарование: левая ладонь на лоб (поза рассчитана вместе с SLUMP_BEND) */
export const FACEPALM_ARM: Record<string, Quat> = {
  LeftArm: [0.0028, -0.5825, -0.1961, 0.7888],
  LeftForeArm: [0.0008, -0.5295, 0.541, 0.6534],
  LeftHand: [0.0408, -0.474, -0.0568, 0.8778],
};

/** Сутулится и опускает голову: наклон вперед (рад) поверх позы сидя */
export const SLUMP_BEND: Record<string, number> = {
  Spine1: 0.12,
  Spine2: 0.1,
  Neck: 0.18,
  Head: 0.22,
};

export function bone(root: THREE.Object3D, name: string): THREE.Object3D | undefined {
  return root.getObjectByName(`mixamorig${name}`) ?? undefined;
}

/** Аддитивный клип только для указанных костей (повороты), поверх позы сидя */
export function additiveClip(
  clips: THREE.AnimationClip[],
  name: string,
  bones: string[]
): THREE.AnimationClip {
  const source = clips.find((clip) => clip.name === name);
  if (!source) throw new Error(`Нет анимации ${name} в модели агента`);
  const keep = new Set(bones.map((b) => `mixamorig${b}.quaternion`));
  const result = source.clone();
  result.tracks = result.tracks.filter((track) => keep.has(track.name));
  THREE.AnimationUtils.makeClipAdditive(result);
  return result;
}

export interface AvatarPaint {
  /** Корпус: цвет агента */
  body: string;
  /** Суставы и кисти */
  joints: string;
}

/**
 * Собственные материалы для каждого экземпляра: гладкий лак на корпусе,
 * матовые суставы. Подсветка при ответе не задевает соседей.
 */
export function paintAvatar(root: THREE.Object3D, paint: AvatarPaint) {
  const body = new THREE.MeshPhysicalMaterial({
    color: paint.body,
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
    sheen: 0.3,
    sheenColor: new THREE.Color('#ffffff'),
  });
  const joints = new THREE.MeshStandardMaterial({ color: paint.joints, roughness: 0.55, metalness: 0.25 });
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Кости двигают меши, а исходные рамки остаются в позе T — не отсекаем по ним
    mesh.frustumCulled = false;
    const original = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    mesh.material = original?.name.includes('Joints') ? joints : body;
  });
  return { body, joints };
}

/** Ставит позу сидя и руки на парту */
export function applySeatedPose(root: THREE.Object3D) {
  const hips = bone(root, 'Hips');
  if (hips) hips.position.y = SEATED_HIPS_Y;
  for (const [name, q] of Object.entries({ ...SIT_POSE, ...DESK_ARMS })) {
    bone(root, name)?.quaternion.fromArray(q);
  }
}

// ------------------------------------------------------------
// Глаза: у модели X Bot нет лица, ставим глаза на кость головы
// ------------------------------------------------------------

/**
 * Координаты в системе кости головы (сантиметры, модель смотрит в +z).
 * Высота и глубина сняты с сетки модели: поверхность лица на уровне глаз
 * проходит при z ≈ 13 см, глаза чуть утоплены в нее.
 */
const EYE = { x: 3.3, y: 8, z: 12.1, radius: 1.55 };

export interface AvatarEyes {
  /** Группы глаз: scale.y сжимаем при моргании */
  lids: THREE.Object3D[];
  dispose: () => void;
}

export function attachEyes(root: THREE.Object3D): AvatarEyes | null {
  const head = bone(root, 'Head');
  if (!head) return null;

  const sclera = new THREE.SphereGeometry(EYE.radius, 24, 16);
  const iris = new THREE.SphereGeometry(EYE.radius * 0.62, 20, 12);
  const pupil = new THREE.SphereGeometry(EYE.radius * 0.32, 16, 10);
  const glint = new THREE.SphereGeometry(EYE.radius * 0.14, 10, 8);
  const white = new THREE.MeshPhysicalMaterial({ color: '#f6f3ee', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
  const brown = new THREE.MeshStandardMaterial({ color: '#4a2f1d', roughness: 0.35 });
  const black = new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: 0.2 });
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const lids = [-1, 1].map((side) => {
    const eye = new THREE.Group();
    eye.name = side < 0 ? 'eye-right' : 'eye-left';
    eye.position.set(side * EYE.x, EYE.y, EYE.z);
    const ball = new THREE.Mesh(sclera, white);
    const irisMesh = new THREE.Mesh(iris, brown);
    irisMesh.position.z = EYE.radius * 0.62;
    const pupilMesh = new THREE.Mesh(pupil, black);
    pupilMesh.position.z = EYE.radius * 0.95;
    const glintMesh = new THREE.Mesh(glint, shine);
    glintMesh.position.set(EYE.radius * 0.22, EYE.radius * 0.26, EYE.radius * 1.02);
    eye.add(ball, irisMesh, pupilMesh, glintMesh);
    eye.traverse((child) => {
      child.frustumCulled = false;
    });
    head.add(eye);
    return eye;
  });

  return {
    lids,
    dispose: () => {
      lids.forEach((eye) => head.remove(eye));
      [sclera, iris, pupil, glint, white, brown, black, shine].forEach((item) => item.dispose());
    },
  };
}
