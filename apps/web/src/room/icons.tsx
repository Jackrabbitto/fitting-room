/* The few drawn signs, on a 24-pixel grid, in the ink of whatever they stand in. */

const LINE = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

export const Camera = () => (
  <svg {...LINE}>
    <path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h2L9 3.8h6L16.5 6h2A2.5 2.5 0 0 1 21 8.5V17a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17Z" />
    <circle cx="12" cy="12.6" r="3.7" />
  </svg>
);

export const Send = () => (
  <svg {...LINE}>
    <path d="M12 15V3.5M7.5 7.5 12 3l4.5 4.5M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" />
  </svg>
);

/** A little arrow head: to the right, or turned by the stylesheet. */
export const Chevron = () => (
  <svg {...LINE}>
    <path d="m9.5 6 6 6-6 6" />
  </svg>
);

export const Close = () => (
  <svg {...LINE}>
    <path d="m6 6 12 12M18 6 6 18" />
  </svg>
);
