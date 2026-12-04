# Dart Night

Score darts matches with friends and keep a running table of who's best.

**▶ Play it live: [dart-comp-up.web.app](https://dart-comp-up.web.app)**

## Run it

```
npm install
npm run dev
```

Open http://localhost:5180. To score from a phone on the same Wi-Fi, run `npm run host` and open the Network address it prints.

Both dev and production talk to the same Firestore database, so fill in the Firebase config first (see **Deploying to Firebase** below).

`npm test` runs the scoring rules tests. `npm run build` makes a production build in `dist`.

## What it does

- **Games**: 501, 301, 701 or a custom starting score from 2 to 9999 (double out or straight out), Cricket, and Around the clock. Play first to 1, 2, 3 or 5 legs with 2 to 8 players.
- **Entering darts**: tap the board where the dart landed, or switch to the keypad. Undo steps back one dart at a time, across turns. Backspace or Ctrl+Z also undoes.
- **End now**: stop a match at the end of any round, once everyone has thrown the same number of turns. Whoever is ahead wins (most legs, then lowest score left in 01, most points in Cricket, most targets in Around the clock). It can't end on a tie, and Carry on playing on the result screen takes it back.
- **Checkout hints**: in 01 games the scoreboard shows a way to finish once one is on.
- **Help for beginners**: a Rules button on the match screen (and a link under the game picker) opens the full rules, how the board scores, and a glossary. Small ? marks and dotted-underlined words explain every option and number on hover or tap. A bust says why it happened.
- **Caller**: reads out each turn and tells the next player what they require. Turn it off on the match screen or in Settings.
- **The table**: players are ranked by an Elo rating that starts at 1000. Beating a higher-rated player is worth more.
- **Player pages**: average, best turn, best checkout, rating over time, head-to-head records, and a board shaded by where their darts land.
- **Badges**: Ton 80, Nine-darter, Big fish, Ton-plus finish, Hat-trick, Shanghai, White horse, Madhouse, Bed and breakfast.
- **Stakes**: write what the loser owes before the match and the result screen names who pays.

## Where the data lives

Everything is saved in **Cloud Firestore** as a single shared document (`app/state`). Every phone and laptop that opens the app sees the same players and table, and changes sync live across devices. A copy is cached in each browser, so the app opens instantly and keeps working through a brief drop in connection, syncing when it's back.

The first time a browser that used the pre-Firestore version opens the app against an empty database, it copies what it had saved in local storage into Firestore. Settings can still download a backup or restore one.

## Deploying to Firebase

Hosted on Firebase Hosting (the built frontend) + Firestore (the data). Project: **`dart-comp-up`**.

**One-time setup:**

1. In the [Firebase console](https://console.firebase.google.com/project/dart-comp-up), register a **Web app** (Project settings → General → Your apps → Web). Copy the config values into `src/lib/firebase.ts` (or into a `.env.local` using the `VITE_FIREBASE_*` names) — `apiKey`, `messagingSenderId`, and `appId` are the ones not already filled in.
2. In the console, create a **Firestore Database** (Build → Firestore Database → Create, start in production mode — the rules in `firestore.rules` will be applied on deploy).
3. Install the CLI and sign in:
   ```
   npm install -g firebase-tools
   firebase login
   ```

**Deploy (every time):**

```
npm run deploy
```

This builds `dist` and pushes both the site and the Firestore rules. The live URL is `https://dart-comp-up.web.app`.

> **Access:** `firestore.rules` currently allows anyone with the project to read and write the shared state (no login), matching the old server. Fine for a private app shared among friends; lock it down with Firebase Auth if the URL could become public.

## Code map

- `src/lib/engine.ts`: rules for every game. A match is a list of darts that gets replayed, which is what makes undo simple.
- `src/lib/checkout.ts`: finish suggestions.
- `src/lib/stats.ts`: ratings and career numbers, worked out from the match history.
- `src/lib/store.ts`: the data on screen and the actions that change it. Each change writes the shared state document to Firestore; live updates from other devices arrive over a snapshot listener.
- `src/lib/firebase.ts`: Firebase app + Firestore setup (with offline cache).
- `server/`: the old SQLite + `/api` server, kept for reference. No longer used — the app talks to Firestore directly.
- `src/components/Dartboard.tsx`: the tappable board, also used for the heat map.
- `src/screens/`: one file per screen.
