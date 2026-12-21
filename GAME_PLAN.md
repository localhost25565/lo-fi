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

## Privacy and store release

### Audience

**All ages**, mainly people who like caring for animals. The stores and the law treat that as a **mixed audience**:
made for everyone, so children will play too. Google's Families policy and US COPPA (children under 13) apply.

### What the game never does

- **No ads.**
- **No location.**
- **No personal information:** no real names, emails, phone numbers or contacts.
- **No device fingerprinting.** Telling phone from desktop is only for a responsive layout: it happens on the device
  (CSS media queries, screen size) and is never sent anywhere.
- **No chat or free-text messages** between players. Gifts and trades carry no notes. This keeps player names from
  becoming a way to contact a child.

### What the game does send to its server

| Data                                         | Why                                | Store form category         |
| -------------------------------------------- | ---------------------------------- | --------------------------- |
| In-game name (IGN)                           | Friends find each other by name    | User ID                     |
| Login token                                  | Signs the player in                | User ID                     |
| Game saves, tank snapshots                   | Cloud save, friends visiting tanks | App activity / user content |
| Friends list, gifts and trades               | Multiplayer                        | App activity                |
| Random sync ID (only with cloud save)        | Tells a player's saves apart       | Device or other IDs         |
| Frame picture (only if the player shares it) | Shown in the tank's frame          | Photos                      |

Every item here must appear in the privacy policy and in both stores' data forms. Anything added later, such as
crash reporting, gets added here first.

### Player safety

- **Name filter:** names are checked against a word filter when chosen or changed. The name screen says
  "Don't use your real name."
- **Report:** any player can report another player's name or frame picture. Reports go to an admin page.
- **Block:** blocking a player hides their name, tanks and picture and stops their gifts and trade offers.
- **Contact:** a support email or page, listed in the game and on the store pages.

### Frame picture (undecided)

The idea being considered: players choose who sees their picture.

| Setting               | Uploaded | Notes                                                                    |
| --------------------- | -------- | ------------------------------------------------------------------------ |
| **Only me** (default) | No       | Stays on the device. Not collected, nothing to moderate.                 |
| **Friends**           | Yes      | Only players they added can see it.                                      |
| **Everyone**          | Yes      | Anyone who can see their tank. Most exposure: needs report to work well. |

If it's kept:

- **Only me** is the default, and the only choice for players under 13 (a photo of a child is personal information
  under COPPA). A neutral age question ("What year were you born?") at first launch decides this.
- Anyone who isn't allowed to see a picture sees a default picture made by the game.
- Switching back to **Only me** deletes the copy on the server.
- Every shared picture can be reported, and an admin can remove it.

The other options are keeping it device-only for everyone, or removing it.

### Required before submitting to the stores

- [ ] Privacy policy page (public URL), matching the table above.
- [ ] Google Play: Data safety form, target audience (all ages) and content rating questionnaire.
- [ ] Apple: App Privacy form and age rating questionnaire.
- [ ] Delete account in the game (deletes the IGN, saves, friends, offers and pictures on the server), plus a web
      page for deletion requests (Google requires one).
- [ ] Name filter, report and block working.
- [ ] Support contact published.

This is a plan, not legal advice: check Google's and Apple's current policy pages before submitting.

## Milestones

1. **Setup:** Bun project, three.js scene rendering, tsconfig above; type check, lint, format check and tests in CI.
2. **Prototype:** core loop playable on desktop and phone.
3. **Content:** _to be decided._
4. **Polish:** sound, UI, performance on low-end phones.
5. **Release:** installable web app first, then app stores (see below).

## Open questions

- What is the game? (Audience decided: all ages, see Privacy and store release.)
- Frame picture: keep with a visibility setting, keep device-only, or remove?
- App stores: wrap the web build for Google Play and the App Store, or stay web only?
- Saves: local only, or cloud saves too?
