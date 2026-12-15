import React from 'react';
import type { ItemId } from '../game/config';

/**
 * Bespoke inline SVG Title Emblem for Sunmeadow Ranch.
 * Sunlit barn & windmill crest silhouette matched to the ranch world's palette.
 */
export const RanchTitleLockup: React.FC = () => (
  <svg
    viewBox="0 0 420 138"
    className="w-full max-w-[390px] h-auto select-none"
    role="img"
    aria-label="Sunmeadow Ranch"
  >
    <defs>
      <filter id="ranch-shadow" x="-10%" y="-10%" width="120%" height="130%">
        <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#4a2e16" floodOpacity="0.28" />
      </filter>
    </defs>

    <g filter="url(#ranch-shadow)">
      {/* Pastel sun & little storybook barn crest */}
      <circle cx="210" cy="40" r="24" fill="#f7d56e" stroke="#6b482e" strokeWidth="2.8" />
      <path
        d="M174 46 L195 46 L210 26 L225 46 L246 46"
        fill="none"
        stroke="#6b482e"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polygon
        points="195,46 201,32 210,25 219,32 225,46"
        fill="#cc5943"
        stroke="#6b482e"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect x="206" y="36" width="8" height="10" fill="#fbf5e6" stroke="#6b482e" strokeWidth="1.5" />

      {/* Warm cream parchment ribbon */}
      <rect
        x="16"
        y="46"
        width="388"
        height="76"
        rx="20"
        fill="#fbf5e6"
        stroke="#6b482e"
        strokeWidth="3.2"
      />
      <rect
        x="24"
        y="54"
        width="372"
        height="60"
        rx="14"
        fill="#f6ebd2"
        stroke="#c8a577"
        strokeWidth="1.6"
      />
      {/* Corner botanical brass rivets */}
      <circle cx="38" cy="66" r="3" fill="#c98542" stroke="#6b482e" strokeWidth="1" />
      <circle cx="382" cy="66" r="3" fill="#c98542" stroke="#6b482e" strokeWidth="1" />
      <circle cx="38" cy="102" r="3" fill="#c98542" stroke="#6b482e" strokeWidth="1" />
      <circle cx="382" cy="102" r="3" fill="#c98542" stroke="#6b482e" strokeWidth="1" />

      <text
        x="210"
        y="87"
        textAnchor="middle"
        fill="#4a2e1a"
        fontFamily="Fraunces, Fredoka, Georgia, serif"
        fontWeight="700"
        fontSize="35"
        letterSpacing="1.2"
      >
        SUNMEADOW
      </text>
      <text
        x="210"
        y="106"
        textAnchor="middle"
        fill="#9b5c2c"
        fontFamily="Nunito, sans-serif"
        fontWeight="800"
        fontSize="12"
        letterSpacing="5.2"
      >
        STORYBOOK RANCH
      </text>
    </g>
  </svg>
);

export const CoinIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-center justify-center rounded-full border-2 border-[#7b4c08] bg-[#f7c948] shadow-[inset_0_2px_0_#fff3b0,0_2px_0_rgba(32,18,6,0.45)] font-extrabold text-[#7a4b06] text-[12px] leading-none shrink-0 ${className}`}
  >
    $
  </span>
);

export const WaterDropIcon: React.FC<{ className?: string; wet?: boolean }> = ({
  className = 'w-4 h-4',
  wet = true,
}) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
    <path
      d="M12 3.2 C12 3.2 6 10.6 6 14.8 A6 6 0 0 0 18 14.8 C18 10.6 12 3.2 12 3.2 Z"
      fill={wet ? '#4ec3f7' : '#6c6258'}
      stroke={wet ? '#145a80' : '#3a322a'}
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {wet && <path d="M9.5 14.2 A2.8 2.8 0 0 0 11.4 17" fill="none" stroke="#d8f4ff" strokeWidth="1.6" strokeLinecap="round" />}
  </svg>
);

export const RainIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
    <path
      d="M7 14.5 H17.2 A3.6 3.6 0 0 0 17.6 7.4 A5.2 5.2 0 0 0 7.6 6.4 A4 4 0 0 0 7 14.5 Z"
      fill="#b4cbe0"
      stroke="#243a52"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <g stroke="#5bc5f2" strokeWidth="2" strokeLinecap="round">
      <line x1="8.5" y1="17" x2="7.5" y2="20.5" />
      <line x1="12.5" y1="17" x2="11.5" y2="20.5" />
      <line x1="16.5" y1="17" x2="15.5" y2="20.5" />
    </g>
  </svg>
);

export const SunMoonIcon: React.FC<{ isNight: boolean }> = ({ isNight }) =>
  isNight ? (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        d="M15.6 4.2A7.8 7.8 0 1 0 19.8 16.4A6.2 6.2 0 0 1 15.6 4.2Z"
        fill="#dbe9ff"
        stroke="#24334f"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="17.5" cy="7.5" r="1.2" fill="#fff2b2" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="5" fill="#ffd24d" stroke="#6c3e08" strokeWidth="1.8" />
      <g stroke="#ffd24d" strokeWidth="2.1" strokeLinecap="round">
        <line x1="12" y1="2.5" x2="12" y2="5" />
        <line x1="12" y1="19" x2="12" y2="21.5" />
        <line x1="2.5" y1="12" x2="5" y2="12" />
        <line x1="19" y1="12" x2="21.5" y2="12" />
        <line x1="5.3" y1="5.3" x2="7.1" y2="7.1" />
        <line x1="16.9" y1="16.9" x2="18.7" y2="18.7" />
        <line x1="18.7" y1="5.3" x2="16.9" y2="7.1" />
        <line x1="7.1" y1="16.9" x2="5.3" y2="18.7" />
      </g>
    </svg>
  );

const SEED_ACCENTS: Record<string, { main: string; dot: string }> = {
  seed_wheat: { main: '#f0c243', dot: '#b6811d' },
  seed_carrot: { main: '#ee7b29', dot: '#42a346' },
  seed_tomato: { main: '#dc3b2f', dot: '#3e9440' },
  seed_corn: { main: '#f5c732', dot: '#53a644' },
  seed_strawberry: { main: '#e3354c', dot: '#3a9144' },
  seed_pumpkin: { main: '#e8731e', dot: '#517a2c' },
};

/**
 * Crisp 1-to-1 inline SVG icons matching every 3D Stage 3 tool, seed, crop, resource & prop.
 */
export const ItemIcon: React.FC<{ kind: ItemId; className?: string }> = ({
  kind,
  className = 'w-8 h-8',
}) => {
  // --- FARMING TOOLS ---
  if (kind === 'hoe') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="7" y1="26" x2="22" y2="9" stroke="#3c2210" strokeWidth="5.2" strokeLinecap="round" />
        <line x1="7" y1="26" x2="22" y2="9" stroke="#b97b42" strokeWidth="2.8" strokeLinecap="round" />
        <path
          d="M17 7 L26 11 L24 17 L19 13 Z"
          fill="#a9b5bf"
          stroke="#2c343c"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="20" y1="9.5" x2="24.5" y2="11.5" stroke="#eef4f8" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'watering_can') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        {/* Handle */}
        <path
          d="M9 13 C5 13 5 22 10 22"
          fill="none"
          stroke="#22577a"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Spout */}
        <path
          d="M21 19 L27 11 L29 13 L23 22 Z"
          fill="#4ea4d9"
          stroke="#1d4460"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="28" cy="11.5" r="2.2" fill="#9ed8f8" stroke="#1d4460" strokeWidth="1.4" />
        {/* Can body */}
        <rect
          x="9"
          y="12"
          width="13"
          height="13"
          rx="2.5"
          fill="#3d93cc"
          stroke="#1a3d56"
          strokeWidth="2"
        />
        <ellipse cx="15.5" cy="12" rx="6.5" ry="2.2" fill="#7fc8f2" stroke="#1a3d56" strokeWidth="1.6" />
        <line x1="12" y1="16" x2="12" y2="22" stroke="#a6defa" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'sickle') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M15 21 C8 18 7 8 18 6 C23 5 26 8 25 11 C21 9 15 11 15 16 C15 18 16 19 17.5 20 Z"
          fill="#c4cfd8"
          stroke="#293138"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M13 12 C14 9 18 7.5 22 8" fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="16" y1="20" x2="10" y2="27" stroke="#3c2210" strokeWidth="5.4" strokeLinecap="round" />
        <line x1="16" y1="20" x2="10" y2="27" stroke="#b97b42" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  // --- SEED BAGS ---
  if (kind in SEED_ACCENTS) {
    const accent = SEED_ACCENTS[kind];
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M12 5.5 L20 5.5 L18.2 10.5 C23.2 12.5 25.5 19.5 22.5 26 C18.5 28 13.5 28 9.5 26 C6.5 19.5 8.8 12.5 13.8 10.5 Z"
          fill="#c99f67"
          stroke="#462b16"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <line x1="11.2" y1="10.4" x2="20.8" y2="10.4" stroke={accent.main} strokeWidth="3" strokeLinecap="round" />
        <rect x="11" y="14" width="10" height="8.5" rx="2" fill="#fbf5e8" stroke="#6c4928" strokeWidth="1.2" />
        <circle cx="16" cy="18.6" r="2.8" fill={accent.main} />
        <path d="M16 15.8 C16 14.2 18.2 14.2 18.6 15.6" fill="none" stroke={accent.dot} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  // --- HARVESTED CROPS ---
  if (kind === 'crop_wheat') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <g stroke="#543612" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M10 26 L16 6" stroke="#c8952a" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M16 26 L21 8" stroke="#d9a838" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M13 26 L11 10" stroke="#b98622" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="16" cy="9" rx="3" ry="5" fill="#f5cc4f" />
          <ellipse cx="21" cy="11.5" rx="2.6" ry="4.4" fill="#f7d668" />
          <ellipse cx="11.5" cy="12.5" rx="2.5" ry="4" fill="#eab93c" />
        </g>
        <line x1="10" y1="22" x2="18.5" y2="22" stroke="#b53b28" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'crop_carrot') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M19 9 L23 5 M21 11 L26 8 M18 8 L19 4" stroke="#3c9e40" strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M17 9 C21 9 23 12 21 15 L10 26 C8.5 27.2 6.8 25.5 8 24 L15 11 C15.6 9.8 16.3 9 17 9 Z"
          fill="#f27a24"
          stroke="#592808"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="15" y1="14" x2="18.5" y2="16" stroke="#b84d0c" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="12.5" y1="18.5" x2="15.2" y2="20" stroke="#b84d0c" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'crop_tomato') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="16" cy="18" r="9.2" fill="#dd3428" stroke="#5c130e" strokeWidth="2.2" />
        <path d="M11 14.5 C12 12.8 14 12.4 15.2 13" fill="none" stroke="#ff958a" strokeWidth="2" strokeLinecap="round" />
        <path
          d="M16 7 L17.5 10.5 L21.5 10 L18.2 12.2 L16 10.8 L13.8 12.2 L10.5 10 L14.5 10.5 Z"
          fill="#419c42"
          stroke="#1d4d1e"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === 'crop_corn') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <ellipse
          cx="16"
          cy="14.5"
          rx="5.4"
          ry="9.5"
          fill="#f7cc38"
          stroke="#6b4b09"
          strokeWidth="2"
        />
        <line x1="13" y1="10" x2="19" y2="10" stroke="#d49b1a" strokeWidth="1.3" />
        <line x1="12" y1="14" x2="20" y2="14" stroke="#d49b1a" strokeWidth="1.3" />
        <line x1="12.5" y1="18" x2="19.5" y2="18" stroke="#d49b1a" strokeWidth="1.3" />
        <path
          d="M9 17 C9 23 13 27 16 27 C19 27 23 23 23 17 C20 20 18 22 16 22 C14 22 12 20 9 17 Z"
          fill="#4ea444"
          stroke="#214d1d"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === 'crop_strawberry') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M16 27 C11 25 8 18.5 9.5 13.5 C10.6 10 13.4 9.5 16 10 C18.6 9.5 21.4 10 22.5 13.5 C24 18.5 21 25 16 27 Z"
          fill="#e32d46"
          stroke="#5c101b"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M11 10.5 L16 6.5 L21 10.5 L18 11.8 L16 9.8 L14 11.8 Z"
          fill="#3f9944"
          stroke="#1d4d20"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <g fill="#ffe68a">
          <circle cx="13.5" cy="15.5" r="1" />
          <circle cx="18.2" cy="15.2" r="1" />
          <circle cx="16" cy="19" r="1" />
          <circle cx="13.8" cy="21.5" r="1" />
          <circle cx="18.2" cy="21.2" r="1" />
        </g>
      </svg>
    );
  }

  if (kind === 'crop_pumpkin') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M16 10 C16 7 18 5.5 20 6" fill="none" stroke="#4d6e2a" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="11.5" cy="19" rx="5.5" ry="7.2" fill="#df6816" stroke="#5e2806" strokeWidth="1.8" />
        <ellipse cx="20.5" cy="19" rx="5.5" ry="7.2" fill="#df6816" stroke="#5e2806" strokeWidth="1.8" />
        <ellipse cx="16" cy="19" rx="5.2" ry="7.8" fill="#f37e22" stroke="#5e2806" strokeWidth="2" />
      </svg>
    );
  }

  // --- RESOURCES & STARTER PROPS ---
  if (kind === 'hay') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect
          x="5"
          y="10"
          width="22"
          height="14"
          rx="3"
          fill="#e2ba52"
          stroke="#593f10"
          strokeWidth="2.1"
        />
        <line x1="11" y1="10" x2="11" y2="24" stroke="#996420" strokeWidth="2.2" />
        <line x1="21" y1="10" x2="21" y2="24" stroke="#996420" strokeWidth="2.2" />
        <line x1="7" y1="15" x2="25" y2="15" stroke="#f7dc84" strokeWidth="1.5" strokeDasharray="3 2" />
        <line x1="7" y1="19.5" x2="25" y2="19.5" stroke="#c99c34" strokeWidth="1.5" strokeDasharray="4 2" />
      </svg>
    );
  }

  if (kind === 'crate') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect
          x="5"
          y="6"
          width="22"
          height="20"
          rx="2.5"
          fill="#c9965c"
          stroke="#3e2412"
          strokeWidth="2.2"
        />
        <rect x="8.5" y="9.5" width="15" height="13" fill="#9b6b3e" stroke="#5a381d" strokeWidth="1.4" />
        <line x1="9" y1="22" x2="23" y2="10" stroke="#e2b57d" strokeWidth="2.6" strokeLinecap="round" />
        <line x1="5" y1="11" x2="27" y2="11" stroke="#5a381d" strokeWidth="1.3" />
        <line x1="5" y1="21" x2="27" y2="21" stroke="#5a381d" strokeWidth="1.3" />
      </svg>
    );
  }

  // --- STAGE 4: FUEL & TRACTOR ATTACHMENTS ---
  if (kind === 'jerry_can') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="8" y="9" width="16" height="18" rx="2.5" fill="#d93829" stroke="#57120c" strokeWidth="2.1" />
        <path d="M12 9 V6.5 H20 V9" fill="none" stroke="#57120c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M21 9 L25 5.5" stroke="#f7c948" strokeWidth="3" strokeLinecap="round" />
        <line x1="11.5" y1="14" x2="20.5" y2="23" stroke="#8f1e14" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="20.5" y1="14" x2="11.5" y2="23" stroke="#8f1e14" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'attachment_plow') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="5" y1="12" x2="27" y2="12" stroke="#2d343b" strokeWidth="4.2" strokeLinecap="round" />
        <line x1="5" y1="12" x2="27" y2="12" stroke="#d9532b" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M9 12 L7 23 L12 21 Z" fill="#a9b5bf" stroke="#2d343b" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M16 12 L14 24 L19 22 Z" fill="#c0ccd6" stroke="#2d343b" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M23 12 L21 23 L26 21 Z" fill="#a9b5bf" stroke="#2d343b" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M12 12 L16 6 L20 12" fill="none" stroke="#2d343b" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'attachment_seeder') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <polygon points="7,8 25,8 22,18 10,18" fill="#469b4b" stroke="#1c4a20" strokeWidth="2" strokeLinejoin="round" />
        <rect x="8" y="6.5" width="16" height="3" rx="1" fill="#f7c948" stroke="#593f10" strokeWidth="1.4" />
        <line x1="12" y1="18" x2="12" y2="25" stroke="#424a52" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="16" y1="18" x2="16" y2="25" stroke="#424a52" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="20" y1="18" x2="20" y2="25" stroke="#424a52" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="8" cy="23" r="3.4" fill="#353b42" stroke="#181b1f" strokeWidth="1.6" />
        <circle cx="24" cy="23" r="3.4" fill="#353b42" stroke="#181b1f" strokeWidth="1.6" />
      </svg>
    );
  }

  if (kind === 'attachment_sprayer') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="3" y1="18" x2="29" y2="18" stroke="#2d343b" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="10" y="8" width="12" height="12" rx="4" fill="#eef6fc" stroke="#1d4460" strokeWidth="2" />
        <rect x="12" y="13" width="8" height="5" rx="1.5" fill="#4fc3f7" />
        <g stroke="#5bc5f2" strokeWidth="1.8" strokeLinecap="round">
          <line x1="6" y1="20" x2="5" y2="26" />
          <line x1="11" y1="20" x2="11" y2="26" />
          <line x1="21" y1="20" x2="21" y2="26" />
          <line x1="26" y1="20" x2="27" y2="26" />
        </g>
      </svg>
    );
  }

  if (kind === 'attachment_trailer') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="3" y1="20" x2="10" y2="20" stroke="#2d343b" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="9" y="10" width="19" height="11" rx="2" fill="#c9965c" stroke="#3e2412" strokeWidth="2" />
        <line x1="9" y1="15.5" x2="28" y2="15.5" stroke="#754c24" strokeWidth="1.6" />
        <circle cx="19" cy="23" r="4.2" fill="#32383e" stroke="#14171a" strokeWidth="1.8" />
        <circle cx="19" cy="23" r="1.6" fill="#e6c484" />
      </svg>
    );
  }

  // --- STAGE 5: ANIMAL TOOLS, FEED, MEDICINE & PRODUCTS ---
  if (kind === 'shears') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M15 16 L8 7 L13 6 L18 14 Z" fill="#cfd8e0" stroke="#2c343c" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M17 16 L24 7 L19 6 L14 14 Z" fill="#b4c0ca" stroke="#2c343c" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="16" cy="15.5" r="2.1" fill="#f7c948" stroke="#3c2614" strokeWidth="1.3" />
        <circle cx="11.5" cy="23.5" r="4" fill="none" stroke="#c93b2b" strokeWidth="2.8" />
        <circle cx="20.5" cy="23.5" r="4" fill="none" stroke="#c93b2b" strokeWidth="2.8" />
      </svg>
    );
  }

  if (kind === 'milking_bucket') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M9 12 C9 5.5, 23 5.5, 23 12" fill="none" stroke="#394048" strokeWidth="2.2" strokeLinecap="round" />
        <polygon points="7,11 25,11 22.5,26.5 9.5,26.5" fill="#d0dbe3" stroke="#2d343b" strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="16" cy="12" rx="7.6" ry="2.2" fill="#fffdf7" stroke="#b6c6d1" strokeWidth="1.2" />
        <line x1="9" y1="18.5" x2="23" y2="18.5" stroke="#4ea4d9" strokeWidth="2.4" />
      </svg>
    );
  }

  if (kind === 'feed_bucket') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M9 12 C9 5.5, 23 5.5, 23 12" fill="none" stroke="#4d321c" strokeWidth="2.2" strokeLinecap="round" />
        <polygon points="7,12 25,12 22.5,26.5 9.5,26.5" fill="#b67a44" stroke="#3e2412" strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="16" cy="12" rx="8" ry="3" fill="#f0c243" stroke="#6b4b09" strokeWidth="1.4" />
        <line x1="9" y1="19" x2="23" y2="19" stroke="#5a391e" strokeWidth="2" />
      </svg>
    );
  }

  if (kind === 'grain' || kind === 'chicken_feed') {
    const isChicken = kind === 'chicken_feed';
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M11 6 H21 L19.2 10.8 C24 12.8 25.5 19.8 22.5 26 C18.5 28 13.5 28 9.5 26 C6.5 19.8 8 12.8 12.8 10.8 Z"
          fill={isChicken ? '#d6a46c' : '#c69354'}
          stroke="#462b16"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="11" y1="10.5" x2="21" y2="10.5" stroke={isChicken ? '#d94538' : '#4a9b47'} strokeWidth="3" strokeLinecap="round" />
        <circle cx="16" cy="18.5" r="4.2" fill="#f7d358" stroke="#7c5611" strokeWidth="1.4" />
        <circle cx="14.5" cy="18" r="1.1" fill="#8b5d12" />
        <circle cx="17.6" cy="19.3" r="1.1" fill="#8b5d12" />
      </svg>
    );
  }

  if (kind === 'veg_scraps') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M5 17 H27 L24 26 H8 Z" fill="#9a683a" stroke="#3e2412" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="11.5" cy="14" r="4.2" fill="#4aa448" stroke="#1e4d1e" strokeWidth="1.6" />
        <circle cx="17" cy="12.5" r="4.5" fill="#ee7a28" stroke="#612c08" strokeWidth="1.6" />
        <circle cx="21.5" cy="14.5" r="3.8" fill="#de3d32" stroke="#5e1410" strokeWidth="1.6" />
      </svg>
    );
  }

  if (kind === 'water_bucket') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M9 12 C9 5.5, 23 5.5, 23 12" fill="none" stroke="#2c3e50" strokeWidth="2.2" strokeLinecap="round" />
        <polygon points="7,11 25,11 22.5,26.5 9.5,26.5" fill="#4f99cc" stroke="#1b3f5a" strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="16" cy="12" rx="7.6" ry="2.4" fill="#9ae0ff" stroke="#1b3f5a" strokeWidth="1.4" />
        <path d="M16 16 C16 16 13 19.8 13 21.6 A3 3 0 0 0 19 21.6 C19 19.8 16 16 16 16 Z" fill="#e6f8ff" />
      </svg>
    );
  }

  if (kind === 'animal_medicine') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="12" y="5" width="8" height="4" rx="1" fill="#c79558" stroke="#462b16" strokeWidth="1.6" />
        <rect x="8.5" y="9" width="15" height="18" rx="3.5" fill="#f7fafc" stroke="#274054" strokeWidth="2" />
        <rect x="14.2" y="13.5" width="3.6" height="9.5" rx="0.8" fill="#d93829" />
        <rect x="11.2" y="16.5" width="9.6" height="3.6" rx="0.8" fill="#d93829" />
      </svg>
    );
  }

  if (kind === 'egg_normal' || kind === 'egg_good' || kind === 'egg_excellent') {
    const rim = kind === 'egg_excellent' ? '#f7c948' : kind === 'egg_good' ? '#85d6ff' : '#9c7852';
    const fill = kind === 'egg_excellent' ? '#fff4cf' : '#fffaf0';
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M16 5 C11 5 8 13.5 8 19 C8 24 11.5 27 16 27 C20.5 27 24 24 24 19 C24 13.5 21 5 16 5 Z"
          fill={fill}
          stroke={rim}
          strokeWidth="2.4"
        />
        <ellipse cx="13.5" cy="14" rx="2" ry="3.5" fill="#ffffff" opacity="0.75" />
        {kind === 'egg_excellent' && <circle cx="23.5" cy="8.5" r="3" fill="#f7c948" stroke="#6b4608" strokeWidth="1.2" />}
      </svg>
    );
  }

  if (kind === 'wool_normal' || kind === 'wool_good' || kind === 'wool_excellent') {
    const stroke = kind === 'wool_excellent' ? '#d49a1a' : kind === 'wool_good' ? '#4f99cc' : '#5e5043';
    const fill = kind === 'wool_excellent' ? '#fff7dc' : '#f7f2e7';
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="11" cy="17" r="6" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle cx="21" cy="17" r="6" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle cx="16" cy="12" r="6.2" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle cx="16" cy="20" r="6" fill={fill} stroke={stroke} strokeWidth="2" />
        <circle cx="16" cy="16.5" r="5" fill={fill} />
      </svg>
    );
  }

  if (kind === 'milk_normal' || kind === 'milk_good' || kind === 'milk_excellent') {
    const cap = kind === 'milk_excellent' ? '#f7c948' : kind === 'milk_good' ? '#56b9f2' : '#d9532b';
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="12" y="4.5" width="8" height="3.8" rx="1" fill={cap} stroke="#382210" strokeWidth="1.5" />
        <path
          d="M12.5 8.5 H19.5 L22.5 14 V25.5 C22.5 26.6 21.6 27.5 20.5 27.5 H11.5 C10.4 27.5 9.5 26.6 9.5 25.5 V14 Z"
          fill="#fbfdff"
          stroke="#2c4559"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="10.5" y="16" width="11" height="6" fill="#63bef2" opacity="0.45" />
      </svg>
    );
  }

  if (kind === 'truffle_normal' || kind === 'truffle_good' || kind === 'truffle_excellent') {
    const stroke = kind === 'truffle_excellent' ? '#f7c948' : '#2c1e15';
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M9 17 C7 12 11 7.5 16.5 8 C22.5 8.5 25 13 24 18.5 C23 23.5 18.5 26 13.5 25 C9.5 24.2 10 20.5 9 17 Z"
          fill="#5c4230"
          stroke={stroke}
          strokeWidth="2.2"
        />
        <circle cx="13.5" cy="14" r="1.4" fill="#8d6a50" />
        <circle cx="18.8" cy="13" r="1.2" fill="#8d6a50" />
        <circle cx="16.2" cy="19.5" r="1.6" fill="#3a281c" />
        <circle cx="20.2" cy="18.2" r="1.1" fill="#8d6a50" />
      </svg>
    );
  }

  if (kind === 'cheese') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <polygon points="5,18 25,9 27,22 6,25" fill="#f7c948" stroke="#6e4b08" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="13" cy="20" r="2.2" fill="#cf9518" />
        <circle cx="21" cy="16.5" r="1.8" fill="#cf9518" />
        <circle cx="18" cy="21.5" r="1.3" fill="#cf9518" />
      </svg>
    );
  }

  if (kind === 'bacon') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path
          d="M5 14 C10 10 15 18 20 14 C23 11.5 26 12.5 27 14.5 L25 21.5 C21 19 16 25 11 21 C8 19 6 20 5 21 Z"
          fill="#d6534b"
          stroke="#5c1b18"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M6.5 17.5 C10.5 14.5 15 21 20 17.5 C22.5 15.8 24.5 16.4 25.8 17.6"
          fill="none"
          stroke="#ffe4d6"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // --- STAGE 6: GATHERING TOOLS & BUILDING MATERIALS ---
  if (kind === 'axe') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="7" y1="26" x2="21" y2="9" stroke="#3c2210" strokeWidth="5.2" strokeLinecap="round" />
        <line x1="7" y1="26" x2="21" y2="9" stroke="#b97b42" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M17 8 L25 6 C27 10 26 15 22 18 L16 12 Z" fill="#b7c3cd" stroke="#263038" strokeWidth="2" strokeLinejoin="round" />
        <path d="M24 8 C25 11 24.5 14 22.2 16" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'pickaxe') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="7" y1="26" x2="21" y2="11" stroke="#3c2210" strokeWidth="5.2" strokeLinecap="round" />
        <line x1="7" y1="26" x2="21" y2="11" stroke="#b97b42" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M11 7 C17 5 23 8 26 15 L22 16 C20 11 16 10 12 10 Z" fill="#a9b5bf" stroke="#263038" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'log') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="4" y="11" width="21" height="11" rx="3" fill="#7a4c28" stroke="#38200e" strokeWidth="2" />
        <ellipse cx="24.5" cy="16.5" rx="3.2" ry="5.4" fill="#d9b07a" stroke="#38200e" strokeWidth="1.8" />
        <circle cx="24.5" cy="16.5" r="1.4" fill="#9c6c3b" />
        <line x1="8" y1="15" x2="18" y2="15" stroke="#57341a" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'wood_plank') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="4" y="8" width="24" height="6.5" rx="1.5" fill="#d4a062" stroke="#4a2c14" strokeWidth="1.8" />
        <rect x="4" y="17.5" width="24" height="6.5" rx="1.5" fill="#c48e50" stroke="#4a2c14" strokeWidth="1.8" />
        <line x1="9" y1="11.2" x2="21" y2="11.2" stroke="#996432" strokeWidth="1.2" />
        <line x1="11" y1="20.7" x2="24" y2="20.7" stroke="#8a5729" strokeWidth="1.2" />
      </svg>
    );
  }

  if (kind === 'stone') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <polygon points="7,23 5,15 11,8 21,9 27,16 24,24" fill="#98a2ab" stroke="#2f353b" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="11,8 21,9 18,16 9,15" fill="#b8c2cb" />
      </svg>
    );
  }

  if (kind === 'gravel') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="11" cy="21" r="4.8" fill="#8c949c" stroke="#2f353b" strokeWidth="1.8" />
        <circle cx="21" cy="21.5" r="4.4" fill="#a3acb5" stroke="#2f353b" strokeWidth="1.8" />
        <circle cx="16" cy="14" r="4.6" fill="#b4bdc6" stroke="#2f353b" strokeWidth="1.8" />
      </svg>
    );
  }

  if (kind === 'sand') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M4 24 C8 13 13 10 16 10 C19 10 24 13 28 24 Z" fill="#e8cd82" stroke="#6e531e" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="13" cy="19" r="1.1" fill="#b58d38" />
        <circle cx="18" cy="17" r="1.1" fill="#b58d38" />
        <circle cx="21" cy="21" r="1.1" fill="#b58d38" />
      </svg>
    );
  }

  if (kind === 'brick') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="4" y="16" width="12" height="7" rx="1" fill="#b84a36" stroke="#4f1c13" strokeWidth="1.8" />
        <rect x="16" y="16" width="12" height="7" rx="1" fill="#c95640" stroke="#4f1c13" strokeWidth="1.8" />
        <rect x="10" y="9" width="12" height="7" rx="1" fill="#d4604a" stroke="#4f1c13" strokeWidth="1.8" />
      </svg>
    );
  }

  if (kind === 'cement') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="7" y="7" width="18" height="20" rx="3" fill="#c7c2b8" stroke="#3c3a35" strokeWidth="2" />
        <rect x="10" y="12" width="12" height="8" rx="1.5" fill="#7d8790" />
        <line x1="12" y1="16" x2="20" y2="16" stroke="#f3f4f6" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'asphalt') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <polygon points="5,24 10,8 22,8 27,24" fill="#3a4047" stroke="#16191c" strokeWidth="2" strokeLinejoin="round" />
        <line x1="16" y1="11" x2="16" y2="15" stroke="#f7c948" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="16" y1="18.5" x2="16" y2="22" stroke="#f7c948" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'nails') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="11" y1="8" x2="11" y2="25" stroke="#aeb8c2" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="8" y1="8" x2="14" y2="8" stroke="#333b42" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="21" y1="10" x2="21" y2="26" stroke="#c5cfd9" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="18" y1="10" x2="24" y2="10" stroke="#333b42" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'glass') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="6" y="6" width="20" height="20" rx="2.5" fill="#9bdcf7" stroke="#235570" strokeWidth="2" />
        <line x1="10" y1="14" x2="16" y2="8" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="14" y1="22" x2="22" y2="14" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'roof_shingles') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <polygon points="4,16 16,6 28,16 28,25 4,25" fill="#9c3f32" stroke="#451913" strokeWidth="2" strokeLinejoin="round" />
        <line x1="6" y1="18" x2="26" y2="18" stroke="#5e2219" strokeWidth="1.8" />
        <line x1="6" y1="22" x2="26" y2="22" stroke="#5e2219" strokeWidth="1.8" />
      </svg>
    );
  }

  if (kind === 'iron_bar') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <polygon points="5,21 11,11 27,11 21,21" fill="#7c8791" stroke="#262c32" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="11,11 27,11 25,14 9,14" fill="#b4bfc9" />
      </svg>
    );
  }

  if (kind === 'rope') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="16" cy="16" r="9" fill="none" stroke="#c7a05e" strokeWidth="5.2" />
        <circle cx="16" cy="16" r="9" fill="none" stroke="#5e431c" strokeWidth="1.6" strokeDasharray="3 3" />
      </svg>
    );
  }

  if (kind === 'paint') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="8" y="10" width="16" height="16" rx="2.5" fill="#e5e7eb" stroke="#2d343b" strokeWidth="2" />
        <path d="M8 10 H24 V15 C22 17 20 14 18 16 C16 18 14 15 12 17 C10 18 8 15 8 15 Z" fill="#e0533c" />
        <path d="M10 10 C10 5 22 5 22 10" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // --- STAGE 8: DIGGING, FORESTRY TOOLS & FINDS ---
  if (kind === 'shovel') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="8" y1="24" x2="21" y2="11" stroke="#3c2210" strokeWidth="5.2" strokeLinecap="round" />
        <line x1="8" y1="24" x2="21" y2="11" stroke="#b97b42" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M20 7 L26 13 L23 17 C20.5 18.5 18 17 17 14 Z" fill="#a8b4be" stroke="#263038" strokeWidth="2" strokeLinejoin="round" />
        <path d="M6 26 L10 22" stroke="#5c3518" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'steel_axe') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="7" y1="26" x2="21" y2="9" stroke="#2e1b0e" strokeWidth="5.4" strokeLinecap="round" />
        <line x1="7" y1="26" x2="21" y2="9" stroke="#8a5228" strokeWidth="3" strokeLinecap="round" />
        <path d="M16 7 L25.5 5 C28 9.5 27 16 22 19 L15 12 Z" fill="#d5e2ec" stroke="#1e2a34" strokeWidth="2" strokeLinejoin="round" />
        <path d="M24.5 7 C26 10.5 25.5 14.5 22.5 17" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="19" cy="11.5" r="1.4" fill="#e0642c" />
      </svg>
    );
  }

  if (kind === 'chainsaw') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="4" y="13" width="12" height="10" rx="2.5" fill="#e05824" stroke="#541e09" strokeWidth="2" />
        <path d="M6 13 V9.5 H13 V13" fill="none" stroke="#282f36" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M16 15 H27 C29 15 29.5 21 27 21 H16 Z" fill="#c7d2dc" stroke="#263038" strokeWidth="2" strokeLinejoin="round" />
        <line x1="18" y1="18" x2="26" y2="18" stroke="#525d68" strokeWidth="1.6" strokeDasharray="2 2" />
      </svg>
    );
  }

  if (kind === 'soil') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M4 24 C7 13 12 10 16 10 C20 10 25 13 28 24 Z" fill="#7c5230" stroke="#3c2411" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="12.5" cy="18.5" r="1.4" fill="#52331b" />
        <circle cx="18.5" cy="16.5" r="1.3" fill="#9c6c42" />
        <circle cx="21" cy="21" r="1.4" fill="#52331b" />
      </svg>
    );
  }

  if (kind === 'clay') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M6 22 C5 15 10 9 17 9 C24 9 27 14 26 21 C25 25 19 26 13 25.5 C9 25 6.5 24 6 22 Z" fill="#c26b46" stroke="#5c2a17" strokeWidth="2" />
        <path d="M11 14 C13 12.5 16 12.2 18.5 13" fill="none" stroke="#e39978" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'branch') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M6 25 L24 8" stroke="#6e4522" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M14 17 L11 10" stroke="#6e4522" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M19 13 L25 14" stroke="#6e4522" strokeWidth="2.6" strokeLinecap="round" />
        <ellipse cx="25.5" cy="8.5" rx="3.2" ry="2" transform="rotate(-25 25.5 8.5)" fill="#5fa34b" stroke="#274f1e" strokeWidth="1.2" />
      </svg>
    );
  }

  if (kind === 'resin') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M16 5 C16 5 9 13.5 9 19 A7 7 0 0 0 23 19 C23 13.5 16 5 16 5 Z" fill="#e89a25" stroke="#6e3e08" strokeWidth="2" strokeLinejoin="round" />
        <path d="M13 18.5 A3.2 3.2 0 0 0 15.5 22" fill="none" stroke="#fff0b8" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'birds_nest') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <ellipse cx="16" cy="20" rx="11" ry="6.2" fill="#9c6c3b" stroke="#4a2e14" strokeWidth="2" />
        <ellipse cx="16" cy="17.5" rx="8.5" ry="3.8" fill="#6e4622" />
        <ellipse cx="13.5" cy="17" rx="2.4" ry="3" fill="#9bd8f0" stroke="#386a80" strokeWidth="1.2" />
        <ellipse cx="18.2" cy="17.2" rx="2.4" ry="3" fill="#a8e2f7" stroke="#386a80" strokeWidth="1.2" />
      </svg>
    );
  }

  if (kind === 'old_bottle') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect x="13" y="5" width="6" height="5" rx="1" fill="#b8844c" stroke="#4a2c14" strokeWidth="1.5" />
        <path d="M13 10 H19 L22 15 V25 C22 26.2 21 27 19.8 27 H12.2 C11 27 10 26.2 10 25 V15 Z" fill="#77b89c" stroke="#234d3c" strokeWidth="2" strokeLinejoin="round" />
        <line x1="13" y1="16" x2="13" y2="23" stroke="#ccf2e0" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'fossil') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <circle cx="16" cy="16" r="10.5" fill="#d9ccb0" stroke="#5c4d38" strokeWidth="2" />
        <path d="M16 16 C16 13.5 19 13.5 19 16 C19 19.5 14 20.5 12.5 17 C11 13 15 9.5 19.5 10.5 C23.5 11.5 24 17 22 20.5" fill="none" stroke="#6e5a3e" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'worms') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <path d="M6 21 C9 14 14 14 16 18 C18 22 23 22 26 14" fill="none" stroke="#d97b82" strokeWidth="4" strokeLinecap="round" />
        <path d="M6 21 C9 14 14 14 16 18 C18 22 23 22 26 14" fill="none" stroke="#80353b" strokeWidth="1" strokeDasharray="2 3" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'tree_sapling') {
    return (
      <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <line x1="16" y1="27" x2="16" y2="12" stroke="#6e4522" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M16 18 C10 17 8 12 11 9 C14 10 16 13 16 16 Z" fill="#63a84f" stroke="#25521b" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M16 15 C22 14 24 9 21 6 C18 7 16 10 16 13 Z" fill="#77bd60" stroke="#25521b" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M11 27 H21" stroke="#7a502c" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M9 12 C9 5, 23 5, 23 12"
        fill="none"
        stroke="#393f47"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect x="13" y="5.5" width="6" height="2.6" rx="1.2" fill="#c9965c" stroke="#3e2412" strokeWidth="1.2" />
      <polygon
        points="7,11 25,11 22.5,26 9.5,26"
        fill="#b8c4ce"
        stroke="#2d343b"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <line x1="9.2" y1="21" x2="22.8" y2="21" stroke="#c93b2b" strokeWidth="2.4" />
      <line x1="7" y1="11.5" x2="25" y2="11.5" stroke="#ffffff" strokeWidth="1.4" />
    </svg>
  );
};

/** Distinct low-poly side-profile SVG silhouettes for all 6 Stage 5 farm animals. */
export const AnimalIcon: React.FC<{ species: string; className?: string }> = ({
  species,
  className = 'w-11 h-11',
}) => {
  if(species==='duck')return <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
    <path d="M4 19Q13 22 23 17V13H31V23Q31 33 18 33Q6 32 4 19" fill="#f6e3bb" stroke="#543b26" strokeWidth="2"/>
    <circle cx="27" cy="13" r="7" fill="#32725b" stroke="#543b26" strokeWidth="2"/><circle cx="30" cy="12" r="1.4"/>
    <path d="M32 14L39 16L32 18" fill="#ffb542"/><path d="M8 23Q23 18 22 26Q17 31 8 23" fill="#906041"/>
  </svg>
  if(species==='goat')return <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
    <path d="M14 16Q3 6 6 3L18 13M26 16Q37 6 34 3L22 13" fill="#cd9856" stroke="#543b26" strokeWidth="2"/>
    <path d="M11 14L2 16L10 21L16 30L20 36L24 30L30 21L38 16L29 14Q20 7 11 14Z" fill="#f4dfba" stroke="#543b26" strokeWidth="2"/>
    <circle cx="14" cy="19" r="2"/><circle cx="26" cy="19" r="2"/><ellipse cx="20" cy="26" rx="4" ry="2" fill="#d39277"/>
  </svg>
  if (species === 'chicken') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <ellipse cx="19" cy="23" rx="9" ry="7" fill="#fffaf0" stroke="#4d3a27" strokeWidth="2" />
        <circle cx="26" cy="14" r="5" fill="#fffaf0" stroke="#4d3a27" strokeWidth="2" />
        <polygon points="30.5,14 35,16 30.5,17.5" fill="#f0a22e" stroke="#663c07" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M24 9.5 L25.5 6.5 L27.5 9.5 L29.5 7.5 L29.5 11" fill="#d93829" stroke="#5c140e" strokeWidth="1.2" strokeLinejoin="round" />
        <circle cx="27.5" cy="13.5" r="1.2" fill="#221912" />
        <line x1="17" y1="29.5" x2="17" y2="35" stroke="#e89423" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="22" y1="29.5" x2="22" y2="35" stroke="#e89423" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (species === 'sheep') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <line x1="13" y1="26" x2="13" y2="35" stroke="#362c25" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="25" y1="26" x2="25" y2="35" stroke="#362c25" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="13" cy="21" r="6.5" fill="#f7f2e6" stroke="#5a4c3e" strokeWidth="1.8" />
        <circle cx="20" cy="19" r="7.5" fill="#fffaf0" stroke="#5a4c3e" strokeWidth="1.8" />
        <circle cx="25" cy="22" r="6" fill="#f7f2e6" stroke="#5a4c3e" strokeWidth="1.8" />
        <ellipse cx="30" cy="17.5" rx="4.6" ry="5.2" fill="#3a3029" stroke="#1e1712" strokeWidth="1.8" />
        <circle cx="31.5" cy="16.5" r="1.2" fill="#ffffff" />
      </svg>
    );
  }
  if (species === 'pig') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <line x1="13" y1="27" x2="13" y2="35" stroke="#b55d6d" strokeWidth="3" strokeLinecap="round" />
        <line x1="26" y1="27" x2="26" y2="35" stroke="#b55d6d" strokeWidth="3" strokeLinecap="round" />
        <rect x="8" y="15" width="21" height="13" rx="6.5" fill="#f49fae" stroke="#6b2e3a" strokeWidth="2" />
        <circle cx="29" cy="18" r="5.5" fill="#f49fae" stroke="#6b2e3a" strokeWidth="2" />
        <ellipse cx="34.5" cy="19.5" rx="3" ry="2.4" fill="#e6798e" stroke="#6b2e3a" strokeWidth="1.5" />
        <circle cx="29.5" cy="16.5" r="1.2" fill="#26171a" />
      </svg>
    );
  }
  if (species === 'cow') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <line x1="11" y1="26" x2="11" y2="36" stroke="#2c241d" strokeWidth="3" strokeLinecap="round" />
        <line x1="25" y1="26" x2="25" y2="36" stroke="#2c241d" strokeWidth="3" strokeLinecap="round" />
        <rect x="7" y="14" width="22" height="13.5" rx="4.5" fill="#fbf8f1" stroke="#30261e" strokeWidth="2" />
        <circle cx="14" cy="19" r="3.6" fill="#2e2723" />
        <circle cx="22" cy="23" r="2.6" fill="#2e2723" />
        <rect x="27" y="11" width="9" height="9" rx="3" fill="#fbf8f1" stroke="#30261e" strokeWidth="2" />
        <rect x="29" y="16" width="7" height="4.5" rx="2" fill="#f2b2b8" stroke="#5e3238" strokeWidth="1.4" />
        <line x1="29" y1="11" x2="27.5" y2="7.5" stroke="#d9c69e" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="33.5" y1="11" x2="35" y2="7.5" stroke="#d9c69e" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (species === 'horse') {
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <line x1="12" y1="25" x2="11" y2="36" stroke="#592e14" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="24" y1="25" x2="25" y2="36" stroke="#592e14" strokeWidth="2.8" strokeLinecap="round" />
        <rect x="9" y="16" width="18" height="10" rx="4" fill="#9c5528" stroke="#3d1e0b" strokeWidth="2" />
        <path d="M23 18 L28 8 L35 11 L33 16 L27 16 L26 22 Z" fill="#9c5528" stroke="#3d1e0b" strokeWidth="2" strokeLinejoin="round" />
        <path d="M23 14 L27 7" stroke="#2c170b" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M9 18 L5 26" stroke="#2c170b" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }
  // dog
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <line x1="13" y1="26" x2="13" y2="35" stroke="#8f5d28" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="24" y1="26" x2="24" y2="35" stroke="#8f5d28" strokeWidth="2.8" strokeLinecap="round" />
      <rect x="9" y="18" width="18" height="9.5" rx="4.5" fill="#d99a4a" stroke="#4f2e0f" strokeWidth="2" />
      <circle cx="28" cy="15.5" r="5.5" fill="#d99a4a" stroke="#4f2e0f" strokeWidth="2" />
      <polygon points="24,11 26,6.5 29,10.5" fill="#7d4a1b" stroke="#42250b" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="33.5" cy="16.5" r="1.8" fill="#241911" />
      <path d="M9 19 L5 13" stroke="#d99a4a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
};

/** Distinct low-poly side-profile SVG silhouettes for all 7 drivable ranch vehicles. */
export const VehicleSilhouetteIcon: React.FC<{ vehicleId: string; className?: string }> = ({
  vehicleId,
  className = 'w-14 h-10',
}) => {
  if (vehicleId === 'small_tractor') {
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        <rect x="28" y="13" width="22" height="12" rx="2.5" fill="#3d8c42" stroke="#193b1c" strokeWidth="2" />
        <rect x="14" y="10" width="15" height="15" rx="2" fill="#3d8c42" stroke="#193b1c" strokeWidth="2" />
        <line x1="16" y1="10" x2="16" y2="5" stroke="#2d343b" strokeWidth="2.2" />
        <line x1="16" y1="5" x2="26" y2="5" stroke="#2d343b" strokeWidth="2.2" />
        <rect x="40" y="7" width="3" height="7" fill="#3a4149" />
        <circle cx="20" cy="28" r="8.5" fill="#2c3138" stroke="#121518" strokeWidth="2" />
        <circle cx="20" cy="28" r="3.6" fill="#f7c948" />
        <circle cx="46" cy="30" r="5.5" fill="#2c3138" stroke="#121518" strokeWidth="2" />
        <circle cx="46" cy="30" r="2.2" fill="#f7c948" />
      </svg>
    );
  }
  if (vehicleId === 'large_tractor') {
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        <rect x="30" y="11" width="24" height="14" rx="2.5" fill="#c93628" stroke="#52140d" strokeWidth="2" />
        <rect x="11" y="5" width="20" height="20" rx="2.5" fill="#c93628" stroke="#52140d" strokeWidth="2" />
        <rect x="14" y="8" width="14" height="8" rx="1.5" fill="#9ed8f8" stroke="#25485c" strokeWidth="1.4" />
        <circle cx="19" cy="28" r="9.5" fill="#282d33" stroke="#121518" strokeWidth="2" />
        <circle cx="19" cy="28" r="4" fill="#e6c484" />
        <circle cx="48" cy="29" r="7" fill="#282d33" stroke="#121518" strokeWidth="2" />
        <circle cx="48" cy="29" r="3" fill="#e6c484" />
      </svg>
    );
  }
  if (vehicleId === 'pickup') {
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        <rect x="7" y="17" width="22" height="10" rx="1.5" fill="#3574b8" stroke="#143254" strokeWidth="2" />
        <path d="M28 17 L32 9 L44 9 L48 17 H57 V27 H28 Z" fill="#3574b8" stroke="#143254" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="33,11 43,11 46,17 31,17" fill="#a8defc" stroke="#1c4460" strokeWidth="1.3" />
        <circle cx="18" cy="29" r="6" fill="#2c3138" stroke="#121518" strokeWidth="2" />
        <circle cx="18" cy="29" r="2.4" fill="#d9e2ea" />
        <circle cx="48" cy="29" r="6" fill="#2c3138" stroke="#121518" strokeWidth="2" />
        <circle cx="48" cy="29" r="2.4" fill="#d9e2ea" />
      </svg>
    );
  }
  if (vehicleId === 'farm_truck') {
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        <rect x="6" y="12" width="32" height="14" rx="2" fill="#c9965c" stroke="#472a13" strokeWidth="2" />
        <line x1="6" y1="18" x2="38" y2="18" stroke="#6e441f" strokeWidth="1.8" />
        <path d="M38 10 H52 L58 17 V26 H38 Z" fill="#d95b2b" stroke="#59200a" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="42,13 51,13 55,18 42,18" fill="#a8defc" stroke="#1c4460" strokeWidth="1.3" />
        <circle cx="16" cy="29" r="6.5" fill="#282d33" stroke="#121518" strokeWidth="2" />
        <circle cx="28" cy="29" r="6.5" fill="#282d33" stroke="#121518" strokeWidth="2" />
        <circle cx="49" cy="29" r="6.5" fill="#282d33" stroke="#121518" strokeWidth="2" />
      </svg>
    );
  }
  if (vehicleId === 'combine_harvester') {
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        <rect x="10" y="9" width="32" height="17" rx="2.5" fill="#f0bd35" stroke="#694b08" strokeWidth="2" />
        <rect x="33" y="6" width="11" height="11" rx="2" fill="#9ed8f8" stroke="#1c4460" strokeWidth="1.6" />
        <polygon points="42,19 59,23 59,30 42,27" fill="#c93628" stroke="#52140d" strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="57" cy="26" r="4.5" fill="#f7d560" stroke="#694b08" strokeWidth="1.5" />
        <circle cx="34" cy="29" r="7.5" fill="#282d33" stroke="#121518" strokeWidth="2" />
        <circle cx="16" cy="30" r="5.2" fill="#282d33" stroke="#121518" strokeWidth="2" />
      </svg>
    );
  }
  if (vehicleId === 'quad_bike') {
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        <path d="M14 22 L24 16 H40 L48 22 Z" fill="#e06824" stroke="#5c2507" strokeWidth="2" strokeLinejoin="round" />
        <line x1="38" y1="16" x2="42" y2="10" stroke="#2d343b" strokeWidth="2.8" strokeLinecap="round" />
        <rect x="23" y="14" width="11" height="4" rx="1.5" fill="#2d343b" />
        <circle cx="18" cy="28" r="6.5" fill="#282d33" stroke="#121518" strokeWidth="2" />
        <circle cx="46" cy="28" r="6.5" fill="#282d33" stroke="#121518" strokeWidth="2" />
      </svg>
    );
  }
  if (vehicleId === 'tree_cutter_machine') {
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        <rect x="10" y="14" width="28" height="12" rx="2.5" fill="#d97a26" stroke="#592e0a" strokeWidth="2" />
        <rect x="18" y="6" width="15" height="10" rx="2" fill="#9ed8f8" stroke="#25485c" strokeWidth="1.8" />
        <line x1="38" y1="16" x2="54" y2="19" stroke="#363d45" strokeWidth="3.6" strokeLinecap="round" />
        <circle cx="55" cy="21" r="6" fill="#cfd8e0" stroke="#263038" strokeWidth="2" strokeDasharray="3 2" />
        <circle cx="17" cy="29" r="6.8" fill="#282d33" stroke="#121518" strokeWidth="2" />
        <circle cx="33" cy="29" r="6.8" fill="#282d33" stroke="#121518" strokeWidth="2" />
      </svg>
    );
  }
  // horse_cart
  return (
    <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
      <rect x="7" y="14" width="24" height="11" rx="1.5" fill="#b8844c" stroke="#472a13" strokeWidth="2" />
      <line x1="31" y1="20" x2="43" y2="18" stroke="#5e3a1a" strokeWidth="2.2" />
      <rect x="41" y="13" width="13" height="8" rx="2.5" fill="#8b4d28" stroke="#3b1d0d" strokeWidth="1.8" />
      <path d="M51 14 L56 8 L59 10 L55 17" fill="#8b4d28" stroke="#3b1d0d" strokeWidth="1.6" strokeLinejoin="round" />
      <line x1="43" y1="21" x2="43" y2="33" stroke="#6b391b" strokeWidth="2.6" strokeLinecap="round" />
      <line x1="52" y1="21" x2="53" y2="33" stroke="#6b391b" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="19" cy="28" r="7.2" fill="none" stroke="#5c3718" strokeWidth="2.6" />
      <circle cx="19" cy="28" r="2" fill="#e6c484" />
    </svg>
  );
};

/** Custom SVG category icons for the 6 Stage 6 Build Menu tabs. */
export const BuildCategoryIcon: React.FC<{ category: string; className?: string }> = ({
  category,
  className = 'w-5 h-5',
}) => {
  if (category === 'roads') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="4,21 9,3 15,3 20,21" fill="#6b7280" stroke="#1f2937" strokeWidth="1.7" strokeLinejoin="round" />
        <line x1="12" y1="6" x2="12" y2="10" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
        <line x1="12" y1="14" x2="12" y2="18" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (category === 'houses') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="3,11 12,3 21,11" fill="#d95b2b" stroke="#3e2010" strokeWidth="1.7" strokeLinejoin="round" />
        <rect x="6" y="11" width="12" height="10" rx="1" fill="#f3dfc1" stroke="#3e2010" strokeWidth="1.7" />
        <rect x="10" y="15" width="4" height="6" fill="#8b5a2b" />
      </svg>
    );
  }
  if (category === 'farm_buildings') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="3,12 7,5 12,3 17,5 21,12 20,21 4,21" fill="#b83428" stroke="#3d140f" strokeWidth="1.7" strokeLinejoin="round" />
        <rect x="9" y="13" width="6" height="8" fill="#f5ede0" stroke="#3d140f" strokeWidth="1.2" />
        <line x1="9" y1="13" x2="15" y2="21" stroke="#b83428" strokeWidth="1.3" />
        <line x1="15" y1="13" x2="9" y2="21" stroke="#b83428" strokeWidth="1.3" />
      </svg>
    );
  }
  if (category === 'fences') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect x="4" y="6" width="3.5" height="14" rx="1" fill="#c9935b" stroke="#3e2412" strokeWidth="1.5" />
        <rect x="10.25" y="6" width="3.5" height="14" rx="1" fill="#c9935b" stroke="#3e2412" strokeWidth="1.5" />
        <rect x="16.5" y="6" width="3.5" height="14" rx="1" fill="#c9935b" stroke="#3e2412" strokeWidth="1.5" />
        <line x1="3" y1="11" x2="21" y2="11" stroke="#a6723e" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="3" y1="16" x2="21" y2="16" stroke="#a6723e" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (category === 'decoration') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <line x1="12" y1="12" x2="12" y2="21" stroke="#4c8c42" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="12" cy="8.5" r="3" fill="#fde047" stroke="#6b4b08" strokeWidth="1.4" />
        <circle cx="8.5" cy="8.5" r="2.2" fill="#f472b6" />
        <circle cx="15.5" cy="8.5" r="2.2" fill="#f472b6" />
        <circle cx="12" cy="5.2" r="2.2" fill="#f472b6" />
        <circle cx="12" cy="11.8" r="2.2" fill="#f472b6" />
      </svg>
    );
  }
  // utilities
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M13 2 L5 13 H12 L11 22 L19 11 H12 Z" fill="#f7c948" stroke="#5c3807" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
};


