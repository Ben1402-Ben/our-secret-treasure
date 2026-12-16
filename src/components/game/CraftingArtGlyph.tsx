import {
  Anchor,
  Compass,
  Disc3,
  Droplets,
  Flame,
  Flower2,
  Leaf,
  Map as MapIcon,
  Music,
  ScrollText,
  Shield,
  Sparkles,
  Star,
  Waves,
} from 'lucide-react';
import type { AssetRegistryEntry } from '../../types/database';

interface CraftingArtGlyphProps {
  asset?: AssetRegistryEntry | null;
  glyphKey?: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-7 h-7',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
};

/**
 * Reusable asset renderer for the Memory Crafting Engine.
 * - If `asset.url` is configured (PNG/WebP/photo), renders the real artwork with lazy decoding.
 * - Otherwise renders a lightweight vintage nautical SVG glyph keyed by `glyph_key`.
 * Zero personal artwork is hardcoded into puzzle components.
 */
export function CraftingArtGlyph({
  asset,
  glyphKey,
  alt,
  size = 'md',
  className = '',
}: CraftingArtGlyphProps) {
  const sizeCls = SIZE_CLASSES[size];

  if (asset?.url) {
    return (
      <img
        src={asset.url}
        alt={alt ?? asset.alt_text ?? 'Crafted relic'}
        loading="lazy"
        decoding="async"
        className={`${sizeCls} object-contain rounded select-none pointer-events-none ${className}`}
      />
    );
  }

  const key = asset?.glyph_key ?? glyphKey ?? 'sparkle';

  switch (key) {
    case 'coffee_beans':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <ellipse cx="14" cy="22" rx="7" ry="10" transform="rotate(-24 14 22)" fill="#5c361c" stroke="#e5c176" strokeWidth="1.4" />
          <path d="M11 14 Q15 22 17 30" stroke="#241308" strokeWidth="1.4" fill="none" />
          <ellipse cx="26" cy="19" rx="7" ry="10" transform="rotate(22 26 19)" fill="#6f4122" stroke="#e5c176" strokeWidth="1.4" />
          <path d="M29 11 Q25 19 23 27" stroke="#241308" strokeWidth="1.4" fill="none" />
        </svg>
      );
    case 'kettle':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <path d="M13 13 C13 7 27 7 27 13" stroke="#d4a854" strokeWidth="2" fill="none" />
          <path d="M11 16 L29 16 L31 31 C31 33 28 34 20 34 C12 34 9 33 9 31 Z" fill="#9a6e2a" stroke="#f0d394" strokeWidth="1.4" />
          <path d="M29 21 L36 16" stroke="#e5c176" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M34 11 Q36 8 34 5" stroke="#f5e6c8" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity="0.85" />
          <path d="M37 12 Q39 9 37 7" stroke="#f5e6c8" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    case 'cup':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <path d="M10 15 H27 V24 C27 29 23 32 18.5 32 C14 32 10 29 10 24 Z" fill="#efe2c6" stroke="#c89b4b" strokeWidth="1.6" />
          <path d="M27 18 C32 18 32 25 27 25" stroke="#c89b4b" strokeWidth="1.8" fill="none" />
          <ellipse cx="18.5" cy="34" rx="12" ry="2.2" fill="#c89b4b" opacity="0.7" />
        </svg>
      );
    case 'coffee_memory':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <path d="M15 11 Q17 8 15 5" stroke="#f7cf84" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M21 10 Q23 7 21 4" stroke="#f7cf84" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M10 15 H27 V24 C27 29 23 32 18.5 32 C14 32 10 29 10 24 Z" fill="#efe2c6" stroke="#e3b868" strokeWidth="1.6" />
          <ellipse cx="18.5" cy="15.5" rx="7.5" ry="2.2" fill="#5e3214" />
          <path d="M27 18 C32 18 32 25 27 25" stroke="#e3b868" strokeWidth="1.8" fill="none" />
          <circle cx="31" cy="10" r="2" fill="#f7cf84" />
        </svg>
      );
    case 'lantern':
    case 'lantern_lit': {
      const lit = key === 'lantern_lit';
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          {lit && <circle cx="20" cy="21" r="15" fill="#f5b856" opacity="0.22" />}
          <path d="M16 7 H24 L26 11 H14 Z" fill="#b48436" stroke="#f0d394" strokeWidth="1.2" />
          <rect x="13" y="11" width="14" height="19" rx="3" fill={lit ? '#fbd481' : '#3a4a52'} stroke="#d4a854" strokeWidth="1.5" />
          {lit && <path d="M20 15 C23 19 23 23 20 26 C17 23 17 19 20 15 Z" fill="#fff7dd" />}
          <rect x="12" y="30" width="16" height="4" rx="1" fill="#8b6224" stroke="#f0d394" strokeWidth="1.1" />
        </svg>
      );
    }
    case 'shell':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <path d="M8 27 C8 14 20 8 30 15 C34 19 32 28 24 30 C16 32 10 30 8 27 Z" fill="#e9d2b0" stroke="#c89b4b" strokeWidth="1.5" />
          <path d="M20 12 L15 29 M24 14 L21 30 M15 15 L11 27" stroke="#9d7438" strokeWidth="1.2" />
        </svg>
      );
    case 'sand':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <rect x="16" y="7" width="8" height="4" rx="1" fill="#8d5b34" />
          <path d="M15 11 H25 L28 19 V31 C28 33 25 34 20 34 C15 34 12 33 12 31 V19 Z" fill="#2c3e45" stroke="#d4a854" strokeWidth="1.4" />
          <path d="M13 24 Q20 21 27 24 V31 C27 32.5 24 33 20 33 C16 33 13 32.5 13 31 Z" fill="#e2be78" />
        </svg>
      );
    case 'ocean_memory':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <circle cx="20" cy="20" r="14" fill="#184e63" stroke="#e5c176" strokeWidth="1.8" />
          <path d="M9 22 Q14 17 20 22 T31 22" stroke="#9be0ec" strokeWidth="2" fill="none" />
          <path d="M11 27 Q16 23 20 27 T29 27" stroke="#e5c176" strokeWidth="1.5" fill="none" />
          <circle cx="20" cy="13" r="3" fill="#f7cf84" />
        </svg>
      );
    case 'lens':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <circle cx="20" cy="20" r="12" fill="#85c4d6" fillOpacity="0.35" stroke="#e3b868" strokeWidth="2.4" />
          <path d="M14 14 Q18 11 23 13" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.8" />
        </svg>
      );
    case 'telescope':
    case 'telescope_lit': {
      const lit = key === 'telescope_lit';
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <path d="M7 26 L28 13 L33 20 L12 32 Z" fill="#b47936" stroke="#f0d394" strokeWidth="1.5" />
          <path d="M17 20 L21 26 M24 15 L28 22" stroke="#623c16" strokeWidth="1.6" />
          {lit && <circle cx="33" cy="11" r="3.5" fill="#f8d882" />}
        </svg>
      );
    }
    case 'needle':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <polygon points="20,6 24,20 20,34 16,20" fill="#3a6380" stroke="#e5c176" strokeWidth="1.2" />
          <polygon points="20,6 24,20 16,20" fill="#a8333a" />
          <circle cx="20" cy="20" r="2.5" fill="#f3d48c" />
        </svg>
      );
    case 'pouch':
    case 'sachet':
      return (
        <svg viewBox="0 0 40 40" className={`${sizeCls} ${className}`} aria-hidden="true">
          <path d="M14 10 L26 10 L23 15 H17 Z" fill="#c9a56e" stroke="#f0d394" strokeWidth="1.2" />
          <path d="M16 15 H24 C30 18 31 28 28 33 H12 C9 28 10 18 16 15 Z" fill="#dfc496" stroke="#b6873b" strokeWidth="1.5" />
          <path d="M15 15 H25" stroke="#8b2a2f" strokeWidth="2.2" strokeLinecap="round" />
          {key === 'sachet' && <circle cx="20" cy="24" r="3.5" fill="#9c6bb8" stroke="#f7df9d" strokeWidth="1" />}
        </svg>
      );
    case 'flower':
      return <Flower2 className={`${sizeCls} text-[#d69be8] ${className}`} />;
    case 'flame':
      return <Flame className={`${sizeCls} text-[#f3b557] ${className}`} />;
    case 'droplet':
      return <Droplets className={`${sizeCls} text-[#e5be6d] ${className}`} />;
    case 'leaf':
      return <Leaf className={`${sizeCls} text-[#7eb881] ${className}`} />;
    case 'compass':
      return <Compass className={`${sizeCls} text-[#e4bc6e] ${className}`} />;
    case 'shield':
      return <Shield className={`${sizeCls} text-[#d4a854] ${className}`} />;
    case 'scroll':
      return <ScrollText className={`${sizeCls} text-[#e6cf9e] ${className}`} />;
    case 'waves':
      return <Waves className={`${sizeCls} text-[#7cc2d1] ${className}`} />;
    case 'anchor':
      return <Anchor className={`${sizeCls} text-[#b9a07b] ${className}`} />;
    case 'disc':
      return <Disc3 className={`${sizeCls} text-[#d8b36d] ${className}`} />;
    case 'music':
      return <Music className={`${sizeCls} text-[#f2c978] ${className}`} />;
    case 'star':
      return <Star className={`${sizeCls} text-[#f7cf72] ${className}`} />;
    case 'map':
      return <MapIcon className={`${sizeCls} text-[#dfb970] ${className}`} />;
    default:
      return <Sparkles className={`${sizeCls} text-[#f0c975] ${className}`} />;
  }
}
