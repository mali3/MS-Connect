import React, { useId } from 'react';

interface LogoProps {
  /** Tailwind sizing classes. Defaults to a 36px square. */
  className?: string;
}

/**
 * The Connect MS mark: a care cross knocked out of a map pin on a warm tile.
 *
 * Geometry is identical to public/favicon.svg, so the in-app logo and the
 * browser-tab icon are the same shape. Gradient and mask ids are per-instance
 * because the header, mobile drawer and footer all render this at once.
 */
const Logo: React.FC<LogoProps> = ({ className = 'h-9 w-9' }) => {
  const uid = useId().replace(/:/g, '');
  const tileId = `cms-tile-${uid}`;
  const pinId = `cms-pin-${uid}`;

  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={tileId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f97316" />
          <stop offset="1" stopColor="#c2410c" />
        </linearGradient>
        <mask id={pinId}>
          <rect width="64" height="64" fill="black" />
          <circle cx="32" cy="26.25" r="13.125" fill="white" />
          <path d="M20.7 32.4 L43.3 32.4 L32 55 Z" fill="white" />
          <rect x="26.0625" y="24.125" width="11.875" height="4.25" rx="1.1" fill="black" />
          <rect x="29.875" y="20.3125" width="4.25" height="11.875" rx="1.1" fill="black" />
        </mask>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${tileId})`} />
      <rect width="64" height="64" fill="#ffffff" mask={`url(#${pinId})`} />
    </svg>
  );
};

export default Logo;
