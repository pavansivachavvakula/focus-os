import { useEffect, useRef, useState, type JSX } from 'react';
import { gsap, prefersReducedMotion } from '../lib/gsapSetup';

export function AnimatedNumber(props: {
  value: number;
  suffix?: string;
  className?: string;
}): JSX.Element {
  const { value, suffix = '', className = '' } = props;
  const [display, setDisplay] = useState<number>(value);
  const trackerRef = useRef<{ val: number }>({ val: value });

  useEffect(() => {
    if (trackerRef.current.val === value) return;
    if (prefersReducedMotion()) {
      trackerRef.current.val = value;
      setDisplay(value);
      return;
    }
    const tween = gsap.to(trackerRef.current, {
      val: value,
      duration: 0.4,
      ease: 'power3.out',
      overwrite: 'auto',
      onUpdate: () => setDisplay(Math.round(trackerRef.current.val)),
      onComplete: () => setDisplay(value),
    });
    return () => {
      tween.kill();
    };
  }, [value]);

  return (
    <span className={`font-mono-tabular ${className}`}>
      {display}
      {suffix}
    </span>
  );
}
