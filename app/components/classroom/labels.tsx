'use client';

import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { brandFor } from './brand';
import type { AgentVisual } from './types';

// ============================================================
// Подписи над агентами.
//
// Раньше подпись была drei <Html> внутри 3D-сцены: на каждую подпись он
// создает отдельный React-root и в эффекте синхронно размонтирует его.
// В режиме разработки (StrictMode запускает эффекты дважды) это давало
// ошибку «Attempted to synchronously unmount a root while React was
// already rendering», а пересозданный root на том же элементе мог
// остаться пустым — так пропадала подпись над первым агентом.
//
// Теперь подписи — обычные элементы страницы поверх холста, в общем
// дереве React. Сцена только сообщает точку над головой (labelAnchors),
// а LabelTracker раз в кадр двигает элементы (labelNodes) через style.
// ============================================================

/** Точка над головой каждого агента (ставит Agent) */
export const labelAnchors = new Map<string, THREE.Object3D>();
/** DOM-элементы подписей (ставит AgentLabels) */
export const labelNodes = new Map<string, HTMLElement>();

/** Отступы подписи от краев экрана: сверху пульт экзамена, снизу табло */
const EDGE = { side: 70, top: 100, bottom: 230 };

const anchorPos = new THREE.Vector3();
const cameraPos = new THREE.Vector3();
const cameraDir = new THREE.Vector3();
const toAnchor = new THREE.Vector3();

/** Внутри <Canvas>: переводит точки над головами в координаты экрана */
export function LabelTracker() {
  useFrame(({ camera, size }) => {
    camera.getWorldPosition(cameraPos);
    camera.getWorldDirection(cameraDir);
    for (const [provider, node] of labelNodes) {
      const anchor = labelAnchors.get(provider);
      if (!anchor) {
        node.style.visibility = 'hidden';
        continue;
      }
      anchor.getWorldPosition(anchorPos);
      // Агент за спиной преподавателя — подпись прячем
      if (cameraDir.dot(toAnchor.subVectors(anchorPos, cameraPos)) <= 0.05) {
        node.style.visibility = 'hidden';
        continue;
      }
      anchorPos.project(camera);
      const x = ((anchorPos.x + 1) / 2) * size.width;
      const y = ((1 - anchorPos.y) / 2) * size.height;
      // Агент у края кадра — подпись прижимается к краю, а не уходит за него
      const cx = THREE.MathUtils.clamp(x, EDGE.side, Math.max(EDGE.side, size.width - EDGE.side));
      const cy = THREE.MathUtils.clamp(y, EDGE.top, Math.max(EDGE.top + 24, size.height - EDGE.bottom));
      node.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      node.style.visibility = 'visible';
    }
  });
  return null;
}

/** Снаружи <Canvas>: сами подписи, обычный React без отдельных root */
export function AgentLabels({ agents }: { agents: AgentVisual[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {agents.map((agent) => {
        const brand = brandFor(agent.provider);
        const progress = agent.total > 0 ? agent.answered / agent.total : 0;
        return (
          <div
            key={agent.provider}
            ref={(node) => {
              if (!node) return;
              labelNodes.set(agent.provider, node);
              return () => {
                labelNodes.delete(agent.provider);
              };
            }}
            className="absolute left-0 top-0 select-none will-change-transform"
            style={{ visibility: 'hidden' }}
          >
            <div className="flex flex-col items-stretch whitespace-nowrap rounded-full border border-white/15 bg-black/55 px-2.5 py-0.5 text-[12px] font-semibold text-white shadow-lg backdrop-blur-md">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: brand.accent }} />
                {agent.name}
                <span className="font-mono text-white/70">{agent.score} б</span>
                {agent.mood === 'thinking' && agent.currentQuestion !== null && (
                  <span className="text-white/55">№{agent.currentQuestion}</span>
                )}
              </div>
              {agent.total > 0 && (
                <span className="mb-0.5 mt-0.5 block h-0.5 overflow-hidden rounded-full bg-white/15">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${Math.round(progress * 100)}%`, background: brand.accent }}
                  />
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
