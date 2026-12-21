# lo-fi

A chill, educational pet care game for all ages, built with Bun and three.js.
`GAME_PLAN.md` is the plan and the source of truth.

## Commands

Needs [Bun](https://bun.com) 1.5.

```bash
bun install          # install dependencies
bun run dev          # dev server with hot reload (bun --hot ./index.html)
bun run gallery      # dev-only model gallery: every animal and its animations
bun run build        # production build into dist/ (add --dev to keep the dev overlay)
bun run preview      # serve dist/ locally (PORT, default 4173)

bun run typecheck    # bunx tsc --noEmit
bun lint             # find problems (bun lint --fix to fix them)
bun fmt              # format files (bun fmt --check fails if anything is unformatted)
bun test             # run the tests (bun test --randomize to shuffle their order)
```

CI (`.github/workflows/ci.yml`) runs the type check, lint, format check, tests and build on every
push and pull request.

## Playing

The game starts on the **home map**, a honeycomb of your habitats (first launch comes later:
for now a new game is the seeded starting world with all eight animals, 100 coins and some of
each food). Tap a cell to fly in; pinch or scroll out past the farthest zoom to go back. The
bottom bar has **Feed** (tap the floor to drop a portion from your supplies; `1`), **Clean**
(drag to scrub; `2`), **Pets** (each pet's info: needs, growing up, rename, medicine),
**Shop** (pets, food, medicine, bigger homes and tank gear) and **Home**. `Esc` closes a
panel, turns the tool off, or goes back to the map.

- **Allowance:** your parents come once a game day between 9 AM and 3 PM and pay more for
  healthy pets and clean homes (`src/content/economy.ts`).
- **Levels:** XP comes only from care; a new habitat unlocks at levels 10, 20 and 30
  (`src/content/progress.ts`). Tap **+** on the map to add it.
- **Babies:** a healthy grown-up pair of a breed, in a home with comfortable room for the
  young once grown, can have babies. Name them in Pets.
- **Saving:** the game saves on this device (IndexedDB, gzipped) when hidden or closed, after
  purchases and every 20 seconds. Settings (graphics, sound, reduce motion) are saved apart,
  per device, from the gear button on the map. Nothing happens while the game is closed.

## Dev tools

- **Graphics setting:** `?quality=low`, `?quality=medium` or `?quality=high` in the URL. Without it,
  touch devices start on low and others on medium.
- **Dev overlay:** fps, frame time, draw calls, triangles and memory, in dev builds only. The
  backquote key (`` ` ``) toggles it.
- **Camera:** drag to turn, pinch or scroll to zoom.
- **Game speed:** a 1×/10×/60× button (dev builds only), or `?speed=60`, to watch warning
  signs, sickness and death without waiting.
- **Start habitat:** `?habitat=0` to `4` (dev builds only).
- **New game:** `?new=1` ignores the save (dev builds only; the next save overwrites it).
- **XP:** `?xp=1800` adds XP once, to check level unlocks (dev builds only).
- **Model gallery:** `bun run gallery`, then `?breed=husky`, `?action=sleep`, `?state=sick`,
  `?angle=1.57`, `?quality=high`.

## Deploying

`dist/` is plain static files: any static host can serve it. It is an installable web app with a
service worker that precaches every file, so the game works offline after the first visit.
