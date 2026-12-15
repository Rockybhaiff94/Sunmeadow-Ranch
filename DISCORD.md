# Sunmeadow Ranch on Discord

## Production

Vercel builds the Vite client from main at https://sunmeadow-ranch.vercel.app. Map Discord's root URL to that hostname. The Vercel rewrite forwards /api/* to the sunmeadow-ranch Cloudflare Worker. Worker code and D1 configuration deploy separately using Wrangler. Keep DISCORD_CLIENT_SECRET encrypted in the Worker and use `npx wrangler deploy --keep-vars`. Never put this secret in frontend build variables.

D1 currently holds saves, sessions and expiring invite codes. Browser cookies belong to their original hostname. On first use the Vercel site copies its pre-existing local game into an empty cloud profile. Discord players use their verified Discord ID. The backend reports readiness at /api/health. Test the deployed site with two browser profiles, including a reload, a stale save and an invite. The standalone Node instructions below are for local development or an alternative deployment.

## If Discord opens a temporary ranch

The temporary session uses memory only. Closing or retrying discards that session and leaves existing saves untouched. Sharing and visiting require a verified account.

For persistent saves, deploy the project with `npm ci && npm run build` and start it with `npm start`. Map Discord's root path to that running Node service. Uploading only the dist folder lets the game load but leaves the sign-in endpoint unavailable. For development the Vite server forwards /api to the Activity service on port 3001.

To check the mapping, send a POST with an empty JSON object to /api/session. A configured server returns 400 for the missing code. A 503 response with discord_unconfigured indicates missing server credentials. HTML or 404 indicates that the request did not reach the Activity service. Never put the client secret in a VITE_ variable.

## Setup

Use one Node.js 24 or newer server with a persistent writable volume. The same server serves the production build, exchanges Discord authorization codes and stores ranches in SQLite. Keep the database outside dist and back it up. The local browser game continues using its original storage.

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications). Enable Activities and desktop support. Under OAuth2 add the placeholder redirect `https://127.0.0.1` as in [Discord’s Activity guide](https://docs.discord.com/developers/activities/building-an-activity).
2. Set DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET in your server environment or a private .env. Keep the secret off the client. Set RANCH_DB to an absolute database path on the persistent volume. PORT defaults to 3001. The client reads the numeric application ID from the Discord proxy hostname. VITE_DISCORD_CLIENT_ID is an optional public build-time override for alternate test hosts.
3. Run `npm ci`, `npm run build`, then `npm run activity`. Serve this process through HTTPS. Map the root / in Activities → URL Mappings to the public host, including /api and /assets. Use one server process. Sessions and temporary invites expire on restart. Saves survive restarts.
4. Launch from Discord and authorize Identify. Save and reopen with the same account, then verify a second account starts separately. From a saved ranch return to the title, choose Share ranch and send the code privately. The second player enters it on the title screen and selects Visit. A new code replaces the old one. Codes work for ten minutes for anyone with the code who signs in. Leave visit from Pause to reopen your own ranch.

Visits are temporary layout copies. Visitors can explore and experiment locally. No changes sync back. The host's cash, backpack and settings stay private. No live avatars or voice permissions are required. Browser saves are never imported automatically.

Activity progress syncs every 15 seconds during play, on pause and on game save events. Wait for Saving… to disappear before closing. A disconnected or suddenly closed client may lose unsynced progress. A conflicting save stops sync to protect the newer version. Reopen the Activity to load it.

Run `node --test activity-server.test.mjs` for the mock Discord account checks. For a live test, check that the well and trees have fine dark edges, that Settings → Outlines adjusts them and that white selection highlights still appear in Build mode.
