import { motion } from 'framer-motion';

interface WaxSealEmblemProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  interactive?: boolean;
}

const SIZE_MAP = {
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
};

export function WaxSealEmblem({
  size = 'md',
  className = '',
  interactive = false,
}: WaxSealEmblemProps) {
  return (
    <motion.div
      whileHover={interactive ? { scale: 1.04, rotate: -2 } : undefined}
      whileTap={interactive ? { scale: 0.96 } : undefined}
      className={`relative rounded-full overflow-hidden shrink-0 ${SIZE_MAP[size]} ${className}`}
      style={{
        boxShadow:
          '0 12px 26px -6px rgba(45, 7, 10, 0.78), 0 0 0 1px rgba(226, 194, 122, 0.35)',
      }}
    >
      <img
        src="/assets/wax-seal.jpg"
        alt="Crimson wax compass seal"
        className="w-full h-full object-cover scale-[1.35]"
      />
      <div
        className="absolute inset-0 rounded-full pointer-events-none"
        style={{
          boxShadow: 'inset 0 0 18px rgba(42, 6, 9, 0.55)',
        }}
      />
    </motion.div>
  );
}
