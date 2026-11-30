import React from 'react';

interface CosmicLogoProps {
  size?: number;
  className?: string;
}

/**
 * Bespoke geometric Event Horizon brand mark in pure monochrome white.
 */
export function CosmicLogo({ size = 30, className = '' }: CosmicLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Outer gravitational horizon ellipse */}
      <ellipse
        cx="24"
        cy="24"
        rx="21"
        ry="7.5"
        transform="rotate(-24 24 24)"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.85"
      />
      {/* Counter-tilted subtle orbital arc */}
      <ellipse
        cx="24"
        cy="24"
        rx="16"
        ry="16"
        stroke="currentColor"
        strokeWidth="0.8"
        strokeOpacity="0.28"
        strokeDasharray="2 3"
      />
      {/* Singularity black core */}
      <circle cx="24" cy="24" r="6.8" fill="#000000" stroke="currentColor" strokeWidth="1.4" />
      {/* Precision architectural aperture axes */}
      <path
        d="M24 3V11M24 37V45M3 24H11M37 24H45"
        stroke="currentColor"
        strokeWidth="1"
        strokeOpacity="0.55"
        strokeLinecap="round"
      />
      {/* Pinpoint star apex */}
      <circle cx="24" cy="24" r="1.4" fill="currentColor" />
    </svg>
  );
}
