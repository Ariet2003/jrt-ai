'use client';

import { RoundedBox } from '@react-three/drei';

// ============================================================
// Мелкие детали класса: батареи под окнами, цветы на подоконниках,
// книги и пеналы на партах, рюкзаки у стульев, розетки, урна,
// датчики дыма на потолке. Всё простыми формами, без файлов.
// ============================================================

type Vec3 = [number, number, number];

/** Чугунная батарея: ряд секций, трубы уходят в пол */
export function Radiator({ position, width = 1.0 }: { position: Vec3; width?: number }) {
  const sections = Math.round(width / 0.08);
  const height = 0.5;
  return (
    <group position={position}>
      {Array.from({ length: sections }, (_, i) => (
        <RoundedBox
          key={i}
          args={[0.08, height, 0.065]}
          radius={0.02}
          smoothness={2}
          position={[0, 0, -width / 2 + 0.04 + i * (width / sections)]}
          castShadow
        >
          <meshStandardMaterial color="#f1efe9" roughness={0.45} metalness={0.15} />
        </RoundedBox>
      ))}
      {/* Трубы */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0.02, -height / 2 - 0.08, side * (width / 2 + 0.03)]}>
          <cylinderGeometry args={[0.014, 0.014, 0.2, 10]} />
          <meshStandardMaterial color="#e6e3dc" roughness={0.4} metalness={0.3} />
        </mesh>
      ))}
      {/* Кронштейны и вентиль */}
      <mesh position={[0, height / 2 + 0.02, width / 2 + 0.04]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.022, 0.022, 0.06, 12]} />
        <meshStandardMaterial color="#c8ccd2" roughness={0.3} metalness={0.8} />
      </mesh>
    </group>
  );
}

/** Маленький горшок с суккулентом или цветком для подоконника */
export function SillPlant({ position, kind = 0 }: { position: Vec3; kind?: number }) {
  const pot = ['#c8693f', '#e9e4da', '#3f6f8c'][kind % 3];
  return (
    <group position={position}>
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.045, 0.1, 16]} />
        <meshStandardMaterial color={pot} roughness={0.7} />
      </mesh>
      {kind % 3 === 1 ? (
        // Кактус
        <group position={[0, 0.1, 0]}>
          <mesh position={[0, 0.08, 0]} castShadow>
            <capsuleGeometry args={[0.03, 0.1, 4, 10]} />
            <meshStandardMaterial color="#4f8a46" roughness={0.8} />
          </mesh>
          <mesh position={[0.035, 0.09, 0]} rotation-z={-0.6}>
            <capsuleGeometry args={[0.016, 0.04, 4, 8]} />
            <meshStandardMaterial color="#4f8a46" roughness={0.8} />
          </mesh>
        </group>
      ) : (
        // Розетка листьев (суккулент) с цветком
        <group position={[0, 0.1, 0]}>
          {Array.from({ length: 7 }, (_, i) => {
            const a = (i / 7) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.03, 0.02, Math.sin(a) * 0.03]} rotation={[Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7]} castShadow>
                <sphereGeometry args={[0.03, 10, 8]} />
                <meshStandardMaterial color="#6f9f62" roughness={0.6} />
              </mesh>
            );
          })}
          {kind % 3 === 2 && (
            <mesh position={[0, 0.08, 0]}>
              <sphereGeometry args={[0.022, 10, 8]} />
              <meshStandardMaterial color="#e8875f" roughness={0.7} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}

/** Вещи на парте: учебник, тетрадь, пенал и карандаш. y — верх столешницы */
export function DeskItems({ top, variant }: { top: number; variant: number }) {
  const book = ['#1f4e79', '#8e2c1f', '#2f6b4f', '#5a3d7a'][variant % 4];
  const pencilCase = ['#e0a63a', '#3f7f8c', '#c94f7c', '#4a4f59'][variant % 4];
  return (
    <group>
      {/* Учебник и тетрадь стопкой у левого края */}
      <group position={[-0.47, top, -0.08]} rotation-y={0.18 - variant * 0.07}>
        <mesh position={[0, 0.018, 0]} castShadow>
          <boxGeometry args={[0.2, 0.036, 0.27]} />
          <meshStandardMaterial color={book} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.0365, 0]}>
          <boxGeometry args={[0.19, 0.002, 0.26]} />
          <meshStandardMaterial color="#f4f1ea" roughness={0.9} />
        </mesh>
        <mesh position={[0.01, 0.043, 0.01]} rotation-y={-0.1} castShadow>
          <boxGeometry args={[0.17, 0.01, 0.23]} />
          <meshStandardMaterial color="#e5ddc8" roughness={0.9} />
        </mesh>
      </group>
      {/* Пенал */}
      <group position={[0.48, top + 0.025, -0.12]} rotation-y={-0.3 + variant * 0.1}>
        <RoundedBox args={[0.07, 0.05, 0.22]} radius={0.022} smoothness={3} castShadow>
          <meshStandardMaterial color={pencilCase} roughness={0.75} />
        </RoundedBox>
      </group>
      {/* Карандаш */}
      <mesh position={[0.4, top + 0.006, 0.12]} rotation={[0, 0.9 + variant * 0.2, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.005, 0.005, 0.17, 6]} />
        <meshStandardMaterial color="#f2c230" roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Рюкзак, прислоненный к стулу */
export function Backpack({ position, color, rotationY = 0 }: { position: Vec3; color: string; rotationY?: number }) {
  return (
    <group position={position} rotation={[-0.18, rotationY, 0]}>
      <RoundedBox args={[0.28, 0.36, 0.16]} radius={0.06} smoothness={3} position={[0, 0.18, 0]} castShadow>
        <meshStandardMaterial color={color} roughness={0.85} />
      </RoundedBox>
      <RoundedBox args={[0.2, 0.13, 0.05]} radius={0.025} smoothness={2} position={[0, 0.12, 0.09]} castShadow>
        <meshStandardMaterial color={color} roughness={0.85} />
      </RoundedBox>
      <mesh position={[0, 0.37, -0.02]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.04, 0.008, 6, 14, Math.PI]} />
        <meshStandardMaterial color="#2a2a2a" roughness={0.8} />
      </mesh>
    </group>
  );
}

/** Двойная розетка на стене (нормаль стены — +z группы) */
export function Socket({ position, rotationY = 0 }: { position: Vec3; rotationY?: number }) {
  return (
    <group position={position} rotation-y={rotationY}>
      <RoundedBox args={[0.15, 0.08, 0.015]} radius={0.008} smoothness={2}>
        <meshStandardMaterial color="#f7f5f0" roughness={0.4} />
      </RoundedBox>
      {[-0.035, 0.035].map((x) => (
        <mesh key={x} position={[x, 0, 0.009]}>
          <circleGeometry args={[0.022, 18]} />
          <meshStandardMaterial color="#e9e6df" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/** Урна для бумаги */
export function Bin({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.17, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.11, 0.34, 20, 1, true]} />
        <meshStandardMaterial color="#3f6f8c" roughness={0.6} side={2} />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.11, 20]} />
        <meshStandardMaterial color="#2f5670" roughness={0.6} />
      </mesh>
      {/* Скомканная бумага */}
      <mesh position={[0.02, 0.06, 0.01]}>
        <icosahedronGeometry args={[0.045, 0]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.95} flatShading />
      </mesh>
    </group>
  );
}

/** Датчик дыма на потолке */
export function SmokeDetector({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[0, -0.02, 0]}>
        <cylinderGeometry args={[0.06, 0.065, 0.04, 20]} />
        <meshStandardMaterial color="#f7f5f0" roughness={0.5} />
      </mesh>
      <mesh position={[0.03, -0.041, 0]}>
        <sphereGeometry args={[0.005, 8, 6]} />
        <meshBasicMaterial color="#38d26a" />
      </mesh>
    </group>
  );
}
