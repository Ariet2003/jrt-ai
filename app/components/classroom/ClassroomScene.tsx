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
        gl.toneMappingExposure = 1.05;
      }}
      onPointerMissed={() => onSelect(null)}
    >
      <PerformanceMonitor onDecline={() => setQuality('low')} />
      <AdaptiveDpr pixelated={false} />

      <color attach="background" args={['#0b0806']} />
      <fog attach="fog" args={['#0b0806', 16, 30]} />

      <hemisphereLight args={['#ffe2bf', '#2a1a10', 0.45]} />
      <ambientLight intensity={0.12} />
      <directionalLight
        position={[3, 7, 6]}
        intensity={1.1}
        color="#ffe0b8"
        castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={6}
        shadow-camera-bottom={-3}
        shadow-bias={-0.0004}
      />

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
