'use client';

import { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import Room from './Room';
import Agent from './Agent';
import Teacher from './Teacher';
import CameraRig, { type CameraShot } from './CameraRig';
import type { AgentVisual, BoardInfo } from './types';

export interface ClassroomSceneProps {
  board: BoardInfo;
  agents: AgentVisual[];
  selected: string | null;
  onSelect: (provider: string | null) => void;
  shot: CameraShot | null;
  shotKey: number;
}

/** Мягкое окружение для бликов на глянцевых корпусах (без загрузки HDR из сети) */
function StudioEnvironment() {
  return (
    <Environment resolution={128} frames={1}>
      <Lightformer form="rect" intensity={1.6} color="#ffd9a8" position={[0, 4, 2]} scale={[8, 2, 1]} />
      <Lightformer form="rect" intensity={0.6} color="#8fb4ff" position={[7, 2, 0]} rotation-y={-Math.PI / 2} scale={[4, 3, 1]} />
      <Lightformer form="ring" intensity={0.8} color="#ffb36b" position={[-5, 3, 3]} scale={2} />
    </Environment>
  );
}

export default function ClassroomScene(props: ClassroomSceneProps) {
  const { board, agents, selected, onSelect, shot, shotKey } = props;
  const [quality, setQuality] = useState<'high' | 'low'>('high');

  const names = Object.fromEntries(agents.map((agent) => [agent.provider, agent.name]));

  return (
    <Canvas
      shadows={quality === 'high'}
      dpr={[1, quality === 'high' ? 1.75 : 1.1]}
      camera={{ fov: 45, near: 0.05, far: 60, position: [0, 2.55, 7] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
      }}
      onPointerMissed={() => onSelect(null)}
    >
      <PerformanceMonitor onDecline={() => setQuality('low')} />
      <AdaptiveDpr pixelated={false} />

      <color attach="background" args={['#d8d2c6']} />
      <fog attach="fog" args={['#d8d2c6', 18, 32]} />

      {/* Мягкий дневной свет: небо из окон и теплый отраженный от пола */}
      <hemisphereLight args={['#f4f1ea', '#8a7056', 0.85]} />
      <ambientLight intensity={0.15} />
      {/* Солнце через окна справа */}
      <directionalLight
        position={[12, 7.5, 1.5]}
        intensity={1.6}
        color="#fff1dc"
        castShadow={quality === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={7}
        shadow-camera-bottom={-6}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />
      {/* Заполняющий свет со стороны преподавателя, чтобы лица не были в тени */}
      <directionalLight position={[-3, 4, 9]} intensity={0.45} color="#e8eeff" />

      <Suspense fallback={null}>
        <StudioEnvironment />
        <Room board={board} names={names} />
        {agents.map((agent) => (
          <Agent
            key={agent.provider}
            agent={agent}
            selected={selected === agent.provider}
            onSelect={onSelect}
          />
        ))}
        <Teacher />
      </Suspense>

      <CameraRig shot={shot} shotKey={shotKey} />
    </Canvas>
  );
}
