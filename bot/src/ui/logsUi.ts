import { discordAvatarUrl } from '../discordApi';
import type { LogCategory, V2MessageComponent } from '../types';
import { ButtonStyle } from '../types';
import {
  RANCH_COLORS,
  actionRow,
  button,
  container,
  section,
  separator,
  text,
  thumbnail,
  v2MessagePayload,
} from './v2';

function formatUnix(ms: unknown): string {
  const num = Number(ms ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 'Unknown';
  const sec = Math.floor(num / 1000);
  return `<t:${sec}:F> (<t:${sec}:R>)`;
}

function formatDurationSec(secondsRaw: unknown): string {
  const sec = Math.max(0, Math.round(Number(secondsRaw ?? 0)));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

function guildIconUrl(guildId: string | null | undefined, iconHash: string | null | undefined): string {
  if (guildId && iconHash && /^\d+$/.test(guildId) && /^[a-zA-Z0-9_-]+$/.test(iconHash)) {
    const ext = iconHash.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/icons/${guildId}/${iconHash}.${ext}?size=128`;
  }
  return 'https://cdn.discordapp.com/embed/avatars/2.png';
}

export function buildLogMessagePayload(
  category: LogCategory,
  payload: Record<string, unknown>,
  snapshot?: { activePlayers: number; totalRegistered: number }
): { flags: number; components: V2MessageComponent[] } {
  const discordId = typeof payload.discordId === 'string' ? payload.discordId : null;
  const username = typeof payload.username === 'string' ? payload.username : 'Rancher';
  const owner = typeof payload.owner === 'string' ? payload.owner : discordId ? `discord:${discordId}` : 'unknown';
  const avatarHash = typeof payload.avatarHash === 'string' ? payload.avatarHash : null;
  const avatar = discordAvatarUrl(discordId, avatarHash);
  const tsText = formatUnix(payload.timestamp);

  let accent: number = RANCH_COLORS.meadow;
  let heading = '📋 Sunmeadow Ranch Activity';
  let bodyLines: string[] = [];

  if (category === 'registrations') {
    accent = RANCH_COLORS.meadow;
    heading = '## 🌱 New user joined';
    bodyLines = [
      `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
      `**Player ID:** \`${owner}\` • **Joined via:** \`${String(payload.source ?? (discordId ? 'discord' : 'web'))}\``,
      `**Joined:** ${tsText}`,
      ...(snapshot
        ? [`**Active Now:** ${snapshot.activePlayers} • **Total Registered Players:** ${snapshot.totalRegistered}`]
        : []),
    ];
  } else if (category === 'sessions') {
    const kind = String(payload.kind ?? payload.event ?? 'session_start');
    if (kind === 'session_start' || kind === 'session_returning') {
      const returning = Boolean(payload.returning) || kind === 'session_returning';
      accent = returning ? RANCH_COLORS.sky : RANCH_COLORS.meadow;
      heading = returning ? '### 👋 Returning Player Joined' : '### 🎮 Player Started Playing';
      bodyLines = [
        `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
        `**Player ID:** \`${owner}\` • **Platform:** \`${String(payload.source ?? 'web')}\``,
        `**Session ID:** \`${String(payload.sessionId ?? '-')}\``,
        `**Started Playing:** ${tsText}`,
        ...(snapshot ? [`**Currently Active:** ${snapshot.activePlayers}`] : []),
      ];
    } else {
      const closeReason = String(payload.closeReason ?? payload.reason ?? 'explicit');
      accent = closeReason === 'timeout' ? RANCH_COLORS.soil : RANCH_COLORS.slate;
      heading =
        closeReason === 'timeout'
          ? '### 🟠 Player Left Game (Inactivity Timeout)'
          : '### 🔴 Player Left Game';
      bodyLines = [
        `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
        `**Player ID:** \`${owner}\` • **Exit Reason:** \`${closeReason}\``,
        `**Session ID:** \`${String(payload.sessionId ?? '-')}\``,
        `**Play Duration:** **${formatDurationSec(payload.durationSec)}** • **Left:** ${tsText}`,
      ];
    }
  } else if (category === 'servers') {
    const guildId = typeof payload.guildId === 'string' ? payload.guildId : '';
    const guildName = typeof payload.guildName === 'string' ? payload.guildName : 'Unknown Server';
    const iconHash = typeof payload.iconHash === 'string' ? payload.iconHash : null;
    const isRemoved = payload.kind === 'guild_removed';
    accent = isRemoved ? RANCH_COLORS.barn : RANCH_COLORS.gold;
    heading = isRemoved ? '### 📤 Server Removed Bot' : '## 🏠 New Server Added Bot';
    const serverDesc = isRemoved
      ? `**${guildName}** removed Sunmeadow Ranch Bot from their server.`
      : `**${guildName}** added Sunmeadow Ranch Bot in their server!`;
    const memberLine =
      payload.memberCount !== undefined && payload.memberCount !== null
        ? `**Approx. Members:** ${Number(payload.memberCount).toLocaleString()} • `
        : '';
    const totalServersLine =
      payload.activeGuildsCount !== undefined
        ? `${memberLine}**Active Servers:** ${Number(payload.activeGuildsCount)}`
        : memberLine.replace(/\s*•\s*$/, '');

    const card = container(
      [
        section(
          [
            heading,
            `${serverDesc}\n**Server ID:** \`${guildId || 'unknown'}\``,
          ],
          thumbnail(guildIconUrl(guildId, iconHash), `${guildName} icon`)
        ),
        separator(true, 1),
        text([totalServersLine, `**Time:** ${tsText}`].filter(Boolean).join('\n')),
      ],
      { accentColor: accent }
    );
    return v2MessagePayload([card], { suppressNotifications: !isRemoved });
  } else if (category === 'commands') {
    accent = RANCH_COLORS.sky;
    heading = `### 🧭 User Action — \`${String(payload.command ?? '/command')}\``;
    bodyLines = [
      `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
      `**Action:** ${String(payload.summary ?? 'Executed bot command')}`,
      ...(payload.guildId ? [`**Server ID:** \`${String(payload.guildId)}\``] : ['**Location:** Direct Message']),
      `**Time:** ${tsText}`,
    ];
  } else if (category === 'milestones') {
    accent = RANCH_COLORS.gold;
    heading = '### 🏅 Player Milestone Achieved';
    bodyLines = [
      `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
      `**Player ID:** \`${owner}\``,
      `**Milestone:** ${String(payload.label ?? payload.milestoneKey ?? 'Progress')}`,
      ...(payload.detail ? [`**Details:** ${String(payload.detail)}`] : []),
      `**Time:** ${tsText}`,
    ];
  } else if (category === 'economy') {
    accent = RANCH_COLORS.gold;
    heading = '### 🪙 Ranch Economy Transaction';
    const delta = Number(payload.delta ?? 0);
    const sign = delta >= 0 ? '+' : '-';
    bodyLines = [
      `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
      `**Event:** \`${String(payload.kind ?? payload.event ?? 'tx')}\` • **Change:** ${sign}$${Math.abs(delta).toLocaleString()}`,
      ...(payload.afterCoins !== undefined
        ? [`**New Balance:** $${Number(payload.afterCoins).toLocaleString()}`]
        : []),
      ...(payload.detail ? [`**Note:** ${String(payload.detail)}`] : []),
      `**Time:** ${tsText}`,
    ];
  } else if (category === 'accounts') {
    accent = RANCH_COLORS.sky;
    heading = '### 🔗 Account Change';
    bodyLines = [
      `**Player ID:** \`${owner}\``,
      `**Kind:** \`${String(payload.kind ?? payload.event ?? 'update')}\``,
      ...(payload.previousUsername
        ? [`**Username:** \`${String(payload.previousUsername)}\` → \`${String(payload.newUsername)}\``]
        : []),
      ...(payload.webOwner
        ? [`**Linked Browser Save:** \`${String(payload.webOwner)}\` → \`discord:${String(discordId)}\``]
        : []),
      `**Time:** ${tsText}`,
    ];
  } else if (category === 'auctions') {
    accent = RANCH_COLORS.gold;
    const aucKind = String(payload.kind ?? 'updated');
    const titleMap: Record<string, string> = {
      created: '### 🔔 Auction Added',
      bid: '### 🔨 Auction Bid Placed',
      settled_won: '### 🏆 Auction Won & Settled',
      settled_unsold: '### ⌛ Auction Ended (Unsold)',
      cancelled: '### 🚫 Auction Cancelled',
    };
    heading = titleMap[aucKind] ?? '### 🔔 Animal Auction Event';
    bodyLines = [
      `**Lot:** ${String(payload.animalName ?? 'Livestock')} (${String(payload.species ?? 'animal')})`,
      `**Status:** ${String(payload.summary ?? aucKind)}`,
      ...(payload.amount !== undefined ? [`**Amount:** $${Number(payload.amount).toLocaleString()}`] : []),
      ...(discordId ? [`**Player:** <@${discordId}>`] : []),
      `**Time:** ${tsText}`,
    ];
  } else if (category === 'errors') {
    accent = RANCH_COLORS.barn;
    heading = '### ⚠️ Backend Error Alert';
    bodyLines = [
      `**Source:** \`${String(payload.source ?? 'worker')}\` • **Code:** \`${String(payload.code ?? 'ERR')}\``,
      `**Message:** ${String(payload.message ?? 'Unknown error').slice(0, 600)}`,
      `**Time:** ${tsText}`,
    ];
  } else {
    accent = RANCH_COLORS.barn;
    heading = '### 🛡️ Administrator Audit Log';
    bodyLines = [
      `**Admin:** ${discordId ? `<@${discordId}>` : String(payload.adminDiscordId ?? 'system')}`,
      `**Action:** \`${String(payload.action ?? 'config')}\``,
      ...(payload.targetOwner ? [`**Target:** \`${String(payload.targetOwner)}\``] : []),
      ...(payload.summary ? [`**Details:** ${String(payload.summary)}`] : []),
      `**Time:** ${tsText}`,
    ];
  }

  const headerSection = discordId
    ? section([heading, bodyLines.slice(0, 2).join('\n')], thumbnail(avatar, `${username} avatar`))
    : text(`${heading}\n${bodyLines.slice(0, 2).join('\n')}`);

  const remainder = bodyLines.slice(2).join('\n');
  const children = remainder
    ? [headerSection, separator(true, 1), text(remainder)]
    : [headerSection];

  return v2MessagePayload([container(children, { accentColor: accent })], {
    suppressNotifications: category !== 'errors' && category !== 'admin',
  });
}

export interface LiveStatusSnapshot {
  nowMs: number;
  maintenance: boolean;
  maintenanceReason: string;
  discordPingMs: number | null;
  dbPingMs: number;
  activeCount: number;
  discordActiveCount: number;
  webActiveCount: number;
  inactiveCount: number;
  totalRegistered: number;
  dau: number;
  mau: number;
  runningWorkers: number;
  readyWorkers: number;
  liveAuctions: number;
  activeServers: number;
  onlinePlayers: Array<{
    username: string;
    discordId: string | null;
    source: string;
    startedAt: number;
    level: number;
  }>;
}

export function renderServerStatusV2(snap: LiveStatusSnapshot) {
  const statusHeadline = snap.maintenance
    ? `### 🔴 Sunmeadow Ranch — Maintenance Mode\n${snap.maintenanceReason}`
    : `### 🟢 Sunmeadow Ranch — All Systems Operational`;

  const pingLine = `📡 **Server Ping:** Discord API \`${
    snap.discordPingMs !== null ? `${snap.discordPingMs}ms` : 'N/A'
  }\` • Database \`${snap.dbPingMs}ms\``;

  const rosterBlock = [
    `👥 **Active Players:** **${snap.activeCount}** online (🎮 ${snap.discordActiveCount} Discord · 🌐 ${snap.webActiveCount} Web)`,
    `😴 **Non-Active (Offline):** **${snap.inactiveCount}** • 📋 **Total Registered:** **${snap.totalRegistered}**`,
    `📅 **DAU:** **${snap.dau}** • 🗓️ **MAU:** **${snap.mau}** • 🏠 **Bot Servers:** **${snap.activeServers}**`,
    `🧑‍🌾 **Workers Active:** **${snap.runningWorkers}** running (${snap.readyWorkers} ready) • 🐄 **Live Auctions:** **${snap.liveAuctions}**`,
  ].join('\n');

  const onlineList =
    snap.onlinePlayers.length > 0
      ? snap.onlinePlayers
          .slice(0, 12)
          .map((p) => {
            const badge = p.source === 'discord' ? '🎮' : '🌐';
            const who = p.discordId ? `<@${p.discordId}> (**${p.username}**)` : `**${p.username}**`;
            return `• ${badge} ${who} · Lv ${p.level} · playing since <t:${Math.floor(p.startedAt / 1000)}:R>`;
          })
          .join('\n') +
        (snap.onlinePlayers.length > 12 ? `\n*…and ${snap.onlinePlayers.length - 12} more active players*` : '')
      : '*No players currently inside a live ranch session.*';

  return v2MessagePayload([
    container(
      [
        text(`${statusHeadline}\n${pingLine}`),
        separator(true, 1),
        text(rosterBlock),
        separator(true, 1),
        text(`**Who Is On Right Now (${snap.activeCount})**\n${onlineList}`),
        separator(true, 1),
        text(`*Live Status Auto-Synced <t:${Math.floor(snap.nowMs / 1000)}:R>*`),
        actionRow([
          button({ customId: 'sts:refresh', label: 'Refresh Status', style: ButtonStyle.PRIMARY, emoji: '🔄' }),
          button({ url: 'https://sunmeadow-ranch.vercel.app', label: 'Launch Ranch', style: ButtonStyle.LINK, emoji: '🌾' }),
        ]),
      ],
      { accentColor: snap.maintenance ? RANCH_COLORS.barn : RANCH_COLORS.meadow }
    ),
  ]);
}
