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
bun run server       # the online server (needs Postgres; see "Online" below)

bun run typecheck    # bunx tsc --noEmit
bun lint             # find problems (bun lint --fix to fix them)
bun fmt              # format files (bun fmt --check fails if anything is unformatted)
bun test             # run the tests (bun test --randomize to shuffle their order)
```

CI (`.github/workflows/ci.yml`) runs the type check, lint, format check, tests and build on every
push and pull request, with a Postgres service for the server tests.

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
do each thing: look around, feed, clean, open your pet's info, points out the Shop, has
you play as your pet for a moment, then points out Home. Skip it at any step; replay it from Settings. After that, a **one-time tip**
explains things the first time they happen (the first hunger, dirty home, sickness,
allowance and habitat unlock). What you've seen is saved, so nothing repeats.

The game opens in your pet's home; **Home** shows the **home map**, a honeycomb of your
habitats. Tap a cell to fly in; pinch or scroll out past the farthest zoom to go back. The
bottom bar has **Feed** (tap the floor to drop a portion from your supplies; `1`), **Clean**
(drag to scrub; in a tank, vacuum the gravel; `2`), **Build** (`3`), **Brush** (stroke a pet
with a coat; `4`) or, in a tank, **Water** (a 25% water change; `4`), **Pets** (each pet's
info: needs, care guide, growing up, rename, medicine, walks, time out of the cage, a tank's
water test), **Shop** (pets, food, toys and decor, medicine, bigger homes) and **Home**.
`Esc` closes a panel, turns the tool off, or goes back to the map.

**Deeper care.** Every need is true to life and simple, with clear warning signs before
harm, and each breed's care guide says what it needs (`src/content/animals/`):

- **Eyes:** a Persian's flat face lets tears spill over, so its eyes need a gentle wipe every
  day (**Wipe eyes** in its info); left too long they get sore.
- **Grooming:** a Persian needs brushing daily, a Golden Retriever a few times a week and a
  Husky or British Shorthair weekly. Shedding coats leave fur about, more when unbrushed.
- **Walks and time out:** dogs need daily walks (a yard alone isn't enough, least of all for a
  Husky); birds need time out of the cage every day. Start either from the pet's info.
- **Play, scratching and hiding:** pets use the toys and furniture in their home: cats
  scratch posts and climb cat trees, dogs chase balls and chew ropes, birds swing, ring bells
  and chew, fish hide among plants and in caves. Without them the need runs down and shows.
- **Tank water:** fish waste makes ammonia; a filter's bacteria (which take days to grow in a
  new filter) turn it into nitrite, then nitrate; plants take up some nitrate; partial water
  changes remove the rest (`src/content/water.ts`). Bettas need a heater, cockatiels a night
  light against night frights, cats a litter box.

Where each care fact comes from, and which still need checking, is in `docs/FACT_SOURCES.md`.

**Build mode** (its own chunk, loaded when first opened): a tray of your things to place,
and the surfaces for this home (wallpaper and floor, ground, cage lining, tank substrate and
background). Drag an item to move it: furniture snaps to a grid and turns in quarter turns,
plants, rocks and small toys go anywhere. A ring shows where it can go (green) or can't
(coral). Turn it or put it away from the tray. Items bought in the Shop for the home you're
in are placed at once. Balls roll and swings swing (a small physics engine of its own,
`src/sim/physics/`): pets push them, and a tap flicks them.

**Play as a pet:** with no tool selected, tap a pet. Move with the joystick (touch; its side
is in Settings) or `WASD`/arrow keys; the special move is a button or `Space` (a dog
sprints, a cat pounces, a bird flies up, a fish darts); tap **Leave** or press `Esc` to hand
it back. The camera follows behind. A hungry, tired or sick pet is slower and can't do
tricks, and no pet can leave its home or walk through furniture.

- **Allowance:** your parents come once a game day between 9 AM and 3 PM and pay more for
  healthy pets and clean homes (`src/content/economy.ts`).
- **Levels:** XP comes only from care; a new habitat unlocks at levels 10, 20 and 30
  (`src/content/progress.ts`). Tap **+** on the map to add it.
- **Babies:** a healthy grown-up pair of a breed, in a home with comfortable room for the
  young once grown, can have babies. Name them in Pets.
- **Saving:** the game saves on this device (IndexedDB, gzipped, versioned: older saves are
  migrated step by step in `src/save/migrate.ts`) when hidden or closed, after purchases and
  every 20 seconds. A game saved before first launch existed keeps its pets and only asks
  for a name and a look; a game from before build mode gets each home's starting items, its
  tank gear as placed items. Nothing happens while the game is closed.

**Settings** (the gear button on the home map): your name and character, replay the tour,
the online account, and, saved apart per device (`src/save/settings.ts`):

- **Graphics:** Auto, Low, Medium or High, applied at once (smoother edges change at the next
  start). Auto picks a level from a short check of the device the first time the game opens
  (`src/render/benchmark.ts`: a few milliseconds of 3D math, remembered on the device) and steps down
  if the game keeps struggling. At every level the render resolution drops a little while
  frames are slow and comes back when they're fast again (down to 60%).
- **Sound:** separate **Music** and **Effects** volumes. All of it is made in code with Web
  Audio (`src/audio/`): a calm, warm lo-fi loop (electric piano, bass, soft drums, a bell
  melody, vinyl crackle; quieter drums at night), gentle taps for buttons and soft pet sounds.
  It stays silent until your first tap, click or key, pauses while the game is hidden, and is
  never needed: everything it says is on screen too.
- **Text size:** Default, Large or Larger, on top of the browser's own text size (all sizes are
  in `rem`).
- **Reduce motion:** follow the system, on or off. On, it stops camera flights, bouncing and
  sliding everywhere.
- **Joystick side** for playing as a pet.

**Keyboard** (desktop): everything works without a mouse. `Tab` moves between controls,
`Enter` or `Space` presses them, `Esc` closes a panel and focus goes back to the button that
opened it. Tools are `1` to `4`; `E` uses the selected tool (feed near your pets, scrub, brush
the pet that needs it). Arrow keys turn the camera and `+`/`-` zoom. In build mode, select a
thing from **Placed here**, then arrow keys move it, `R` turns it and `Delete` puts it away.
Every control has a screen-reader label, and a pet's state is always shown in words and an
icon, never by color alone.

**Text:** every player-facing word is in `src/text/`: `ui.ts` (the game's screens), `content.ts`
(breeds, care guides, items, shop) and `pages.ts` (the web pages), ready for translation.

## Online

Online features are extras: the whole game plays with no connection, and the online parts
(the **Friends** button on the home map, the online account in Settings) appear only once the
game reaches its server. If the server goes away, the game carries on and quietly looks again.

- **Going online** is the player's choice (Friends, then **Go online**). It makes an account with
  nothing but the in-game name: no email, no real name, no password. A random login token is
  kept on the device (localStorage, never in the save); the server stores only its hash.
- **Friends:** each player has a friend code (`K7M2-QX9P`). Add a friend by code; they accept or
  decline. Friends see each other online, and can **visit** each other's homes, read only: the
  habitats and pets from the friend's cloud save, names checked again, nothing else (no coins,
  supplies or levels). Remove a friend any time.
- **Trading and selling,** only between friends and only through the server, with no chat: an
  offer gives pets, supplies (food, medicine, toys and decor not placed) and coins, and may ask
  for the friend's pets and coins (a sale asks for coins; a gift asks for nothing). Rules in
  `src/sim/trade.ts`, used by both the game and the server:
  - **The server decides.** What's offered leaves the game at once and the server holds it; the
    save without it is written in the same database transaction. Accepting gives exactly what
    was asked (checked), and each pet changes owner by changing its one row. Declining or taking
    an offer back returns it. Each side is received once, together with the save that has it in
    it. So nothing is copied or lost, even across two devices or when an answer is lost.
  - **Care can't be bought or dumped:** sick, dying or dead pets can't be traded, nor one out on
    a walk; a pet arrives exactly as it left (hungry or full, with its health, age and needs).
    Levels and XP never trade; surfaces are owned for good.
  - **Names:** pet names go through the name filter again on the server.
  - A pet arrives in a home with room for it; until there is one, it waits (Friends says so).
  - Limits per side: 3 pets, 8 kinds of item (up to 99 each), 100,000 coins; 10 open offers.
- **Cloud saves:** the save on the device stays the source of truth offline; when online, the
  game sends it up and takes newer ones down (on start, every minute and after trades). Every
  cloud save has a version, and a write must name the version it builds on. **The rule for
  conflicts** (both this device and the cloud changed): a trade always wins (if the cloud save
  holds a trade this device hasn't seen, the cloud's game is kept, so nothing is doubled), else
  the game played longer (more game time) wins, the cloud on a tie (`shared/sync.ts`). Taking the
  cloud's game restarts the game with it, and says so.
- **Another device:** Settings, Online account, **Play on another device** shows a code that
  works once for 10 minutes; type it under Friends on the other device. That device's game is
  replaced by the online one (after asking).
- **Player safety:** block (ends the friendship, drops requests, calls off pending trades and
  stops anything they could send; a blocked player's view of your code is "not found"), and
  report a player's name, a pet's name, their home, a trade or something else (a reason, no
  free text). Reports go to the admin page.
- **Delete online account** (Settings, Online account, or the account button under Friends)
  deletes everything the server holds for the player: account, tokens, cloud save, friends,
  requests, blocks, reports by or about them and their side of trades. Offers made to them go
  back to whoever made them. The game on the device stays.

What the game sends to its server, once the player goes online: the in-game name, the login
token, pet names, and the saved game (for cloud saves and for friends' visits), plus friend
requests, trades and reports as the player makes them.

- **Privacy policy:** `privacy.html` next to the game (the build writes it) and `/privacy` on
  the server, both from `shared/pages.ts` (text in `src/text/pages.ts`); Settings links to it.
  It lists exactly what's above.
- **Account deletion without the game:** `/delete-account` on the server (Google Play requires
  a web page). The player enters their friend code and in-game name; if they match an account,
  it's deleted after 30 days unless someone signs in to it first (which cancels the request:
  there's no email to confirm with). The page answers the same either way. The server checks
  hourly for requests that are due.
- **Request limits:** each client address may make 60 requests at once, refilled at 120 a
  minute, and only 10 account requests (sign up, link a device, deletion requests) refilled at
  2 a minute (`server/rateLimit.ts`). Over the limit: `429` with `Retry-After`. Addresses are
  kept in memory only, for as long as the limit needs them, never stored.

### Running the server locally

The server is a plain Bun program (`server/index.ts`): `Bun.serve` for HTTP and the WebSocket
(`/live`), standard Postgres through Bun's built-in SQL client, settings from environment
variables only, logs to standard output. It applies its migrations (`server/migrations/`) on
start.

```bash
# Postgres (any recent version), for example on Debian or Ubuntu:
sudo apt-get install -y postgresql && sudo service postgresql start
sudo -u postgres psql -c "CREATE USER lofi WITH PASSWORD 'lofi' CREATEDB;"
sudo -u postgres createdb -O lofi lofi        # for the server
sudo -u postgres createdb -O lofi lofi_test   # for the server tests

DATABASE_URL=postgres://lofi:lofi@localhost:5432/lofi bun run server
```

| Variable       | Meaning                                                                | Default |
| -------------- | ---------------------------------------------------------------------- | ------- |
| `DATABASE_URL` | Postgres connection URL (required)                                     |         |
| `PORT`         | Port to listen on                                                      | `8787`  |
| `CORS_ORIGIN`  | Web origin allowed to call the server (tokens, never cookies)          | `*`     |
| `ADMIN_TOKEN`  | Password for the reports page at `/admin` (basic auth); unset: no page |         |
| `TRUST_PROXY`  | `1` behind a proxy that sets `X-Forwarded-For` (for request limits)    | off     |

`GET /health` answers for any host's health checks. The messages between game and server are
in `shared/protocol.ts`.

**Pointing the game at a server:** a dev build (`bun run dev`) uses `http://localhost:8787`, or
the address set in the debug panel (remembered on the device). A production build takes `LOFI_SERVER` at build
time: `LOFI_SERVER=https://example.org bun run build`. Without it, the build has no online
features at all.

**Server tests** (`test/server/`) run against Postgres when `DATABASE_URL` is set and are skipped
otherwise:

```bash
DATABASE_URL=postgres://lofi:lofi@localhost:5432/lofi_test bun test
```

## Dev tools

- **Debug panel:** the bug button (top left) or the backquote key (`` ` ``), in dev builds only.
  It controls the game while you check it by hand:
  - **Time:** 1×, 10× or 60× speed, and skipping to the next noon or midnight.
  - **Go to:** any habitat or the home map.
  - **Player:** coins and levels.
  - **Pet:** a slider for each need, sick, near death, healed, baby or grown up.
  - **Display:** the stats overlay: fps, frame time (and the worst), JavaScript time split into
    sim, scene and draw, draw calls, triangles, memory, graphics level and render resolution.
  - **Game:** a new game (first launch), or the test world with all eight animals. Both replace
    the save.
  - **Server:** the online server's address.
- **Graphics:** Low, High or Auto in Settings.
- **Camera:** drag to turn, pinch or scroll to zoom.
- **Model gallery:** `bun run gallery`, then `?breed=husky`, `?action=sleep`, `?state=sick`,
  `?angle=1.57`, `?quality=high`.

## Deploying

`dist/` is plain static files: any static host can serve it. It is an installable web app with a
service worker that precaches every file, so the game works offline after the first visit.

Every push to `main` that passes CI is published to GitHub Pages (the `deploy` job in
`.github/workflows/ci.yml`), without online features. It needs **Settings → Pages → Source:
GitHub Actions** once.

The online server runs anywhere Bun runs, with any Postgres: set the environment variables above
and run `bun server/index.ts`. It needs a host that keeps it running (WebSockets are long-lived).
