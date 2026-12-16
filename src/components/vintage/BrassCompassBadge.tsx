import { motion } from 'framer-motion';

interface BrassCompassBadgeProps {
  bearing?: number;
  label?: string;
  live?: boolean;
  size?: 'sm' | 'md';
}

export function BrassCompassBadge({
  bearing = 24,
  label,
  live = false,
  size = 'sm',
}: BrassCompassBadgeProps) {
  const dimension = size === 'sm' ? 'w-11 h-11' : 'w-16 h-16';

  return (
    <div className="flex items-center gap-3">
      <div className={`relative ${dimension} shrink-0`}>
        <div
          className="w-full h-full rounded-full overflow-hidden border border-[#c7a052]/60"
          style={{
            boxShadow:
              '0 6px 18px rgba(0,0,0,0.55), inset 0 0 10px rgba(0,0,0,0.45)',
          }}
        >
          <img
            src="/assets/compass.jpg"
            alt="Antique brass pocket compass"
            className="w-full h-full object-cover scale-125"
          />
        </div>
        <motion.div
          animate={{ rotate: [bearing - 5, bearing + 6, bearing - 2, bearing] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          aria-hidden="true"
        >
          <span className="w-0.5 h-4 bg-gradient-to-b from-[#e2c27a] via-[#f4ebda] to-[#91232b] rounded-full shadow" />
        </motion.div>
        {live && (
          <span
            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#3ea66b] border-2 border-[#11231b]"
            title="Live Realtime Connection Active"
          />
        )}
      </div>
      {label && (
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#d4ae60]/85 font-medium">
            {label}
          </p>
        </div>
      )}
    </div>
  );
}
