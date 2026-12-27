import { useEffect, useRef, type RefObject } from 'react';
import { gsap, isFinePointer, prefersReducedMotion } from './gsapSetup';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function computeMagneticOffset(
  dx: number,
  dy: number,
  strength = 0.25,
  maxPx = 6,
): { x: number; y: number } {
  return {
    x: clamp(dx * strength, -maxPx, maxPx),
    y: clamp(dy * strength, -maxPx, maxPx),
  };
}

export function computeVelocityTilt(
  vx: number,
  vy: number,
  maxDeg = 4,
): { rotateX: number; rotateY: number } {
  return {
    rotateX: clamp(-vy * 3.2, -maxDeg, maxDeg),
    rotateY: clamp(vx * 3.2, -maxDeg, maxDeg),
  };
}

export function computeOriginFromRect(
  triggerRect: { left: number; width: number },
  menuLeft: number,
  menuWidth: number,
): string {
  const maxOrigin = Math.max(16, menuWidth - 16);
  const x = clamp(triggerRect.left + triggerRect.width / 2 - menuLeft, 16, maxOrigin);
  return `${Math.round(x)}px top`;
}

export function attachMagnetic(
  el: HTMLElement,
  opts?: { strength?: number; maxPx?: number },
): () => void {
  if (prefersReducedMotion() || !isFinePointer()) return () => {};
  const strength = opts?.strength ?? 0.25;
  const maxPx = opts?.maxPx ?? 6;
  const xTo = gsap.quickTo(el, 'x', { duration: 0.26, ease: 'power3.out' });
  const yTo = gsap.quickTo(el, 'y', { duration: 0.26, ease: 'power3.out' });

  const onPointerMove = (e: PointerEvent): void => {
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const { x, y } = computeMagneticOffset(dx, dy, strength, maxPx);
    xTo(x);
    yTo(y);
  };

  const reset = (): void => {
    gsap.to(el, {
      x: 0,
      y: 0,
      duration: 0.44,
      ease: 'elastic.out(1, 0.45)',
      overwrite: 'auto',
    });
  };

  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerleave', reset);
  el.addEventListener('pointercancel', reset);

  return () => {
    el.removeEventListener('pointermove', onPointerMove);
    el.removeEventListener('pointerleave', reset);
    el.removeEventListener('pointercancel', reset);
    gsap.killTweensOf(el, 'x,y');
    gsap.set(el, { clearProps: 'transform' });
  };
}

export function useMagneticRef<T extends HTMLElement>(opts?: {
  strength?: number;
  maxPx?: number;
}): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const strength = opts?.strength;
  const maxPx = opts?.maxPx;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachMagnetic(el, { strength, maxPx });
  }, [strength, maxPx]);

  return ref;
}

export function attachVelocityTilt(
  el: HTMLElement,
  opts?: { maxDeg?: number; perspective?: number },
): () => void {
  if (prefersReducedMotion() || !isFinePointer()) return () => {};
  const maxDeg = opts?.maxDeg ?? 4;
  const perspective = opts?.perspective ?? 900;

  gsap.set(el, { transformPerspective: perspective });
  const rotXTo = gsap.quickTo(el, 'rotateX', { duration: 0.28, ease: 'power3.out' });
  const rotYTo = gsap.quickTo(el, 'rotateY', { duration: 0.28, ease: 'power3.out' });

  let lastX = 0;
  let lastY = 0;
  let lastTime = 0;
  let settleTimer: number | null = null;

  const clearSettle = (): void => {
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer);
      settleTimer = null;
    }
  };

  const reset = (): void => {
    clearSettle();
    lastTime = 0;
    gsap.to(el, {
      rotateX: 0,
      rotateY: 0,
      duration: 0.42,
      ease: 'power3.out',
      overwrite: 'auto',
    });
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (e.buttons !== 0) return;
    if (lastTime === 0) {
      lastX = e.clientX;
      lastY = e.clientY;
      lastTime = e.timeStamp;
      return;
    }
    const dt = Math.max(8, e.timeStamp - lastTime);
    const vx = (e.clientX - lastX) / dt;
    const vy = (e.clientY - lastY) / dt;
    lastX = e.clientX;
    lastY = e.clientY;
    lastTime = e.timeStamp;

    const { rotateX, rotateY } = computeVelocityTilt(vx, vy, maxDeg);
    rotXTo(rotateX);
    rotYTo(rotateY);

    clearSettle();
    settleTimer = window.setTimeout(reset, 90);
  };

  el.addEventListener('pointermove', onPointerMove);
  el.addEventListener('pointerleave', reset);
  el.addEventListener('pointercancel', reset);

  return () => {
    clearSettle();
    el.removeEventListener('pointermove', onPointerMove);
    el.removeEventListener('pointerleave', reset);
    el.removeEventListener('pointercancel', reset);
    gsap.killTweensOf(el, 'rotateX,rotateY');
    gsap.set(el, { clearProps: 'transform,transformPerspective' });
  };
}

export function useVelocityTiltRef<T extends HTMLElement>(opts?: {
  maxDeg?: number;
  perspective?: number;
}): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const maxDeg = opts?.maxDeg;
  const perspective = opts?.perspective;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return attachVelocityTilt(el, { maxDeg, perspective });
  }, [maxDeg, perspective]);

  return ref;
}
