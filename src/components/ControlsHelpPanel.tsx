import React from 'react';

interface ControlsHelpPanelProps {
  compact?: boolean;
  onClose?: () => void;
}

const CONTROL_ROWS: { keyLabel: string; desc: string }[] = [
  { keyLabel: 'WASD / Arrows + Shift', desc: 'Walk, sprint, herd animals, or drive' },
  { keyLabel: 'Hold LMB (Ground)', desc: 'Optional click-to-walk / DIY build' },
  { keyLabel: 'Left Click', desc: 'Use tool (Hoe/Axe/Pick), care, inspect' },
  { keyLabel: 'B', desc: 'Open / close Build Menu (64 pieces)' },
  { keyLabel: 'X / R / Wheel (Build)', desc: 'Grid snap / Rotate 15°–90° / Zoom' },
  { keyLabel: 'Right Click / Esc', desc: 'Cancel build placement or active tool' },
  { keyLabel: 'E (or Double-E)', desc: 'Shops / Craft / Gates / Pet (2×E Name)' },
  { keyLabel: 'K / I / Tab', desc: 'Ranch Book / 36-slot backpack' },
  { keyLabel: 'F / Hold F (0.6s)', desc: 'Board vehicle / Hold F to get off' },
  { keyLabel: 'Space / Q / L / G / R', desc: 'Brake / Horn / Lights / Hitch / Lift' },
  { keyLabel: '1–9 / Ctrl + Wheel', desc: 'Select hotbar slot' },
  { keyLabel: 'F3 / ` (Backtick)', desc: 'Debug info / dev console' },
];

export const ControlsHelpPanel: React.FC<ControlsHelpPanelProps> = ({ compact = false, onClose }) => {
  return (
    <section
      aria-label="Controls Help"
      data-ui-interactive="true"
      className={`pointer-events-auto rounded-2xl border-2 border-[#e6c484]/75 bg-[#2d1e13]/92 text-[#fff6e5] shadow-[0_12px_28px_rgba(18,10,4,0.48)] ${
        compact ? 'w-[310px] p-3.5' : 'w-[340px] p-4'
      }`}
    >
      <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-[#e6c484]/25">
        <h2 className="font-['Fredoka'] text-sm font-semibold tracking-wider uppercase text-[#f7cc64]">
          Ranch Controls
        </h2>
        {onClose && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            aria-label="Close Controls Help"
            className="px-2 py-0.5 rounded-lg bg-[#4a3220] hover:bg-[#5e4028] text-[#f6e3be] text-xs font-bold transition-colors cursor-pointer"
          >
            H / Close
          </button>
        )}
      </div>

      <dl className="space-y-1.5 text-[12px]">
        {CONTROL_ROWS.map((row) => (
          <div key={row.keyLabel} className="flex items-center justify-between gap-2">
            <dt className="px-1.5 py-0.5 rounded-md bg-[#462f1d] border border-[#e6c484]/30 text-[#ffe3a3] font-bold text-[10.5px] whitespace-nowrap">
              {row.keyLabel}
            </dt>
            <dd className="text-[#f4e8d3] text-right font-semibold leading-tight">{row.desc}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
