import React from 'react';
import { AssistantStatus } from '../core/types';

interface UltronCoreVisualProps {
  status: AssistantStatus;
  energyLevel?: number;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  ariaLabel?: string;
}

export const UltronCoreVisual: React.FC<UltronCoreVisualProps> = ({
  status,
  energyLevel = 0,
  size = 'lg',
  onClick,
  ariaLabel = 'ULTRON Voice Core',
}) => {
  const dims = size === 'sm' ? 'w-14 h-14' : size === 'md' ? 'w-32 h-32' : 'w-56 h-56';
  const clampedEnergy = Math.min(1, Math.max(0, energyLevel));

  const ringColor =
    status === 'error'
      ? '#EF4444'
      : status === 'awaiting_approval'
        ? '#F59E0B'
        : status === 'thinking'
          ? '#8B5CF6'
          : '#22D3EE';

  const secondaryColor =
    status === 'thinking' ? '#22D3EE' : status === 'speaking' ? '#A78BFA' : '#0891B2';

  const dynamicScale =
    status === 'listening'
      ? 1 + clampedEnergy * 0.14
      : status === 'speaking'
        ? 1 + Math.max(0.04, clampedEnergy * 0.12)
        : 1;

  const glowIntensity =
    status === 'idle'
      ? '0 0 24px rgba(34, 211, 238, 0.16)'
      : status === 'thinking'
        ? '0 0 36px rgba(139, 92, 246, 0.34)'
        : status === 'error'
          ? '0 0 28px rgba(239, 68, 68, 0.28)'
          : '0 0 42px rgba(34, 211, 238, 0.36)';

  const content = (
    <div
      className={`relative flex items-center justify-center rounded-full select-none ${dims}`}
      style={{
        boxShadow: glowIntensity,
        transform: `scale(${dynamicScale})`,
        transition: 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 220ms ease',
      }}
    >
      <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible" aria-hidden="true">
        <defs>
          <radialGradient id="ultronCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={ringColor} stopOpacity="0.24" />
            <stop offset="65%" stopColor={secondaryColor} stopOpacity="0.06" />
            <stop offset="100%" stopColor="#060A12" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="100" cy="100" r="94" fill="url(#ultronCoreGlow)" />

        {/* Outer calibrated ring */}
        <circle
          cx="100"
          cy="100"
          r="88"
          fill="none"
          stroke={ringColor}
          strokeOpacity="0.28"
          strokeWidth="1.5"
        />

        {/* Rotating segmented outer arc */}
        <g
          className={
            status === 'thinking'
              ? 'origin-center animate-[spin_2.6s_linear_infinite]'
              : status === 'listening' || status === 'speaking'
                ? 'origin-center animate-[spin_6s_linear_infinite]'
                : 'origin-center animate-[spin_18s_linear_infinite]'
          }
        >
          <circle
            cx="100"
            cy="100"
            r="78"
            fill="none"
            stroke={ringColor}
            strokeWidth="2.5"
            strokeDasharray="48 18 12 18"
            strokeLinecap="round"
          />
        </g>

        {/* Counter-rotating violet harmonic ring */}
        <g
          className={
            status === 'thinking'
              ? 'origin-center animate-[spin_3.2s_linear_infinite_reverse]'
              : 'origin-center animate-[spin_14s_linear_infinite_reverse]'
          }
        >
          <circle
            cx="100"
            cy="100"
            r="60"
            fill="none"
            stroke={secondaryColor}
            strokeOpacity="0.72"
            strokeWidth="2"
            strokeDasharray="24 14 8 14"
            strokeLinecap="round"
          />
        </g>

        {/* Inner acoustic iris */}
        <circle
          cx="100"
          cy="100"
          r={size === 'sm' ? 34 : 38 + clampedEnergy * 8}
          fill="#09101F"
          stroke={ringColor}
          strokeOpacity="0.85"
          strokeWidth="2"
        />

        {/* Core aperture bars */}
        {size !== 'sm' && (
          <g stroke={ringColor} strokeWidth="2.5" strokeLinecap="round">
            <line x1="84" y1="100" x2="84" y2={100 - (6 + clampedEnergy * 14)} />
            <line x1="92" y1="100" x2="92" y2={100 - (12 + clampedEnergy * 18)} />
            <line x1="100" y1={100 + (8 + clampedEnergy * 10)} x2="100" y2={100 - (14 + clampedEnergy * 20)} />
            <line x1="108" y1="100" x2="108" y2={100 - (12 + clampedEnergy * 18)} />
            <line x1="116" y1="100" x2="116" y2={100 - (6 + clampedEnergy * 14)} />
          </g>
        )}
      </svg>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
};
