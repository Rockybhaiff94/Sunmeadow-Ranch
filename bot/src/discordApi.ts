export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DISCORD_API_BASE = 'https://discord.com/api/v10';

export function discordAvatarUrl(discordId: string | null | undefined, avatarHash?: string | null): string {
  if (discordId && /^\d+$/.test(discordId)) {
    if (avatarHash && /^[a-zA-Z0-9_-]+$/.test(avatarHash)) {
      const ext = avatarHash.startsWith('a_') ? 'gif' : 'png';
      return `https://cdn.discordapp.com/avatars/${discordId}/${avatarHash}.${ext}?size=128`;
    }
    const index = Number((BigInt(discordId) >> 22n) % 6n);
    return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
  }
  return 'https://cdn.discordapp.com/embed/avatars/0.png';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

export class DiscordApiError extends Error {
  public readonly status: number;
  public readonly body: string;

  constructor(status: number, body: string, message: string) {
    super(message);
    this.name = 'DiscordApiError';
    this.status = status;
    this.body = body;
  }
}

export class DiscordApiClient {
  private readonly botToken: string;
  private readonly applicationId: string;
  private readonly fetchImpl: FetchLike;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(opts: {
    botToken: string;
    applicationId: string;
    fetchImpl?: FetchLike;
    sleepFn?: (ms: number) => Promise<void>;
  }) {
    this.botToken = opts.botToken;
    this.applicationId = opts.applicationId;
    this.fetchImpl = opts.fetchImpl ?? ((url, init) => fetch(url, init));
    this.sleepFn = opts.sleepFn ?? sleep;
  }

  public get appId(): string {
    return this.applicationId;
  }

  public async request<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    opts?: { auth?: boolean; maxRetries?: number }
  ): Promise<T> {
    const useAuth = opts?.auth !== false;
    const maxRetries = opts?.maxRetries ?? 2;
    const url = path.startsWith('http') ? path : `${DISCORD_API_BASE}${path}`;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'SunmeadowRanchBot (https://sunmeadow-ranch.vercel.app, 1.0)',
      };
      if (useAuth) {
        headers.Authorization = `Bot ${this.botToken}`;
      }

      const res = await this.fetchImpl(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (res.status === 429 && attempt < maxRetries) {
        let retryMs = 1000;
        const headerVal = res.headers.get('Retry-After');
        if (headerVal && !Number.isNaN(Number(headerVal))) {
          retryMs = Math.ceil(Number(headerVal) * 1000);
        }
        try {
          const parsed = (await res.json()) as { retry_after?: number };
          if (typeof parsed.retry_after === 'number' && Number.isFinite(parsed.retry_after)) {
            retryMs = Math.ceil(parsed.retry_after * 1000);
          }
        } catch {
          // Use header fallback
        }
        await this.sleepFn(Math.min(5_000, Math.max(250, retryMs + 50)));
        continue;
      }

      if (res.status >= 500 && res.status < 600 && attempt < maxRetries) {
        await this.sleepFn(350 * (attempt + 1));
        continue;
      }

      const text = await res.text();
      if (!res.ok) {
        throw new DiscordApiError(
          res.status,
          text.slice(0, 500),
          `Discord API ${method} ${path} failed with ${res.status}`
        );
      }

      if (!text) return undefined as T;
      return JSON.parse(text) as T;
    }

    throw new DiscordApiError(429, '', `Discord API ${method} ${path} exhausted retries`);
  }

  public sendChannelMessage(channelId: string, payload: Record<string, unknown>) {
    return this.request<{ id: string }>('POST', `/channels/${channelId}/messages`, payload);
  }

  public editChannelMessage(channelId: string, messageId: string, payload: Record<string, unknown>) {
    return this.request<{ id: string }>('PATCH', `/channels/${channelId}/messages/${messageId}`, payload);
  }

  public async sendDirectMessage(userId: string, payload: Record<string, unknown>) {
    const dm = await this.request<{ id: string }>('POST', '/users/@me/channels', {
      recipient_id: userId,
    });
    return this.sendChannelMessage(dm.id, payload);
  }

  public editOriginalResponse(interactionToken: string, payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>(
      'PATCH',
      `/webhooks/${this.applicationId}/${interactionToken}/messages/@original`,
      payload,
      { auth: false }
    );
  }

  public createFollowup(interactionToken: string, payload: Record<string, unknown>) {
    return this.request<Record<string, unknown>>(
      'POST',
      `/webhooks/${this.applicationId}/${interactionToken}`,
      payload,
      { auth: false }
    );
  }

  public bulkOverwriteGlobalCommands(commands: unknown[]) {
    return this.request<unknown[]>('PUT', `/applications/${this.applicationId}/commands`, commands);
  }

  public bulkOverwriteGuildCommands(guildId: string, commands: unknown[]) {
    return this.request<unknown[]>(
      'PUT',
      `/applications/${this.applicationId}/guilds/${guildId}/commands`,
      commands
    );
  }
}
