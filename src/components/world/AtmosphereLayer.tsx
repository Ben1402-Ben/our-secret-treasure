import type { CSSProperties } from 'react';

interface AtmosphereLayerProps {
  variant?: 'cabin' | 'map' | 'cove';
}

const EMBERS = [
  { left: '12%', top: '76%', dur: '8.5s', delay: '0s', size: 3 },
  { left: '24%', top: '62%', dur: '10.2s', delay: '1.6s', size: 2 },
  { left: '38%', top: '82%', dur: '9.4s', delay: '3.1s', size: 3 },
  { left: '56%', top: '72%', dur: '11.0s', delay: '0.9s', size: 2 },
  { left: '72%', top: '84%', dur: '8.8s', delay: '2.4s', size: 3 },
  { left: '84%', top: '66%', dur: '10.5s', delay: '4.0s', size: 2 },
];

export function AtmosphereLayer({ variant = 'cabin' }: AtmosphereLayerProps) {
  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden z-[1]"
      aria-hidden="true"
    >
      {/* Warm lantern pool of light */}
      {variant === 'cabin' && (
        <div
          className="lantern-glow absolute -top-24 -left-24 w-[420px] h-[420px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(246, 196, 109, 0.24) 0%, rgba(229, 158, 64, 0.08) 45%, transparent 72%)',
          }}
        />
      )}

      {variant === 'cove' && (
        <div
          className="lantern-glow absolute top-0 left-1/2 -translate-x-1/2 w-[520px] h-[300px] rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(246, 196, 109, 0.16) 0%, rgba(19, 45, 59, 0.06) 52%, transparent 74%)',
          }}
        />
      )}

      {/* Drifting subtle warm dust motes / lantern embers */}
      {EMBERS.map((mote, i) => (
        <span
          key={i}
          className="ember-mote absolute rounded-full bg-[#f6c46d]"
          style={
            {
              left: mote.left,
              top: mote.top,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              boxShadow: '0 0 8px rgba(246, 196, 109, 0.75)',
              '--ember-dur': mote.dur,
              '--ember-delay': mote.delay,
            } as CSSProperties
          }
        />
      ))}

      {/* Subtle vignette grounding edges */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 72% at 50% 45%, transparent 45%, rgba(4, 10, 15, 0.62) 100%)',
        }}
      />
    </div>
  );
}
