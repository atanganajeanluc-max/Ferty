import React, { useId } from 'react';
import watermarkImage from '../assets/images/ferty_commerce_watermark.jpg';

interface FertyWatermarkProps {
  variant?: 'ferty-logo' | 'commerce-watermark' | 'signature-weave' | 'elegance-geo' | 'commerce-clean';
  className?: string;
  opacity?: number;
  showLuminousGradients?: boolean;
  showBigCenterLogo?: boolean;
}

/**
 * FertyWatermark:
 * Filigrane officiel FERTY avec le logo emblème 'F' et monogramme de la marque,
 * texture d'artisanat commercial et touches lumineuses en dégradé chic pour toutes les pages.
 */
export const FertyWatermark: React.FC<FertyWatermarkProps> = ({
  variant = 'ferty-logo',
  className = '',
  opacity = 0.08,
  showLuminousGradients = true,
  showBigCenterLogo = true,
}) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9]/g, '');

  if (variant === 'commerce-clean') {
    return null;
  }

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none z-0 ${className}`}
      aria-hidden="true"
    >
      {/* ============================================================== */}
      {/* 1. TOUCHES LUMINEUSES EN DÉGRADÉ (AURA CHIC & ÉLÉGANTE)        */}
      {/* ============================================================== */}
      {showLuminousGradients && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {/* Halo lumineux Turquoise FERTY en haut à gauche */}
          <div
            className="absolute -top-24 -left-20 w-84 h-84 rounded-full blur-3xl opacity-35"
            style={{
              background:
                'radial-gradient(circle, rgba(57, 214, 208, 0.45) 0%, rgba(57, 214, 208, 0.12) 50%, transparent 75%)',
            }}
          />

          {/* Halo lumineux Émeraude/Or (Ventes & prospérité) au centre-droit */}
          <div
            className="absolute top-1/3 -right-24 w-96 h-96 rounded-full blur-3xl opacity-25"
            style={{
              background:
                'radial-gradient(circle, rgba(33, 134, 83, 0.35) 0%, rgba(57, 214, 208, 0.1) 50%, transparent 80%)',
            }}
          />

          {/* Touche lumineuse Bleu Nuit / Indigo doux en bas à gauche */}
          <div
            className="absolute -bottom-24 -left-16 w-88 h-88 rounded-full blur-3xl opacity-20"
            style={{
              background:
                'radial-gradient(circle, rgba(99, 102, 241, 0.25) 0%, rgba(11, 23, 48, 0.08) 60%, transparent 80%)',
            }}
          />

          {/* Voile de lumière zénithale subtile */}
          <div className="absolute top-0 left-0 right-0 h-40 bg-gradient-to-b from-white/60 via-white/10 to-transparent" />
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. TEXTURE D'ARTISANAT COMMERCIAL (ILLUSTRATION FINE)           */}
      {/* ============================================================== */}
      <div
        className="absolute inset-0 bg-repeat bg-[length:380px_auto] transition-opacity duration-300"
        style={{
          backgroundImage: `url(${watermarkImage})`,
          opacity: opacity * 0.75,
          mixBlendMode: 'multiply',
        }}
      />

      {/* ============================================================== */}
      {/* 3. GRAND LOGO FERTY EN FILIGRANE AU CENTRE DE LA PAGE          */}
      {/* ============================================================== */}
      {showBigCenterLogo && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{ opacity: opacity * 1.3 }}
        >
          <svg
            className="w-72 h-72 sm:w-88 sm:h-88 transform -rotate-6 select-none"
            viewBox="0 0 200 200"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id={`bigFertyGrad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0B1730" stopOpacity="0.8" />
                <stop offset="50%" stopColor="#39D6D0" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#218653" stopOpacity="0.7" />
              </linearGradient>
            </defs>
            {/* Top angled bar */}
            <path
              d="M 52,90 L 142,42 C 152,37 166,42 168,52 C 170,60 162,68 152,73 L 66,118 C 56,123 44,117 43,107 C 42,99 46,93 52,90 Z"
              fill={`url(#bigFertyGrad-${uid})`}
            />
            {/* Middle arm and curved stem */}
            <path
              d="M 54,124 L 116,91 C 126,86 138,90 140,100 C 142,109 135,117 125,122 L 72,151 C 62,156 50,150 49,140 C 48,132 50,126 54,124 Z"
              fill={`url(#bigFertyGrad-${uid})`}
            />
            {/* Tail */}
            <path
              d="M 46,100 C 45,95 48,90 53,88 L 62,83 C 67,80 73,83 74,88 L 68,145 C 67,155 60,165 50,168 C 40,171 32,165 31,154 Z"
              fill={`url(#bigFertyGrad-${uid})`}
            />
          </svg>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. TRAME DIAGONALE DE SÉCURITÉ DU LOGO FERTY EN FILIGRANE      */}
      {/* ============================================================== */}
      <svg
        className="absolute inset-0 w-full h-full"
        style={{ opacity: opacity * 0.9 }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={`fertyLogoGridPattern-${uid}`}
            width="140"
            height="110"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-20)"
          >
            {/* Monogramme 'F' FERTY stylisé miniature */}
            <g transform="translate(15, 20) scale(0.22)">
              <path
                d="M 52,90 L 142,42 C 152,37 166,42 168,52 C 170,60 162,68 152,73 L 66,118 C 56,123 44,117 43,107 C 42,99 46,93 52,90 Z"
                fill="#39D6D0"
              />
              <path
                d="M 54,124 L 116,91 C 126,86 138,90 140,100 C 142,109 135,117 125,122 L 72,151 C 62,156 50,150 49,140 C 48,132 50,126 54,124 Z"
                fill="#0B1730"
              />
              <path
                d="M 46,100 C 45,95 48,90 53,88 L 62,83 C 67,80 73,83 74,88 L 68,145 C 67,155 60,165 50,168 C 40,171 32,165 31,154 Z"
                fill="#0B1730"
              />
            </g>

            {/* Typographie de marque FERTY */}
            <text
              x="58"
              y="44"
              fill="#0B1730"
              fontSize="12"
              fontWeight="900"
              letterSpacing="0.08em"
              fontFamily="system-ui, -apple-system, sans-serif"
            >
              FERTY
            </text>

            {/* Point discret de trame géométrique */}
            <circle cx="118" cy="40" r="1.5" fill="#39D6D0" />
            <circle cx="15" cy="85" r="1.2" fill="#218653" />

            {/* Ligne très fine de rappel géométrique */}
            <line
              x1="58"
              y1="50"
              x2="100"
              y2="50"
              stroke="#39D6D0"
              strokeWidth="0.5"
              strokeDasharray="2, 3"
            />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill={`url(#fertyLogoGridPattern-${uid})`} />
      </svg>
    </div>
  );
};
