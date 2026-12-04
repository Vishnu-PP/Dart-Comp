# Dart Night

Score darts matches with friends and keep a running table of who's best.

## Run it

```
npm install
npm run dev
```

Open http://localhost:5180. To score from a phone on the same Wi-Fi, run `npm run host` and open the Network address it prints.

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

Everything is saved in a SQLite file, `data/dart-night.sqlite`, on the computer running `npm run dev` (or `npm run host` / `npm run preview`). Every phone and laptop that opens the app sees the same players and table. Set `DART_DB` to use a different file. Needs Node 22.5 or later (it uses the built-in `node:sqlite`).

The first time a browser that used the old version opens the app against an empty database, it copies what it had saved in local storage into SQLite. Settings can still download a backup or restore one.

## Code map

- `src/lib/engine.ts`: rules for every game. A match is a list of darts that gets replayed, which is what makes undo simple.
- `src/lib/checkout.ts`: finish suggestions.
- `src/lib/stats.ts`: ratings and career numbers, worked out from the match history.
- `src/lib/store.ts`: the data on screen and the actions that change it. Each change is sent to the server in order and retried if the server can't be reached.
- `server/db.ts`: the SQLite tables and queries.
- `server/api.ts`: the `/api` routes, plugged into the Vite server.
- `src/components/Dartboard.tsx`: the tappable board, also used for the heat map.
- `src/screens/`: one file per screen.
