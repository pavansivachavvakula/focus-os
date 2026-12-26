import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { CustomEase } from 'gsap/CustomEase';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { Flip } from 'gsap/Flip';
import { Physics2DPlugin } from 'gsap/Physics2DPlugin';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(
  useGSAP,
  CustomEase,
  DrawSVGPlugin,
  Flip,
  Physics2DPlugin,
  ScrambleTextPlugin,
  SplitText
);

CustomEase.create('focusEase', '0.16, 1, 0.3, 1');
CustomEase.create('snapPop', '0.34, 1.56, 0.64, 1');

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isFinePointer(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export {
  gsap,
  useGSAP,
  CustomEase,
  DrawSVGPlugin,
  Flip,
  Physics2DPlugin,
  ScrambleTextPlugin,
  SplitText,
};
