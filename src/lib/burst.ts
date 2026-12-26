import { gsap, prefersReducedMotion } from './gsapSetup';

export interface BurstOptions {
  count?: number;
  colors?: string[];
  spread?: number;
  velocityMin?: number;
  velocityMax?: number;
}

const DEFAULT_COLORS = ['#818CF8', '#A78BFA', '#34D399', '#FBBF24', '#F472B6'];

let overlayEl: HTMLDivElement | null = null;

function getOverlay(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null;
  if (overlayEl && document.body.contains(overlayEl)) return overlayEl;
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.position = 'fixed';
  el.style.inset = '0';
  el.style.pointerEvents = 'none';
  el.style.overflow = 'hidden';
  el.style.zIndex = '60';
  document.body.appendChild(el);
  overlayEl = el;
  return el;
}

export function spawnParticleBurst(
  origin: { x: number; y: number },
  options: BurstOptions = {}
): void {
  if (prefersReducedMotion()) return;
  const container = getOverlay();
  if (!container) return;

  const count = options.count ?? 14;
  const colors = options.colors && options.colors.length > 0 ? options.colors : DEFAULT_COLORS;
  const spread = options.spread ?? 360;
  const velocityMin = options.velocityMin ?? 110;
  const velocityMax = options.velocityMax ?? 270;

  const startAngle = spread >= 360 ? 0 : -90 - spread / 2;

  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement('span');
    const isBar = i % 3 === 0;
    const size = gsap.utils.random(3.5, 6.5);
    const color = colors[i % colors.length] ?? '#818CF8';

    spark.style.position = 'absolute';
    spark.style.left = `${origin.x}px`;
    spark.style.top = `${origin.y}px`;
    spark.style.width = isBar ? `${size * 1.9}px` : `${size}px`;
    spark.style.height = isBar ? `${size * 0.55}px` : `${size}px`;
    spark.style.borderRadius = '9999px';
    spark.style.backgroundColor = color;
    spark.style.boxShadow = `0 0 8px ${color}`;
    spark.style.transform = 'translate(-50%, -50%)';
    spark.style.willChange = 'transform, opacity';
    container.appendChild(spark);

    const angle =
      spread >= 360
        ? (360 / count) * i + gsap.utils.random(-18, 18)
        : startAngle + gsap.utils.random(0, spread);
    const velocity = gsap.utils.random(velocityMin, velocityMax);
    const duration = gsap.utils.random(0.62, 0.95);

    gsap.to(spark, {
      duration,
      physics2D: {
        velocity,
        angle,
        gravity: 420,
        friction: 0.04,
      },
      rotation: gsap.utils.random(-220, 220),
      scale: 0,
      autoAlpha: 0,
      ease: 'power2.out',
      onComplete: () => {
        spark.remove();
      },
    });
  }
}

export function burstFromElement(el: HTMLElement | null, options?: BurstOptions): void {
  if (!el || typeof window === 'undefined') return;
  const rect = el.getBoundingClientRect();
  spawnParticleBurst(
    {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    },
    options
  );
}
