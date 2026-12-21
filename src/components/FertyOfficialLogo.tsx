import React, { useId } from 'react';

interface FertyOfficialLogoProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero';
  showSlogan?: boolean;
  layout?: 'horizontal' | 'vertical' | 'icon-only';
  inverted?: boolean;
}

export const FertyOfficialLogo: React.FC<FertyOfficialLogoProps> = ({
  className = '',
  size = 'md',
  showSlogan = true,
  layout = 'horizontal',
  inverted = false,
}) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');

  const iconDimensions = {
    xs: { w: 24, h: 24 },
    sm: { w: 32, h: 32 },
    md: { w: 42, h: 42 },
    lg: { w: 56, h: 56 },
    xl: { w: 80, h: 80 },
    hero: { w: 108, h: 108 },
  };

  const textSizes = {
    xs: 'text-sm font-black tracking-tight',
    sm: 'text-lg font-black tracking-tight',
    md: 'text-2xl font-black tracking-tight',
    lg: 'text-3xl font-black tracking-tight',
    xl: 'text-4xl font-black tracking-tight',
    hero: 'text-5xl font-black tracking-tight',
  };

  const sloganSizes = {
    xs: 'text-[9px]',
    sm: 'text-[10px]',
    md: 'text-xs',
    lg: 'text-sm',
    xl: 'text-base',
    hero: 'text-lg',
  };

  const { w, h } = iconDimensions[size];

  // Vector emblem matching the official FERTY brand sheet (Screenshot_20261016_120857_ChatGPT.jpg):
  // 1. Top angled bar in cyan/turquoise gradient
  // 2. Middle bar and stem curving in midnight navy (#0B1730) into bright turquoise (#39D6D0)
  const Emblem = (
    <svg
      width={w}
      height={h}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 select-none"
    >
      <defs>
        {/* Top diagonal branch: vibrant turquoise gradient */}
        <linearGradient id={`fertyTopBar-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#24C6DC" />
          <stop offset="60%" stopColor="#39D6D0" />
          <stop offset="100%" stopColor="#5CE1E6" />
        </linearGradient>

        {/* Stem: Dark midnight navy into rich royal blue fold */}
        <linearGradient id={`fertyStem-${uid}`} x1="0%" y1="0%" x2="40%" y2="100%">
          <stop offset="0%" stopColor="#0B1730" />
          <stop offset="65%" stopColor="#0F2752" />
          <stop offset="100%" stopColor="#14B5D6" />
        </linearGradient>

        {/* Lower tail accent: bright turquoise */}
        <linearGradient id={`fertyTail-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0F2752" />
          <stop offset="50%" stopColor="#14B5D6" />
          <stop offset="100%" stopColor="#39D6D0" />
        </linearGradient>
      </defs>

      {/* 1. TOP ANGLED BAR of 'F' */}
      <path
        d="M 52,90 
           L 142,42 
           C 152,37 166,42 168,52 
           C 170,60 162,68 152,73 
           L 66,118 
           C 56,123 44,117 43,107 
           C 42,99 46,93 52,90 
           Z"
        fill={`url(#fertyTopBar-${uid})`}
      />

      {/* 2. MIDDLE ARM & CURVING STEM OF 'F' (Bleu Nuit #0B1730 to Turquoise #39D6D0) */}
      <path
        d="M 54,124 
           L 118,92 
           C 127,88 138,91 140,99 
           C 142,106 136,113 128,117 
           L 78,142 
           C 74,144 72,148 72,152 
           L 72,168 
           C 72,176 64,182 56,182 
           C 48,182 42,176 42,168 
           L 42,138 
           C 42,131 46,126 54,124 
           Z"
        fill={`url(#fertyStem-${uid})`}
      />

      {/* 3. LOWER TURQUOISE ACCENT FOLD */}
      <path
        d="M 42,156 
           C 42,146 50,140 58,136 
           L 74,128 
           L 74,152 
           C 74,166 64,178 52,180 
           C 46,178 42,168 42,156 
           Z"
        fill={`url(#fertyTail-${uid})`}
        opacity="0.95"
      />
    </svg>
  );

  if (layout === 'icon-only') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{Emblem}</div>;
  }

  return (
    <div
      className={`inline-flex ${
        layout === 'vertical' ? 'flex-col items-center text-center' : 'items-center gap-3'
      } ${className}`}
    >
      {Emblem}

      <div className={`flex flex-col ${layout === 'vertical' ? 'items-center mt-2' : ''}`}>
        {/* Brand Name "FERTY" */}
        <span
          className={`leading-none ${textSizes[size]} ${
            inverted ? 'text-white' : 'text-[#0B1730]'
          }`}
          style={{
            fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, sans-serif",
            letterSpacing: '-0.035em',
          }}
        >
          FERTY
        </span>

        {/* Official Slogan: Le commerce, en toute simplicité. */}
        {showSlogan && (
          <span
            className={`font-semibold tracking-normal mt-1 leading-tight ${sloganSizes[size]} ${
              inverted ? 'text-[#39D6D0]' : 'text-[#0B79D0]'
            }`}
          >
            Le commerce, en toute simplicité.
          </span>
        )}
      </div>
    </div>
  );
};
