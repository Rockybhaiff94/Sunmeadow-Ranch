export type LegalPageKind = 'combined' | 'terms' | 'privacy';

export interface PolicySection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
}

export interface GlanceRow {
  topic: string;
  summary: string;
}

export interface DataRecordRow {
  store: string;
  purpose: string;
  retention: string;
}

export const EFFECTIVE_DATE = 'December 16, 2026';

export const GLANCE_ROWS: GlanceRow[] = [
  {
    topic: 'Purpose',
    summary: 'Sunmeadow Ranch is a solo and shared-visit 3D farming game built purely for recreation.',
  },
  {
    topic: 'Tokens & credentials',
    summary:
      'We do not collect cryptocurrency, paid tokens, wallet keys, or passwords, and we never save Discord OAuth tokens in our database.',
  },
  {
    topic: 'Saved game data',
    summary:
      'Farm state lives in your browser storage or an optional cloud save tied to a browser cookie hash or numeric Discord user ID.',
  },
  {
    topic: 'No real-money gambling',
    summary:
      'Optional Discord bot mini-games use fictional in-game ranch coins only—no real-money wagering, paid loot boxes, crypto tokens, or cash-out features.',
  },
];

export const TERMS_SECTIONS: PolicySection[] = [
  {
    id: 'terms-play',
    number: '1.1',
    title: 'Recreational use',
    paragraphs: [
      'Sunmeadow Ranch is an interactive 3D ranch and farming simulation game playable in a web browser and inside Discord Activities. By opening the game or creating a ranch save, you agree to these Terms and Conditions and our Privacy Policy.',
      'The game exists solely for casual entertainment. Nothing in the game constitutes financial advice, employment, investment, or commercial brokerage.',
    ],
  },
  {
    id: 'terms-modes',
    number: '1.2',
    title: 'Single-player and friend visits',
    paragraphs: [
      'Solo play runs your farm independently using your local browser storage or synced cloud save. Shared play lets signed-in players generate an expiring 12-character visit code so friends can walk around a temporary copy of their ranch.',
      'When you share a visit code, you give anyone holding that code permission to load a read-only snapshot of your placed structures, planted plots, fences, terrain cuts, and land unlocks for up to ten minutes. Visitors cannot edit your saved farm, withdraw your coins, or read your inventory.',
    ],
  },
  {
    id: 'terms-virtual',
    number: '1.3',
    title: 'No real-money value or promotions',
    paragraphs: [
      'In-game cash, crops, animals, vehicles, land plots, tools, and buildings are fictional simulation numbers. They have no real-world monetary value and cannot be exchanged, sold, cashed out, traded for cryptocurrency, or redeemed for money or physical goods.',
      'Optional entertainment activities offered through the official Sunmeadow Ranch Bot on Discord—including coin flip, dice, slots, roulette, blackjack, rock-paper-scissors, worker shifts, and the animal auction house—use only fictional non-redeemable ranch coins. Sunmeadow Ranch never hosts real-money wagering, cash withdrawals, crypto tokens, NFTs, prize sweepstakes, or paid advertisements. Optional tips through Buy Me a Coffee support hosting and never grant coins or advantages.',
    ],
  },
  {
    id: 'terms-conduct',
    number: '1.4',
    title: 'Acceptable conduct',
    paragraphs: [
      'When playing solo, hosting friends with a visit code, or launching Sunmeadow Ranch inside a Discord voice or text channel, you agree to follow applicable laws and Discord Terms of Service and Community Guidelines.',
      'You may not flood save endpoints, forge session headers, scrape invite endpoints for private layouts, inject executable scripts into save payloads, or attempt to disrupt the Vercel client or Cloudflare Worker.',
    ],
  },
  {
    id: 'terms-availability',
    number: '1.5',
    title: 'Service availability and saves',
    paragraphs: [
      'Sunmeadow Ranch is provided as an active indie web project without warranties of uninterrupted uptime or permanent cloud storage. Features, world layouts, crop behavior, and save schemas may change during updates.',
      'Wait for save sync indicators to finish before closing the tab. Clearing site cookies removes the key connecting a browser session to its cloud save unless backed up separately, and temporary guest mode in Discord does not write saves to the server.',
    ],
  },
  {
    id: 'terms-ip',
    number: '1.6',
    title: 'Ownership and third-party software',
    paragraphs: [
      'Game source code, 3D scene setups, original illustrations, and custom ranch assets remain the property of the Sunmeadow Ranch creator and may not be redistributed commercially as standalone packs without permission. Third-party open-source packages, including Three.js, React, Vite, Lucide icons, and bundled fonts, remain subject to their respective open-source licenses.',
    ],
  },
  {
    id: 'terms-changes',
    number: '1.7',
    title: 'Liability limits and updates',
    paragraphs: [
      'To the maximum extent permitted by applicable law, the creator is not liable for indirect or incidental losses resulting from lost save progress, browser storage eviction, network interruptions, or third-party platform outages. These terms may be revised as gameplay evolves, with the latest revision date listed at the top of this page.',
    ],
  },
];

export const DATA_RECORD_ROWS: DataRecordRow[] = [
  {
    store: 'Browser localStorage',
    purpose:
      'Stores local ranch state, user settings, and camera mode under keys starting with sunmeadow_ranch_.',
    retention: 'Remains in your browser until you reset or clear site data.',
  },
  {
    store: '__Host-sunmeadow cookie',
    purpose:
      'First-party HttpOnly, Secure, SameSite=Strict cookie holding a random identifier to fetch and save browser cloud ranches.',
    retention: 'Up to 365 days or until cleared in browser cookie settings.',
  },
  {
    store: 'Discord OAuth handshake',
    purpose:
      'Uses minimal identify scope once at launch to verify your numeric Discord ID and authenticate the Discord Activity frame.',
    retention: 'Discord OAuth tokens are never written to our database.',
  },
  {
    store: 'Session digest',
    purpose:
      'SHA-256 hash of a random session string tying API save requests to your Discord user ID without storing your OAuth token.',
    retention: 'Up to 24 hours; expired rows are purged automatically.',
  },
  {
    store: 'Invite code digest',
    purpose:
      'SHA-256 hash of a temporary 12-character code letting a friend read your ranch layout in visit mode.',
    retention: 'Expires automatically after 10 minutes or when replaced.',
  },
  {
    store: 'Compressed ranch record',
    purpose:
      'Gzip-compressed JSON save in Cloudflare D1 keyed by numeric Discord ID or hashed browser cookie.',
    retention: 'Kept while the ranch remains active or until deletion is requested.',
  },
  {
    store: 'Official Discord Bot records',
    purpose:
      'Stores numeric Discord ID, Discord username/display name, Discord avatar hash, ranch coin wallet ledger, worker shifts, auction bids, and active session heartbeats for Sunmeadow Ranch Bot.',
    retention: 'Activity session rows clear older history cleanly; transaction and auction logs persist for ranch economy integrity until deletion is requested.',
  },
];

export const PRIVACY_SECTIONS: PolicySection[] = [
  {
    id: 'privacy-overview',
    number: '2.1',
    title: 'Privacy principles',
    paragraphs: [
      'Sunmeadow Ranch collects only the technical state required to keep your farm saved, allow optional friend visits, and count overall site reach. We do not sell personal records, build marketing profiles, load ad networks, or set third-party advertising trackers.',
      'Hosted pages on sunmeadow-ranch.vercel.app use cookie-less Vercel Web Analytics with query strings stripped to measure aggregate pageviews, referrers, device categories, and countries. Web fonts are bundled directly with the application so page loads do not contact external font servers.',
    ],
  },
  {
    id: 'privacy-tokens',
    number: '2.2',
    title: 'No collection of tokens or private credentials',
    paragraphs: [
      'Sunmeadow Ranch never asks for cryptocurrency wallets, digital tokens, credit cards, passwords, or private Discord credentials. You play the full game without linking any financial wallet or token account.',
      'When launched inside Discord Activities, the Discord SDK requests only the basic identify scope. Our backend exchanges the one-time authorization code once to obtain a short-lived Discord access token, reads your numeric user ID, and passes that token back to your Discord client solely to complete the Activity session check. We never log or store your Discord access token, refresh token, email address, message history, server lists, friend lists, or voice audio.',
    ],
  },
  {
    id: 'privacy-storage',
    number: '2.3',
    title: 'What game data is saved',
    paragraphs: [
      'Depending on where you play, Sunmeadow Ranch saves your farm progress either in your browser storage, in a first-party cookie-backed Cloudflare D1 save on sunmeadow-ranch.vercel.app, or under your numeric Discord ID when signed in inside Discord.',
      'When you play while connected to Sunmeadow Ranch Bot, the backend records your Discord username, avatar hash, session start/heartbeat/end timestamps, level milestones, and server-verified coin, worker, mini-game, and auction events using only the minimal identify flow without storing Discord OAuth tokens.',
      'When Discord sign-in is unavailable, Sunmeadow Ranch enters temporary guest mode in device memory only and discards progress when the window closes.',
    ],
  },
  {
    id: 'privacy-multiplayer',
    number: '2.4',
    title: 'Multiplayer visits and shared data',
    paragraphs: [
      'Creating a Share ranch code exposes a read-only layout snapshot containing plots, buildings, fences, terrain edits, trees, trails, land unlocks, and ranch gate state. Personal backpack items, cash balances, settings, and account identifiers are omitted from visit payloads.',
      'Voice chat, text chat, and presence shown alongside Discord Activities operate directly inside Discord and follow Discord Privacy Policy rather than our save API.',
    ],
  },
  {
    id: 'privacy-external',
    number: '2.5',
    title: 'External links and infrastructure providers',
    paragraphs: [
      'The browser version includes an optional outbound link to Buy Me a Coffee for voluntary creator support. Following that link leaves Sunmeadow Ranch and is governed by Buy Me a Coffee privacy and payment policies.',
      'Hosted assets, web pages, and encrypted save storage run on Vercel and Cloudflare Workers with D1 strictly for application delivery and save persistence.',
    ],
  },
  {
    id: 'privacy-children',
    number: '2.6',
    title: 'Younger players',
    paragraphs: [
      'Sunmeadow Ranch is designed as a peaceful farming game without chat logs, behavioral ads, or paid mechanics. If you are under the minimum digital consent age in your country or under the age required to use Discord in your region, ask a parent or guardian before opening the game or saving progress online.',
    ],
  },
  {
    id: 'privacy-control',
    number: '2.7',
    title: 'Deleting saves and questions',
    paragraphs: [
      'To wipe browser progress immediately, clear cookies and site storage for sunmeadow-ranch.vercel.app in your browser settings. Expiring visit codes and session hashes clean themselves automatically after ten minutes and twenty-four hours.',
      'If you played through Discord Activities and want a cloud save removed, contact the creator through the official Sunmeadow Ranch Discord application support listing and include your numeric Discord user ID so we can locate and delete the record.',
    ],
  },
];
