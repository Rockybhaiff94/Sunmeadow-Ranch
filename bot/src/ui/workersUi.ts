import {
  FARM_JOB_SPECS,
  WORKER_TIER_SPECS,
  type FarmWorkerId,
} from '../../../shared/gameRules';
import { discordAvatarUrl } from '../discordApi';
import {
  computeShiftFee,
  type WorkersOverview,
} from '../services/workers';
import { ButtonStyle } from '../types';
import {
  RANCH_COLORS,
  actionRow,
  button,
  container,
  section,
  separator,
  stringSelect,
  text,
  thumbnail,
} from './v2';

function formatShiftLine(
  workerId: FarmWorkerId,
  label: string,
  overview: WorkersOverview,
  nowMs: number
): string {
  const active = overview.activeShifts.find((s) => s.worker_id === workerId);
  const auto = overview.autoRules[workerId];
  const stat = overview.stats[workerId];
  const hiredBadge =
    workerId === 'builders' || overview.hiredJobs.includes(workerId) ? '✅ Hired' : '🔓 First shift unlocks on ranch';
  const autoBadge = auto?.enabled ? '🔄 Auto ON' : '⏸️ Auto OFF';

  if (active) {
    const endUnix = Math.floor(active.ends_at / 1000);
    const statusLabel =
      active.status === 'ready' || active.ends_at <= nowMs
        ? `🎁 **READY TO COLLECT** (+$${active.reward_coins}, +${active.reward_xp} XP)`
        : `⏳ Working (ends <t:${endUnix}:R>) • Est +$${active.reward_coins}`;
    return `**${label}** (${hiredBadge} • ${autoBadge})\n${statusLabel} • Completed: ${stat.completedShifts} ($${stat.totalCoins.toLocaleString()})`;
  }

  return `**${label}** (${hiredBadge} • ${autoBadge})\nIdle • Completed shifts: ${stat.completedShifts} ($${stat.totalCoins.toLocaleString()} earned)`;
}

export function renderWorkersV2(
  overview: WorkersOverview,
  opts?: { notice?: string; showHistory?: boolean; nowMs?: number }
) {
  const now = opts?.nowMs ?? Date.now();
  const displayName = overview.profile.global_name || overview.profile.username;
  const readyCount = overview.activeShifts.filter(
    (s) => s.status === 'ready' || s.ends_at <= now
  ).length;
  const runningShifts = overview.activeShifts.filter(
    (s) => s.status === 'running' && s.ends_at > now
  );

  const waterCost = computeShiftFee('water', 120, 1, overview.hiredJobs.includes('water')).fee;
  const harvestCost = computeShiftFee('harvest', 120, 1, overview.hiredJobs.includes('harvest')).fee;
  const builderCost = computeShiftFee('builders', 120, 2, true).fee;

  if (opts?.showHistory) {
    const histLines =
      overview.recentHistory.length > 0
        ? overview.recentHistory
            .map((h) => {
              const name =
                h.worker_id === 'water'
                  ? FARM_JOB_SPECS.water.name
                  : h.worker_id === 'harvest'
                    ? FARM_JOB_SPECS.harvest.name
                    : WORKER_TIER_SPECS[h.tier]?.label ?? 'Builders';
              const badge = h.status === 'collected' ? '✅' : '🚫';
              const ts = Math.floor((h.collected_at ?? h.ends_at) / 1000);
              return `${badge} **${name}** (${h.duration_min}m) — +$${h.reward_coins} / +${h.reward_xp} XP (<t:${ts}:R>)`;
            })
            .join('\n')
        : 'No completed or cancelled worker shifts yet.';

    return [
      container(
        [
          section(
            [
              `### 📋 ${displayName}'s Worker Shift History`,
              `Wallet: **$${overview.wallet.coins.toLocaleString()}** • Last 8 finished/reassigned shifts`,
            ],
            thumbnail(discordAvatarUrl(overview.profile.discord_id, overview.profile.avatar_hash))
          ),
          separator(true, 1),
          text(histLines),
          separator(true, 1),
          actionRow([
            button({ customId: 'wrk:home', label: 'Back to Dispatch', style: ButtonStyle.PRIMARY, emoji: '🧑‍🌾' }),
          ]),
        ],
        { accentColor: RANCH_COLORS.soil }
      ),
    ];
  }

  const assignOptions = [
    {
      label: `June (Irrigation) — 2h Shift ($${waterCost})`,
      value: 'water:120:1',
      description: FARM_JOB_SPECS.water.detail.slice(0, 95),
    },
    {
      label: `June (Irrigation) — 4h Shift ($${computeShiftFee('water', 240, 1, overview.hiredJobs.includes('water')).fee})`,
      value: 'water:240:1',
      description: 'Double irrigation shift',
    },
    {
      label: `Rowan (Harvest) — 2h Shift ($${harvestCost})`,
      value: 'harvest:120:1',
      description: FARM_JOB_SPECS.harvest.detail.slice(0, 95),
    },
    {
      label: `Rowan (Harvest) — 4h Shift ($${computeShiftFee('harvest', 240, 1, overview.hiredJobs.includes('harvest')).fee})`,
      value: 'harvest:240:1',
      description: 'Double harvest + chest crop bundle',
    },
    {
      label: `1 Builder Crew — 2h Shift ($${WORKER_TIER_SPECS[1].fee})`,
      value: 'builders:120:1',
      description: '1.0x ranch construction speed',
    },
    {
      label: `2 Builder Crew — 2h Shift ($${builderCost})`,
      value: 'builders:120:2',
      description: '1.75x ranch construction speed',
    },
    {
      label: `3 Builder Crew — 4h Shift ($${computeShiftFee('builders', 240, 3, true).fee})`,
      value: 'builders:240:3',
      description: '2.55x max ranch construction speed',
    },
  ];

  const blocks = [
    section(
      [
        `### 🧑‍🌾 ${displayName}'s Ranch Workers`,
        `Wallet: **$${overview.wallet.coins.toLocaleString()}** • Dispatch June, Rowan, or the Builders Crew from Discord!`,
        ...(opts?.notice ? [`> ${opts.notice}`] : []),
      ],
      thumbnail(discordAvatarUrl(overview.profile.discord_id, overview.profile.avatar_hash))
    ),
    separator(true, 1),
    text(
      [
        formatShiftLine('water', '💧 June — Irrigation', overview, now),
        formatShiftLine('harvest', '🌾 Rowan — Harvest', overview, now),
        formatShiftLine('builders', '🔨 Construction Crew', overview, now),
      ].join('\n\n')
    ),
    separator(true, 1),
    actionRow([
      stringSelect({
        customId: 'wrk:assign',
        placeholder: 'Dispatch a worker shift…',
        options: assignOptions,
      }),
    ]),
    actionRow([
      button({
        customId: 'wrk:collect',
        label: readyCount > 0 ? `Collect Ready (${readyCount})` : 'Collect Rewards',
        style: ButtonStyle.SUCCESS,
        emoji: '🎁',
        disabled: readyCount === 0,
      }),
      button({
        customId: 'wrk:auto:water',
        label: `Auto June: ${overview.autoRules.water?.enabled ? 'ON' : 'OFF'}`,
        style: overview.autoRules.water?.enabled ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
      }),
      button({
        customId: 'wrk:auto:harvest',
        label: `Auto Rowan: ${overview.autoRules.harvest?.enabled ? 'ON' : 'OFF'}`,
        style: overview.autoRules.harvest?.enabled ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
      }),
      button({
        customId: 'wrk:auto:builders',
        label: `Auto Crew: ${overview.autoRules.builders?.enabled ? 'ON' : 'OFF'}`,
        style: overview.autoRules.builders?.enabled ? ButtonStyle.PRIMARY : ButtonStyle.SECONDARY,
      }),
      button({
        customId: 'wrk:history',
        label: 'History',
        style: ButtonStyle.SECONDARY,
        emoji: '📋',
      }),
    ]),
  ];

  if (runningShifts.length > 0) {
    blocks.push(
      actionRow(
        runningShifts.slice(0, 3).map((s) =>
          button({
            customId: `wrk:cancel:${s.id}`,
            label: `Reassign/Cancel ${s.worker_id === 'water' ? 'June' : s.worker_id === 'harvest' ? 'Rowan' : 'Crew'}`,
            style: ButtonStyle.DANGER,
          })
        )
      )
    );
  }

  return [container(blocks, { accentColor: RANCH_COLORS.meadow })];
}
