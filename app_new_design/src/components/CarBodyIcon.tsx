import { useId } from 'react';
import type { BodyType } from '../types';

interface Shape {
  /** Solid lower body. */
  body: string;
  /** Roof line and pillars, drawn as one thick rounded stroke. */
  cabin: string;
  /** Wheel centres on the x axis: front, rear. */
  wheels: [number, number];
  /** Where the two slits start, and the rear edge they run out of. */
  slits: [number, number, number];
}

const SHAPES: Record<BodyType, Shape> = {
  sedan: {
    body: 'M5 37V31Q5 26 11 25L35 21H100Q115 22 115 28V37Q115 40 112 40H8Q5 40 5 37Z',
    cabin: 'M35 22.5L48 11.5Q51 9 55 9H74Q78 9 81 11L98 22.5M65 9V22',
    wheels: [27, 91],
    slits: [27, 32.5, 48],
  },
  suv: {
    body: 'M5 36V25Q5 21 10 20L30 18H108Q115 18 115 24V36Q115 39 112 39H8Q5 39 5 36Z',
    cabin: 'M29 19.5L38 10Q40 8 44 8H101Q105 8 106.5 11L111 19.5M59 8V19M85 8V19M48 2.5H96',
    wheels: [27, 92],
    slits: [24.5, 30.5, 48],
  },
  pickup: {
    body: 'M5 36V26Q5 22 10 21L28 19H115V36Q115 39 112 39H8Q5 39 5 36Z',
    cabin: 'M27 20.5L37 9.5Q39 7 43 7H62Q66 7 66 11V20.5M48 7V20',
    wheels: [27, 93],
    slits: [25.5, 31.5, 72],
  },
  van: {
    body: 'M5 36V27Q5 23 8 21L10 19H115V36Q115 39 112 39H8Q5 39 5 36Z',
    cabin: 'M10 20.5L22 7.5Q24.5 5 29 5H107Q113 5 113 11V20.5M41 5V20M77 5V20',
    wheels: [26, 94],
    slits: [25.5, 31.5, 48],
  },
  hatchback: {
    body: 'M13 37V30Q13 25 19 24L38 20H102Q107 21 107 27V37Q107 40 104 40H16Q13 40 13 37Z',
    cabin: 'M38 21.5L50 10.5Q53 8 57 8H88Q92 8 94 11L101 21.5M70 8V21',
    wheels: [33, 87],
    slits: [26, 32, 52],
  },
  coupe: {
    body: 'M5 37V33Q5 28 11 27L40 23H98L112 20.5Q115 20.5 115 24V37Q115 40 112 40H8Q5 40 5 37Z',
    cabin: 'M41 24.5L55 14.5Q59 12 64 12Q82 12 100 24',
    wheels: [27, 92],
    slits: [28.5, 33.5, 50],
  },
};

/**
 * Side view of a car body type, built like the car in the CARNA symbol: solid body, thick rounded
 * roof line, slits running out at the rear, ring wheels, facing left. One colour (`currentColor`).
 */
export default function CarBodyIcon({ type, className }: { type: BodyType; className?: string }) {
  const { body, cabin, wheels, slits: [top, bottom, from] } = SHAPES[type];
  const maskId = useId();
  return (
    <svg viewBox="0 0 120 50" className={className} fill="none" aria-hidden="true" data-body-icon={type}>
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="50">
        <rect width="120" height="50" fill="#fff" />
        <path d={`M${from} ${top}H122M${from + 8} ${bottom}H122`} stroke="#000" strokeWidth="2.5" strokeLinecap="round" />
        {wheels.map(x => <circle key={x} cx={x} cy="39.5" r="12" fill="#000" />)}
      </mask>
      <path d={body} fill="currentColor" mask={`url(#${maskId})`} />
      <path d={cabin} stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {wheels.map(x => <circle key={x} cx={x} cy="39.5" r="6.75" stroke="currentColor" strokeWidth="4.5" />)}
    </svg>
  );
}
