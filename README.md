# Deal House — Digital Monopoly Deal

A complete, responsive Monopoly Deal adaptation with **local play and multiplayer online tables**. Build property sets, charge rent, outwit your rivals, and be the first to complete three sets.

## Run with Docker

Docker is the recommended way to host the game. The same Node service serves the web app, multiplayer WebSocket connections, and lobby API on **port 3002**.

```bash
docker compose up --build
```

Open **http://localhost:3002** on a phone, tablet, or computer.

To change the host-side port:

```bash
HOST_PORT=8080 docker compose up --build
```

To stop the host:

```bash
docker compose down
```

No account, database, or external game API is required.

## Play modes

### Local

- **Play the crew:** one local player against one to four computer rivals.
- **Pass & play:** two to five local players share a device with private-hand handoffs.

### Online

- Create **public** tables that appear in the live lobby browser.
- Create **private** tables that are unlisted and joined only with their six-character code.
- Switch any room between public and private from the waiting room or active game. The host controls visibility.
- Host many independent sessions simultaneously on one server.
- Chat, copy invite codes, remove waiting players, and start when everyone is connected.
- Reconnect within two minutes using a saved seat token. Empty disconnected rooms are cleaned up automatically.
- Each player receives only their own hand; opponents are serialized as hidden card placeholders.

Online rooms support **2–5 human players**. There are no computer opponents in online rooms.

> **Privacy model:** “Private” means unlisted from the public lobby, not password-authenticated. Anyone who obtains the invite code can join an open seat.

> **Session storage:** Rooms are in memory on one Node process, so a server restart clears active games. This is suitable for self-hosted play without a database. Multi-process horizontal scaling would require a shared room store and pub/sub layer.

## Local development

Requirements: Node.js 22 or newer.

```bash
npm install
npm run dev
```

The development command starts Vite on port 5173 and the game server on **port 3002**. Vite proxies `/api` and `/ws` to the game server.

Production commands:

```bash
npm run build     # Type-check and bundle the web app and Node server
npm start         # Serve the production app and rooms on port 3002
npm test          # Run rule-engine and command-authorization tests
```

The online smoke test requires a server already running on port 3002:

```bash
npm start
# In another terminal:
npm run smoke:online
```

It exercises concurrent rooms, privacy switching, game creation, hidden hands, turn authorization, drawing, and chat.

## How to play

1. **Draw two cards**, or **five if you start with an empty hand**.
2. **Play up to three cards:** bank money or actions, build property sets, charge rent, improve sets, steal, or swap.
3. **End with no more than seven cards**, discarding any excess.

The first player with **three different complete property sets** wins. Select a card to see its legal targets. During payment, choose which Bank and property cards to use. Property paid goes into the creditor’s property collection.

The game includes rent targeting, Double the Rent, Houses and Hotels, Pass Go, Debt Collector, Birthdays, Deal Breaker, Sly Deal, Forced Deal, reshuffling, and Just Say No counterchains. See [RULES.md](RULES.md) for the comparison with the official G0351 sheet and the earlier community guide.

There is no separate Chance deck. When the draw pile is exhausted, the discard pile is shuffled to make a new draw pile.

## Interface and feedback

- Original CSS card faces with bundled fonts—no external image or audio requests
- Desktop table, tablet layout, and touch-friendly phone layout with scrolling opponents and hand
- Responsive card scaling based on viewport width and height, with larger hand cards, property tiles, and draw/discard previews on 1080p, 1440p, and 4K displays
- Global UI readability scale with larger body text, labels, buttons, player information, activity entries, and dialog copy
- Property cards use full color names (never abbreviations), distinct icons, color bands, and labeled rent ladders; wildcards have a dedicated visual treatment
- Demand dialogs include a table snapshot of every player's hand count, bank, sets, and property progress
- Payment suggestions choose an exact or minimally sufficient table-card combination, show the minimum possible payment, and label any unavoidable overpayment
- Rent is capped at the highest tier of a color's chart, so extra wildcard cards can never produce an invalid demand
- **Arena** and **Focus** table layouts, a toggleable Activity panel, and a saved layout preference
- Slower deal-in, property, discard, and dialog animations; bot turns pause for 1.5 seconds so moves are easier to follow
- 4.5-second action announcements with active-turn highlights and victory confetti
- Synthesized card, coin, turn, error, chat, and victory sounds with a persistent mute control
- Live lobby list, room chat, reconnect banner, and privacy controls

## Project structure

```text
server/
  index.ts          HTTP static server, REST API, and WebSocket transport
  rooms.ts          Session lifecycle, authorization, and personalized snapshots
  smoke.mjs         Live multiplayer integration test
src/
  App.tsx           Local/online flow, game table, and audiovisual cues
  audio.ts          Web Audio sound manager
  components/       Cards, action sheets, payments, table, and sound controls
  game/
    constants.ts    Deck composition and card values
    engine.ts       Pure game rules and immutable state transitions
    commands.ts     Validated commands shared by local and online play
    ai.ts           Computer-opponent decisions
    engine.test.ts  Rules and simulated-game tests
  online/
    protocol.ts     Client/server message types
    useOnlineSession.ts  WebSocket connection and session lifecycle
    OnlineLobbyView.tsx  Lobby browser, room, privacy, and chat UI
```

## Docker files

- `Dockerfile` — multi-stage production build and Node runtime
- `compose.yaml` — port mapping, environment, and restart policy
- `.dockerignore` — keeps local dependencies and build output out of the image

## Content note

This is an original visual implementation using CSS artwork, bundled fonts, and synthesized sounds. It contains no official card scans. Monopoly is a trademark of its respective owner; this project is not affiliated with or endorsed by Hasbro.
