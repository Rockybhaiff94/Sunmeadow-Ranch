import type { D1Like } from '../../cloudflare/d1Types';

export const InteractionType = {
  PING: 1,
  APPLICATION_COMMAND: 2,
  MESSAGE_COMPONENT: 3,
  APPLICATION_COMMAND_AUTOCOMPLETE: 4,
  MODAL_SUBMIT: 5,
} as const;

export const InteractionCallbackType = {
  PONG: 1,
  CHANNEL_MESSAGE_WITH_SOURCE: 4,
  DEFERRED_CHANNEL_MESSAGE_WITH_SOURCE: 5,
  DEFERRED_UPDATE_MESSAGE: 6,
  UPDATE_MESSAGE: 7,
  APPLICATION_COMMAND_AUTOCOMPLETE_RESULT: 8,
  MODAL: 9,
} as const;

export const MessageFlags = {
  SUPPRESS_NOTIFICATIONS: 1 << 12,
  EPHEMERAL: 1 << 6,
  IS_COMPONENTS_V2: 1 << 15,
} as const;

export const ComponentType = {
  ACTION_ROW: 1,
  BUTTON: 2,
  STRING_SELECT: 3,
  TEXT_INPUT: 4,
  USER_SELECT: 5,
  CHANNEL_SELECT: 8,
  SECTION: 9,
  TEXT_DISPLAY: 10,
  THUMBNAIL: 11,
  MEDIA_GALLERY: 12,
  FILE: 13,
  SEPARATOR: 14,
  CONTAINER: 17,
  LABEL: 18,
} as const;

export const ButtonStyle = {
  PRIMARY: 1,
  SECONDARY: 2,
  SUCCESS: 3,
  DANGER: 4,
  LINK: 5,
} as const;

export const TextInputStyle = {
  SHORT: 1,
  PARAGRAPH: 2,
} as const;

export interface V2Emoji {
  id?: string | null;
  name: string;
  animated?: boolean;
}

export interface V2TextDisplay {
  type: typeof ComponentType.TEXT_DISPLAY;
  content: string;
}

export interface V2Thumbnail {
  type: typeof ComponentType.THUMBNAIL;
  media: { url: string };
  description?: string;
  spoiler?: boolean;
}

export interface V2Button {
  type: typeof ComponentType.BUTTON;
  style: number;
  label?: string;
  custom_id?: string;
  url?: string;
  emoji?: V2Emoji;
  disabled?: boolean;
}

export interface V2Section {
  type: typeof ComponentType.SECTION;
  components: V2TextDisplay[];
  accessory: V2Thumbnail | V2Button;
}

export interface V2MediaGalleryItem {
  media: { url: string };
  description?: string;
  spoiler?: boolean;
}

export interface V2MediaGallery {
  type: typeof ComponentType.MEDIA_GALLERY;
  items: V2MediaGalleryItem[];
}

export interface V2Separator {
  type: typeof ComponentType.SEPARATOR;
  divider?: boolean;
  spacing?: 1 | 2;
}

export interface V2StringSelectOption {
  label: string;
  value: string;
  description?: string;
  emoji?: V2Emoji;
  default?: boolean;
}

export interface V2StringSelect {
  type: typeof ComponentType.STRING_SELECT;
  custom_id: string;
  options: V2StringSelectOption[];
  placeholder?: string;
  min_values?: number;
  max_values?: number;
  disabled?: boolean;
}

export interface V2ChannelSelect {
  type: typeof ComponentType.CHANNEL_SELECT;
  custom_id: string;
  channel_types?: number[];
  placeholder?: string;
  min_values?: number;
  max_values?: number;
  disabled?: boolean;
}

export interface V2UserSelect {
  type: typeof ComponentType.USER_SELECT;
  custom_id: string;
  placeholder?: string;
  min_values?: number;
  max_values?: number;
  disabled?: boolean;
}

export interface V2ActionRow {
  type: typeof ComponentType.ACTION_ROW;
  components: Array<V2Button | V2StringSelect | V2ChannelSelect | V2UserSelect>;
}

export type V2ContainerChild =
  | V2TextDisplay
  | V2Section
  | V2MediaGallery
  | V2Separator
  | V2ActionRow;

export interface V2Container {
  type: typeof ComponentType.CONTAINER;
  accent_color?: number;
  spoiler?: boolean;
  components: V2ContainerChild[];
}

export type V2MessageComponent = V2Container | V2ContainerChild;

export interface V2TextInput {
  type: typeof ComponentType.TEXT_INPUT;
  custom_id: string;
  style: 1 | 2;
  placeholder?: string;
  value?: string;
  min_length?: number;
  max_length?: number;
  required?: boolean;
}

export interface V2ModalLabel {
  type: typeof ComponentType.LABEL;
  label: string;
  description?: string;
  component: V2TextInput | V2StringSelect;
}

export interface DiscordUserPayload {
  id: string;
  username?: string;
  global_name?: string | null;
  avatar?: string | null;
}

export interface DiscordMemberPayload {
  user?: DiscordUserPayload;
  permissions?: string;
  roles?: string[];
  nick?: string | null;
}

export interface DiscordInteractionOption {
  name: string;
  type: number;
  value?: string | number | boolean;
  options?: DiscordInteractionOption[];
}

export interface DiscordModalComponentPayload {
  type: number;
  custom_id?: string;
  value?: string;
  values?: string[];
  component?: DiscordModalComponentPayload;
  components?: DiscordModalComponentPayload[];
}

export interface DiscordInteraction {
  id: string;
  application_id: string;
  type: number;
  token: string;
  guild_id?: string;
  channel_id?: string;
  member?: DiscordMemberPayload;
  user?: DiscordUserPayload;
  data?: {
    id?: string;
    name?: string;
    type?: number;
    custom_id?: string;
    component_type?: number;
    values?: string[];
    options?: DiscordInteractionOption[];
    components?: DiscordModalComponentPayload[];
  };
}

export interface BotEnv {
  DB: D1Like;
  DISCORD_APPLICATION_ID: string;
  DISCORD_PUBLIC_KEY: string;
  DISCORD_BOT_TOKEN: string;
  DISCORD_GUILD_ID?: string;
  DISCORD_BOOTSTRAP_ADMIN_IDS?: string;
  BOT_DISPLAY_NAME?: string;
  GAME_PUBLIC_URL?: string;
  RANCH_SYNC?: {
    ensurePlayer(discordId: string, username?: string, avatarHash?: string): Promise<unknown>;
  };
}

export type LogCategory =
  | 'registrations'
  | 'sessions'
  | 'milestones'
  | 'economy'
  | 'accounts'
  | 'auctions'
  | 'errors'
  | 'admin'
  | 'servers'
  | 'commands';

export type ChannelConfig = Record<LogCategory, string | null>;

export interface StatusPanelConfig {
  guildId: string | null;
  channelId: string | null;
  messageId: string | null;
  lastUpdatedAt: number;
  lastDiscordPingMs: number | null;
  lastDbPingMs: number | null;
}

export interface FeatureConfig {
  maintenance: boolean;
  maintenanceReason: string;
  economyDaily: boolean;
  workers: boolean;
  auctions: boolean;
  gambling: boolean;
  activityLogs: boolean;
}

export type GamblingGameId = 'coinflip' | 'dice' | 'slots' | 'roulette' | 'blackjack' | 'rps';

export interface GamblingConfig {
  enabledGames: Record<GamblingGameId, boolean>;
  minBet: number;
  maxBet: number;
  cooldownSec: number;
  dailyPlayCap: number;
}

export interface PlayerProfileRow {
  owner: string;
  discord_id: string | null;
  web_owner: string | null;
  username: string;
  global_name: string | null;
  avatar_hash: string | null;
  level: number;
  xp: number;
  farm_jobs_json: string;
  animal_count: number;
  plot_count: number;
  unlocked_zones_json: string;
  inventory_summary_json: string;
  animals_summary_json: string;
  shelters_summary_json: string;
  milestones_json: string;
  has_ranch: number;
  first_seen_at: number;
  last_active_at: number;
  last_save_updated: number;
  total_play_seconds: number;
}

export interface PlayerWalletRow {
  owner: string;
  coins: number;
  escrow_coins: number;
  starter_granted: number;
  wallet_seq: number;
  last_synced_client_coins: number;
  total_earned: number;
  total_spent: number;
  daily_streak: number;
  last_daily_at: number;
  updated_at: number;
}

export interface TransactionRow {
  id: string;
  owner: string;
  type: string;
  delta: number;
  before_coins: number;
  after_coins: number;
  before_escrow: number;
  after_escrow: number;
  source: string;
  ref_id: string | null;
  idempotency_key: string;
  meta_json: string | null;
  created_at: number;
}

export interface WorkerShiftRow {
  id: string;
  owner: string;
  worker_id: 'water' | 'harvest' | 'builders';
  tier: number;
  duration_min: number;
  fee_paid: number;
  auto_renew: number;
  started_at: number;
  ends_at: number;
  status: 'running' | 'ready' | 'collected' | 'cancelled';
  reward_coins: number;
  reward_xp: number;
  summary_json: string;
  collected_at: number | null;
}

export interface AuctionRow {
  id: string;
  species: string;
  animal_name: string;
  variant: number;
  age_days: number;
  stats_json: string;
  description: string;
  starting_bid: number;
  min_increment: number;
  high_bid: number;
  high_bidder_owner: string | null;
  high_bidder_discord_id: string | null;
  bid_count: number;
  status: 'scheduled' | 'active' | 'settling' | 'settled' | 'cancelled';
  channel_id: string | null;
  message_id: string | null;
  starts_at: number;
  ends_at: number;
  created_by: string;
  settled_at: number | null;
  delivery_id: string | null;
  created_at: number;
}

export interface AuctionBidRow {
  id: string;
  auction_id: string;
  owner: string;
  discord_id: string;
  amount: number;
  refunded: number;
  refund_tx_id: string | null;
  created_at: number;
}

export interface OutboxRow {
  id: string;
  category: LogCategory;
  dedupe_key: string;
  payload_json: string;
  attempts: number;
  next_attempt_at: number;
  sent_at: number | null;
  last_error: string | null;
  created_at: number;
}
