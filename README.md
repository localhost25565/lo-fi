# lo-fi

A chill, educational pet care game for all ages, built with Bun and three.js.
`GAME_PLAN.md` is the plan and the source of truth.

## Commands

Needs [Bun](https://bun.com) 1.5.

```bash
bun install          # install dependencies
bun run dev          # dev server with hot reload (bun --hot ./index.html)
bun run build        # production build into dist/ (add --dev to keep the dev overlay)
bun run preview      # serve dist/ locally (PORT, default 4173)

bun run typecheck    # bunx tsc --noEmit
bun lint             # find problems (bun lint --fix to fix them)
bun fmt              # format files (bun fmt --check fails if anything is unformatted)
bun test             # run the tests (bun test --randomize to shuffle their order)
```

CI (`.github/workflows/ci.yml`) runs the type check, lint, format check, tests and build on every
push and pull request.

## Dev tools

- **Graphics setting:** `?quality=low`, `?quality=medium` or `?quality=high` in the URL. Without it,
  touch devices start on low and others on medium.
- **Dev overlay:** fps, frame time, draw calls, triangles and memory, in dev builds only. The
  backquote key (`` ` ``) toggles it.
- **Camera:** drag to turn, pinch or scroll to zoom.

## Deploying

`dist/` is plain static files: any static host can serve it. It is an installable web app with a
service worker that precaches every file, so the game works offline after the first visit.
