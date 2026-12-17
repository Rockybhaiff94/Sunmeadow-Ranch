import { discordAvatarUrl } from '../discordApi';
import type { LogCategory, V2MessageComponent } from '../types';
import {
  RANCH_COLORS,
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
    const kind = String(payload.kind ?? payload.event ?? 'registration');
    const returning = kind === 'returning';
    accent = returning ? RANCH_COLORS.sky : RANCH_COLORS.meadow;
    heading = returning ? '👋 Returning Player Joined' : '🌱 First-Time Rancher Registered';
    bodyLines = [
      `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
      `**Player ID:** \`${owner}\``,
      `**Seen:** ${tsText}`,
      ...(snapshot
        ? [`**Active Now:** ${snapshot.activePlayers} • **Total Registered:** ${snapshot.totalRegistered}`]
        : []),
    ];
  } else if (category === 'sessions') {
    const kind = String(payload.kind ?? payload.event ?? 'session_start');
    if (kind === 'session_start' || kind === 'session_returning') {
      const returning = Boolean(payload.returning) || kind === 'session_returning';
      accent = RANCH_COLORS.meadow;
      heading = returning ? '🟢 Game Session Started (Returning)' : '✨ First Game Session Started';
      bodyLines = [
        `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
        `**Player ID:** \`${owner}\` • **Source:** \`${String(payload.source ?? 'web')}\``,
        `**Session ID:** \`${String(payload.sessionId ?? '-')}\``,
        `**Started:** ${tsText}`,
        ...(snapshot ? [`**Currently Active:** ${snapshot.activePlayers}`] : []),
      ];
    } else {
      const closeReason = String(payload.closeReason ?? payload.reason ?? 'explicit');
      accent = closeReason === 'timeout' ? RANCH_COLORS.soil : RANCH_COLORS.slate;
      heading =
        closeReason === 'timeout'
          ? '🟠 Game Session Ended (Inactivity Timeout)'
          : '🔴 Game Session Ended';
      bodyLines = [
        `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
        `**Player ID:** \`${owner}\` • **Close Reason:** \`${closeReason}\``,
        `**Session ID:** \`${String(payload.sessionId ?? '-')}\``,
        `**Duration:** **${formatDurationSec(payload.durationSec)}** • **Ended:** ${tsText}`,
      ];
    }
  } else if (category === 'milestones') {
    accent = RANCH_COLORS.gold;
    heading = '🏅 Player Milestone Achieved';
    bodyLines = [
      `**Player:** ${username} ${discordId ? `(<@${discordId}>)` : ''}`,
      `**Player ID:** \`${owner}\``,
      `**Milestone:** ${String(payload.label ?? payload.milestoneKey ?? 'Progress')}`,
      ...(payload.detail ? [`**Details:** ${String(payload.detail)}`] : []),
      `**Time:** ${tsText}`,
    ];
  } else if (category === 'economy') {
    accent = RANCH_COLORS.gold;
    heading = '🪙 Ranch Economy Transaction';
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
    heading = '🔗 Account Change';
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
    heading = '🔔 Animal Auction Event';
    bodyLines = [
      `**Lot:** ${String(payload.animalName ?? 'Livestock')} (${String(payload.species ?? 'animal')})`,
      `**Status:** ${String(payload.summary ?? payload.kind ?? 'Updated')}`,
      ...(payload.amount !== undefined ? [`**Amount:** $${Number(payload.amount).toLocaleString()}`] : []),
      ...(discordId ? [`**Player:** <@${discordId}>`] : []),
      `**Time:** ${tsText}`,
    ];
  } else if (category === 'errors') {
    accent = RANCH_COLORS.barn;
    heading = '⚠️ Backend Error Alert';
    bodyLines = [
      `**Source:** \`${String(payload.source ?? 'worker')}\` • **Code:** \`${String(payload.code ?? 'ERR')}\``,
      `**Message:** ${String(payload.message ?? 'Unknown error').slice(0, 600)}`,
      `**Time:** ${tsText}`,
    ];
  } else {
    accent = RANCH_COLORS.barn;
    heading = '🛡️ Administrator Audit Log';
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
