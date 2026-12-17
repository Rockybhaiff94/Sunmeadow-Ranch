export const SLASH_COMMANDS = [
  {
    name: 'profile',
    description: 'View your Sunmeadow Ranch level, balance, animals, plots, and hired workers',
    type: 1,
  },
  {
    name: 'balance',
    description: 'Check your Sunmeadow Ranch wallet coins and auction escrow',
    type: 1,
  },
  {
    name: 'inventory',
    description: 'Inspect your synced ranch inventory, chest, livestock, and shelter capacity',
    type: 1,
  },
  {
    name: 'transactions',
    description: 'Browse your server-verified Sunmeadow Ranch coin ledger',
    type: 1,
    options: [
      {
        name: 'page',
        description: 'Ledger page number',
        type: 4,
        required: false,
        min_value: 1,
      },
    ],
  },
  {
    name: 'leaderboard',
    description: 'View top Sunmeadow Ranchers across coins, level/XP, or livestock',
    type: 1,
    options: [
      {
        name: 'metric',
        description: 'Leaderboard ranking metric',
        type: 3,
        required: false,
        choices: [
          { name: 'Ranch Coins', value: 'coins' },
          { name: 'Ranch Level & XP', value: 'level' },
          { name: 'Livestock Herd Size', value: 'animals' },
        ],
      },
    ],
  },
  {
    name: 'daily',
    description: 'Claim your level-scaled daily Sunmeadow Ranch coin stipend',
    type: 1,
  },
  {
    name: 'link',
    description: 'Link a browser Sunmeadow Ranch cloud save using a 1-time code',
    type: 1,
    options: [
      {
        name: 'code',
        description: '8-character link code generated inside Sunmeadow Ranch',
        type: 3,
        required: true,
        min_length: 6,
        max_length: 12,
      },
    ],
  },
  {
    name: 'workers',
    description: 'Manage June, Rowan, and your Builders Crew (assign, auto-renew, collect, history)',
    type: 1,
  },
  {
    name: 'games',
    description: 'Play non-redeemable ranch coin mini-games (Fairground hub or quick wager)',
    type: 1,
    options: [
      {
        name: 'hub',
        description: 'Open the Sunmeadow Fairground interactive Components V2 hub',
        type: 1,
      },
      {
        name: 'coinflip',
        description: 'Flip a ranch coin (50% odds, 1.95x)',
        type: 1,
        options: [
          { name: 'wager', description: 'Ranch coin wager', type: 4, required: true, min_value: 1 },
          {
            name: 'side',
            description: 'Heads or Tails',
            type: 3,
            required: true,
            choices: [
              { name: 'Heads', value: 'heads' },
              { name: 'Tails', value: 'tails' },
            ],
          },
        ],
      },
      {
        name: 'dice',
        description: 'Roll a 6-sided barn die (High/Low 1.95x or Exact 5.5x)',
        type: 1,
        options: [
          { name: 'wager', description: 'Ranch coin wager', type: 4, required: true, min_value: 1 },
          {
            name: 'pick',
            description: 'High (4-6), Low (1-3), or exact face 1-6',
            type: 3,
            required: true,
            choices: [
              { name: 'High (4-6)', value: 'high' },
              { name: 'Low (1-3)', value: 'low' },
              { name: 'Exact 1', value: '1' },
              { name: 'Exact 2', value: '2' },
              { name: 'Exact 3', value: '3' },
              { name: 'Exact 4', value: '4' },
              { name: 'Exact 5', value: '5' },
              { name: 'Exact 6', value: '6' },
            ],
          },
        ],
      },
      {
        name: 'slots',
        description: 'Spin the 3-reel Harvest Slot machine',
        type: 1,
        options: [
          { name: 'wager', description: 'Ranch coin wager', type: 4, required: true, min_value: 1 },
        ],
      },
      {
        name: 'roulette',
        description: 'Spin the single-zero Pasture Roulette wheel',
        type: 1,
        options: [
          { name: 'wager', description: 'Ranch coin wager', type: 4, required: true, min_value: 1 },
          {
            name: 'bet',
            description: 'red, black, even, odd, dozen1/2/3, or number 0..36',
            type: 3,
            required: true,
          },
        ],
      },
      {
        name: 'blackjack',
        description: 'Deal an interactive hand of Barn Blackjack',
        type: 1,
        options: [
          { name: 'wager', description: 'Ranch coin wager', type: 4, required: true, min_value: 1 },
        ],
      },
      {
        name: 'rps',
        description: 'Play Rock Paper Scissors against the House Rancher',
        type: 1,
        options: [
          { name: 'wager', description: 'Ranch coin wager', type: 4, required: true, min_value: 1 },
          {
            name: 'move',
            description: 'Choose rock, paper, or scissors',
            type: 3,
            required: true,
            choices: [
              { name: 'Rock', value: 'rock' },
              { name: 'Paper', value: 'paper' },
              { name: 'Scissors', value: 'scissors' },
            ],
          },
        ],
      },
    ],
  },
  {
    name: 'auction',
    description: 'Browse live Sunmeadow livestock auctions, place bids, or view settled history',
    type: 1,
    options: [
      {
        name: 'browse',
        description: 'Browse live & scheduled livestock lots',
        type: 1,
      },
      {
        name: 'bid',
        description: 'Place an escrow-backed bid on an auction lot ID',
        type: 1,
        options: [
          { name: 'auction_id', description: 'Auction ID', type: 3, required: true },
          { name: 'amount', description: 'Bid amount in ranch coins', type: 4, required: true, min_value: 1 },
        ],
      },
      {
        name: 'history',
        description: 'View completed & cancelled animal auctions',
        type: 1,
      },
    ],
  },
  {
    name: 'admin',
    description: 'Open the Sunmeadow Ranch Bot Administrator Dashboard',
    type: 1,
    default_member_permissions: '8',
    contexts: [0, 1],
  },
  {
    name: 'audit',
    description: 'Auto-create the 5 audit logging & live game status channels in this server (Admin)',
    type: 1,
    default_member_permissions: '8',
    contexts: [0],
  },
] as const;
