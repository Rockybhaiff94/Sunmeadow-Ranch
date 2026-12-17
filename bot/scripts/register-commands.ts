import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SLASH_COMMANDS } from '../src/commands';
import { DiscordApiClient } from '../src/discordApi';

function loadDevVarsIfPresent(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  const out: Record<string, string> = {};
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const guildIdx = args.indexOf('--guild');

  const vars = {
    ...loadDevVarsIfPresent(resolve(process.cwd(), 'bot/.dev.vars')),
    ...process.env,
  };

  const appId = vars.DISCORD_APPLICATION_ID || '';
  const botToken = vars.DISCORD_BOT_TOKEN || '';
  const guildId = guildIdx >= 0 ? args[guildIdx + 1] : vars.DISCORD_GUILD_ID;

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          scope: guildId ? `guild:${guildId}` : 'global',
          commandCount: SLASH_COMMANDS.length,
          commands: SLASH_COMMANDS.map((c) => c.name),
        },
        null,
        2
      )
    );
    return;
  }

  if (!appId || !botToken) {
    console.error('Missing DISCORD_APPLICATION_ID or DISCORD_BOT_TOKEN in environment or bot/.dev.vars.');
    process.exit(1);
  }

  const client = new DiscordApiClient({ applicationId: appId, botToken });
  let payload: unknown[] = [...SLASH_COMMANDS];
  if (!guildId) {
    const existingGlobal = await client
      .request<Array<{ id: string; type?: number; name: string; [k: string]: unknown }>>(
        'GET',
        `/applications/${appId}/commands`
      )
      .catch(() => []);
    const entryPoints = existingGlobal.filter((c) => c && c.type === 4);
    if (entryPoints.length > 0) payload = [...entryPoints, ...SLASH_COMMANDS];
  }
  let result: unknown[];
  try {
    result = guildId
      ? await client.bulkOverwriteGuildCommands(guildId, payload)
      : await client.bulkOverwriteGlobalCommands(payload);
  } catch (err) {
    const bodyText = err && typeof err === 'object' && 'body' in err ? String((err as { body: unknown }).body) : '';
    if (!guildId && bodyText.includes('50240')) {
      result = [];
      for (const cmd of SLASH_COMMANDS) {
        result.push(await client.request('POST', `/applications/${appId}/commands`, cmd));
      }
    } else {
      throw err;
    }
  }

  console.log(
    `Registered ${result.length} commands to ${guildId ? `guild ${guildId}` : 'global Discord application'}.`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
