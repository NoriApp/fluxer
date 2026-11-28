<div align="center">
  <img src="https://fluxerusercontent.com/avatars/1562075950991020032/ee1d2674.png?size=1024" alt="Nori" width="128" height="128" />
  <h1>Nori</h1>
  <p>Multipurpose bot for Fluxer.</p>
  <p>
    <a href="https://noribot.website">Website</a>
    ·
    <a href="https://noribot.website/terms">Terms of Service</a>
    ·
    <a href="https://noribot.website/privacy">Privacy Policy</a>
  </p>
</div>

---

Nori is a multipurpose bot for Fluxer, built with TypeScript and [Wumbly](https://www.npmjs.com/package/wumbly). It provides music, moderation, utility, and owner tools through a prefix-based command system.

## Features

- **Music**: play, pause, resume, skip, stop, queue, volume, loop, shuffle, clear.
- **Moderation**: lock and unlock channels.
- **Utilities**: help, ping, language, node.
- **Owner**: eval, blacklist, premium.
- **Localization**: Portuguese (Brazil) and English (US).
- **Terms flow**: first-time users accept Terms of Service and choose a language through message reactions.
- **API**: simple HTTP status/guilds endpoint configured by `config.api`.

## Getting Started

1. Add Nori to your Fluxer server.
2. Use `-help` to view available commands.
3. On first use, react to the Terms/language prompt to continue.

## Development

### Requirements

- Node.js
- npm
- MongoDB
- Lavalink/Obsidian node credentials for music features

### Installation

```bash
npm install
cp .env.example .env.dev
```

Fill `.env.dev` with the required values:

```env
TOKEN=
CLIENT_SECRET=
MONGODB_URI=

OBISIDIAN_HOST=
OBISIDIAN_PORT=
OBISIDIAN_PASSWORD=
OBISIDIAN_SECURE=
```

Run in development:

```bash
npm run dev
```

Build and start:

```bash
npm run build
npm start
```

## Project Notes

- **Framework**: Nori currently runs on `wumbly@0.1.0`.
- **Compatibility**: `src/structures/utils/compat.ts` contains compatibility helpers used during the FluxerJS → Wumbly migration.
- **Cluster**: the old sharding setup was simplified; `src/cluster.ts` currently starts a single process.
- **Voice/Music**: music commands and Lavalink/player code are present, but voice playback depends on the configured audio/Lavalink setup and runtime compatibility.

## Links

- Website: https://noribot.website
- Terms of Service: https://noribot.website/terms
- Privacy Policy: https://noribot.website/privacy
