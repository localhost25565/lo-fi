# Game Plan

A living plan for the game. Update it as decisions are made.

## Concept

_To be decided._ Pitch, core loop, player goal and target audience go here.

## Tech stack

| Part                         | Choice                                | Notes                                                                  |
| ---------------------------- | ------------------------------------- | ---------------------------------------------------------------------- |
| Runtime, bundler, dev server | **Bun 1.5**                           | `bun --hot` for dev, `Bun.build` for production, `bun test` for tests. |
| 3D                           | **three.js** (latest release)         | All visuals generated in code; no external engine.                     |
| Language                     | **JavaScript, typed with TypeScript** | TypeScript is used **only for type checking**.                         |
| Linting                      | **`bun lint`**                        | Built into Bun. No ESLint.                                             |
| Formatting                   | **`bun fmt`**                         | Built into Bun. No Prettier.                                           |
| Testing                      | **`bun test`**                        | Built into Bun. Deterministic tests of core logic only (see Testing).  |

No extra tools for linting, formatting or testing: Bun covers all three. Settings live in `bunfig.toml`
(`bun lint --init` and `bun fmt --init` add the sections).

### Commands

```bash
bun run typecheck    # bunx tsc --noEmit
bun lint             # find problems (bun lint --fix to fix them)
bun fmt              # format files (bun fmt --check in CI: fails if anything is unformatted)
bun test             # run the tests
```

CI runs `bunx tsc --noEmit`, `bun lint`, `bun fmt --check` and `bun test` on every push; any failure blocks the deploy.

### TypeScript: types only

The code must stay plain JavaScript plus type annotations, so stripping the types leaves working JS.
Not allowed: `enum`, `namespace`, constructor parameter properties (`constructor(private x)`),
`import x = require()`, decorators, or anything else that makes TypeScript generate code.

`tsconfig.json` enforces this:

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "Preserve",
    "moduleResolution": "bundler",
    "lib": ["ESNext", "DOM", "DOM.Iterable"],
    "noEmit": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "strict": true,
    "skipLibCheck": true,
    "types": ["bun"]
  }
}
```

`bunx tsc --noEmit` is the type check; it never produces output files.

## Testing

### Every test is deterministic

The same code must give the same result on every run, on every machine. So a test never depends on:

- **Randomness:** game code takes a seeded random number generator as input instead of calling
  `Math.random()` directly; tests pass a fixed seed.
- **Time:** game code takes the current time or the elapsed time step as input instead of reading `Date.now()`
  or `performance.now()`; tests pass fixed values and step the simulation by hand.
- **The network, the file system or storage:** tests pass plain data in and check plain data out.
- **Rendering, the GPU or the browser:** no WebGL, no DOM, no screenshots.
- **Other tests:** each test sets up its own state; order doesn't matter (`bun test --randomize` must pass too).
- **Timing:** no sleeps, no waiting for timers, no retries.

A test that fails only sometimes is a bug: fix it or delete it, never retry it.

### Only core components

Test the logic that would break the game, or a player's progress, if it were wrong:

- The core simulation and game rules (the game loop's state updates).
- The economy: prices, rewards, balances.
- Saving and loading, including migrating saves from older versions.
- Any pure math the game relies on (collision, movement, procedural generation from a seed).

Don't test:

- three.js itself, meshes, materials, shaders or how things look.
- UI layout, CSS, menus and button wiring.
- Simple getters, constants and config tables.
- Code that only passes data through to something else.
- The same behavior twice in slightly different ways.

If a test wouldn't catch a bug a player could notice, it isn't worth keeping.

### Layout

Tests sit next to the code they test, named `*.test.ts` (for example `src/game/economy.test.ts`).

## Milestones

1. **Setup:** Bun project, three.js scene rendering, tsconfig above; type check, lint, format check and tests in CI.
2. **Prototype:** core loop playable on desktop and phone.
3. **Content:** _to be decided._
4. **Polish:** sound, UI, performance on low-end phones.
5. **Release:** installable web app first, then app stores (see below).

## Open questions

- What is the game, and who is it for? (Affects store kids policies if aimed at children.)
- App stores: wrap the web build for Google Play and the App Store, or stay web only?
- Saves: local only, or cloud saves too?
