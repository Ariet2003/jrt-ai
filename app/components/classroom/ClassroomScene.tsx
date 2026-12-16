'use client';

import { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { AdaptiveDpr, Environment, Lightformer, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import Room from './Room';
import Agent from './Agent';
import CameraRig, { type CameraShot } from './CameraRig';
import { pointerDrag } from './walkInput';
import { AgentLabels, LabelTracker } from './labels';
import type { AgentVisual, BoardInfo } from './types';
import type { LeaderboardInfo } from './leaderboard';

export interface ClassroomSceneProps {
  board: BoardInfo;
  leaderboard: LeaderboardInfo;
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
  const { board, leaderboard, agents, selected, onSelect, shot, shotKey } = props;
  const [quality, setQuality] = useState<'high' | 'low'>('high');

  const names = Object.fromEntries(agents.map((agent) => [agent.provider, agent.name]));

  return (
    <>
    <Canvas
      shadows={quality === 'high'}
      dpr={[1, quality === 'high' ? 1.75 : 1.1]}
      camera={{ fov: 55, near: 0.05, far: 60, position: [0, 1.28, 4.6] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
      }}
      // Жесты обрабатывает камера, браузер не прокручивает страницу
      style={{ touchAction: 'none' }}
      onPointerMissed={() => {
        // Отпустили кнопку после осмотра класса — выбор не сбрасываем
        if (pointerDrag.distance <= 6) onSelect(null);
      }}
    >
      <PerformanceMonitor onDecline={() => setQuality('low')} />
      <AdaptiveDpr pixelated={false} />

      <color attach="background" args={['#efe2cb']} />
      <fog attach="fog" args={['#efe2cb', 14, 26]} />

      {/* Мягкий теплый свет: небо из окон и отраженный от деревянного пола */}
      <hemisphereLight args={['#fff3df', '#94704f', 0.8]} />
      <ambientLight intensity={0.12} color="#ffe8cc" />
      {/* Солнце через окна справа */}
      <directionalLight
        position={[12, 7.5, 1.5]}
        intensity={1.5}
        color="#ffe1b3"
        castShadow={quality === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />
      {/* Заполняющий свет со стороны преподавателя, чтобы лица не были в тени */}
      <directionalLight position={[-3, 4, 9]} intensity={0.4} color="#fff0dd" />

      <Suspense fallback={null}>
        <StudioEnvironment />
        <Room board={board} leaderboard={leaderboard} names={names} />
        {agents.map((agent) => (
          <Agent
            key={agent.provider}
            agent={agent}
            selected={selected === agent.provider}
            onSelect={onSelect}
          />
        ))}
      </Suspense>

      <CameraRig shot={shot} shotKey={shotKey} />
      <LabelTracker />
    </Canvas>
    {/* Подписи над агентами: обычные элементы страницы поверх 3D */}
    <AgentLabels agents={agents} />
    </>
  );
}
