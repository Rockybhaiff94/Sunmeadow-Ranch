import React from 'react';
import { DEFAULT_CONTROLS, formatKeyCode, type ControlSettings } from '../game/settings';

interface ControlsHelpPanelProps {
  compact?: boolean;
  controls?: ControlSettings;
  onClose?: () => void;
}

export const ControlsHelpPanel: React.FC<ControlsHelpPanelProps> = ({
  compact = false,
  controls = DEFAULT_CONTROLS,
  onClose,
}) => {
  const kb = controls.keybinds;
  const moveKeys = `${formatKeyCode(kb.moveForward)}/${formatKeyCode(kb.moveLeft)}/${formatKeyCode(
    kb.moveBack
  )}/${formatKeyCode(kb.moveRight)}`;

  const rows: { keyLabel: string; desc: string }[] = [
    { keyLabel: `${moveKeys} / Arrows`, desc: 'Walk, sprint (Shift), herd, or drive' },
    {
      keyLabel: controls.clickAndHoldMove ? 'Hold LMB (Ground)' : 'Left Click',
      desc: controls.clickAndHoldMove
        ? 'Walk toward cursor, dig/chop, or DIY build'
        : 'Use tool (Hoe/Shovel/Axe/Pick) & care',
    },
    ...(controls.mouseDragJoystick
      ? [{ keyLabel: 'Hold RMB + Drag', desc: 'Optional drag joystick movement' }]
      : []),
    {
      keyLabel: 'V',desc:'Switch driving view',
    },
    {
      keyLabel: `${formatKeyCode(kb.cameraRotLeft)}/${formatKeyCode(kb.cameraRotRight)} · MMB / Alt+Drag`,
      desc: 'Orbit camera 360° smoothly',
    },
    { keyLabel: formatKeyCode(kb.landMap), desc: 'World atlas and ranch land' },
    { keyLabel: formatKeyCode(kb.buildMenu), desc: 'Build · Farm plots, fences and roads' },
    { keyLabel: `${formatKeyCode(kb.interact)} (or 2×${formatKeyCode(kb.interact)})`, desc: 'Shops / Gates / Villagers / Pet' },
    {
      keyLabel: `${formatKeyCode(kb.ranchBook)} / ${formatKeyCode(kb.inventory)}`,
      desc: 'Ranch Book / 36-slot backpack',
    },
    { keyLabel: `${formatKeyCode(kb.vehicle)} / Hold ${formatKeyCode(kb.vehicle)}`, desc: 'Flashlight / Hold 0.6s to board or exit' },
    {
      keyLabel: `${formatKeyCode(kb.headlights)} / ${formatKeyCode(kb.drop)} / N`,
      desc: 'Lantern & Lights / Drop item / Mute',
    },
    {
      keyLabel: `${formatKeyCode(kb.horn)} / ${formatKeyCode(kb.attach)} / ${formatKeyCode(kb.raiseLower)}`,
      desc: 'Horn / Hitch / Lift attachment',
    },
    { keyLabel: '1–9 / Wheel', desc: 'Select hotbar / Zoom camera' },
    { keyLabel: 'F3 / F6 / `', desc: 'Debug / 3D Model Viewer / Console' },
  ];

  return (
    <section
      aria-label="Controls Help"
      data-ui-interactive="true"
      className={`pointer-events-auto storybook-panel rounded-2xl ${
        compact ? 'w-[310px] p-3.5' : 'w-[348px] p-4'
      }`}
    >
      <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-[#d4b68c]">
        <h2 className="font-storybook text-sm font-bold tracking-wide text-[#5a3920]">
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
            className="px-2 py-0.5 rounded-lg bg-[#efe0c2] hover:bg-[#e3cfa7] border border-[#b89365] text-[#593a21] text-xs font-extrabold transition-colors cursor-pointer"
          >
            H / Close
          </button>
        )}
      </div>

      <dl className="space-y-1.5 text-[12px]">
        {rows.map((row) => (
          <div key={row.keyLabel} className="flex items-center justify-between gap-2">
            <dt className="px-1.5 py-0.5 rounded-md bg-[#efe0c2] border border-[#c8a577] text-[#593a21] font-extrabold text-[10.5px] whitespace-nowrap">
              {row.keyLabel}
            </dt>
            <dd className="text-[#5e4128] text-right font-bold leading-tight">{row.desc}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
