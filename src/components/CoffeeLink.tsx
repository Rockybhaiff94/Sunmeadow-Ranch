import React from 'react';
import { Coffee } from 'lucide-react';

export function CoffeeLink({ compact = false }: { compact?: boolean }) {
  if (location.hostname.endsWith('.discordsays.com') || new URLSearchParams(location.search).has('frame_id')) return null;
  return (
    <a
      href="https://buymeacoffee.com/itsalex0ff5"
      target="_blank"
      rel="noopener noreferrer"
      title="Buy me a coffee"
      aria-label="Buy me a coffee (opens in a new tab)"
      data-ui-interactive="true"
      className="pointer-events-auto inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-[#754521] bg-[#ffda68] px-2.5 text-sm font-extrabold text-[#472b18] shadow-md hover:bg-[#ffe599] focus-visible:outline-2 focus-visible:outline-white"
    >
      <Coffee size={18} aria-hidden="true" />
      {!compact && <span className="hidden sm:inline whitespace-nowrap">Buy me a coffee</span>}
    </a>
  );
}
