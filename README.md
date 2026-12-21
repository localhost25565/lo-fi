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

**First launch** asks, one screen at a time:

1. **Your in-game name.** It goes through the name filter (`shared/nameFilter.ts`) on the
   device, with a friendly message when a name can't be used. Don't use your real name.
2. **The pets you like best:** cats, dogs, birds or fish. You get one pet of that kind, a
   random starting breed and sex (seeded), in the home it needs, plus 100 coins and a bag
   of its food (`src/content/starters.ts`).
3. **Your character:** parts in slots (skin, hair, top, bottoms, shoes), each in a choice
   of colors, or one of two starting looks (`src/content/character.ts`). The character is
   built in code (`src/render/models/character.ts`). Change it any time from Settings.

Then a short **tour** spotlights the real screen one step at a time and waits for you to
do each thing: look around, feed, clean, open your pet's info, then points out the Shop
and Home. Skip it at any step; replay it from Settings. After that, a **one-time tip**
explains things the first time they happen (the first hunger, dirty home, sickness,
allowance and habitat unlock). What you've seen is saved, so nothing repeats.

The game opens in your pet's home; **Home** shows the **home map**, a honeycomb of your
habitats. Tap a cell to fly in; pinch or scroll out past the farthest zoom to go back. The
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
- **Saving:** the game saves on this device (IndexedDB, gzipped, versioned: older saves are
  migrated step by step in `src/save/migrate.ts`) when hidden or closed, after purchases and
  every 20 seconds. A game saved before first launch existed keeps its pets and only asks
  for a name and a look. Settings (your name and character, graphics, sound, reduce motion,
  replay the tour) are on the gear button on the map; graphics, sound and reduce motion
  are saved apart, per device. Nothing happens while the game is closed.

## Dev tools

- **Graphics setting:** `?quality=low`, `?quality=medium` or `?quality=high` in the URL. Without it,
  touch devices start on low and others on medium.
- **Dev overlay:** fps, frame time, draw calls, triangles and memory, in dev builds only. The
  backquote key (`` ` ``) toggles it.
- **Camera:** drag to turn, pinch or scroll to zoom.
- **Game speed:** a 1×/10×/60× button (dev builds only), or `?speed=60`, to watch warning
  signs, sickness and death without waiting.
- **Start habitat:** `?habitat=0` to `4` (dev builds only).
- **New game:** `?new=1` ignores the save and starts at first launch (dev builds only; the
  next save overwrites it). `?sandbox=1` starts the test world with all eight animals
  instead (no first launch or tour).
- **XP:** `?xp=1800` adds XP once, to check level unlocks (dev builds only).
- **Model gallery:** `bun run gallery`, then `?breed=husky`, `?action=sleep`, `?state=sick`,
  `?angle=1.57`, `?quality=high`.

## Deploying

`dist/` is plain static files: any static host can serve it. It is an installable web app with a
service worker that precaches every file, so the game works offline after the first visit.
