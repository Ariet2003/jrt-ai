'use client';

import { useRef, useState } from 'react';
import { walkInput } from './walkInput';

const RADIUS = 44;

/**
 * Экранный джойстик для ходьбы по классу на телефоне и планшете.
 * Показывается только на сенсорных экранах.
 */
export default function TouchJoystick({ className = '' }: { className?: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);

  const update = (clientX: number, clientY: number) => {
    const rect = base.current?.getBoundingClientRect();
    if (!rect) return;
    let x = clientX - (rect.left + rect.width / 2);
    let y = clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(x, y);
    if (length > RADIUS) {
      x = (x / length) * RADIUS;
      y = (y / length) * RADIUS;
    }
    setKnob({ x, y });
    walkInput.x = x / RADIUS;
    walkInput.y = -y / RADIUS;
    walkInput.active = true;
  };

  const release = () => {
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    walkInput.x = 0;
    walkInput.y = 0;
    walkInput.active = false;
  };

  return (
    <div
      ref={base}
      aria-label="Класс боюнча басуу"
      className={`pointer-events-auto hidden h-28 w-28 touch-none select-none items-center justify-center rounded-full border border-white/20 bg-black/35 backdrop-blur-md pointer-coarse:flex ${className}`}
      onPointerDown={(event) => {
        pointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        update(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (pointer.current === event.pointerId) update(event.clientX, event.clientY);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div
        className="h-12 w-12 rounded-full border border-white/40 bg-white/25 shadow-lg"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}
