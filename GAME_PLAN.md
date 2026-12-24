# Game Plan

A living plan for the game. Update it as decisions are made.

## Concept

A chill, educational pet care game for all ages. Players learn how to look after real animals by doing it: every
pet's needs, behavior and problems work the way they do in real life. It is a new project, not a rewrite of an
earlier game: it may have some of the same kinds of features, but it is a fresh codebase with its own setup, and
no code is copied from the earlier game.

**Pets:** cats, dogs, birds and goats, and fish in tanks, with room to add more kinds later (such as chickens and
snakes) and plants. Each lives in a habitat that suits it (see Habitats and decorating).

### Pillars

- **True to life:** food, housing, health and behavior follow real pet care. If it would be wrong for a real pet,
  it's wrong in the game.
- **Simple over exact:** when real life is too complicated to explain or build, keep the lesson and simplify the
  details. Players should always be able to tell what went wrong and how to fix it.
- **Animals are living beings:** care matters. Neglect has real consequences, up to a pet dying (see Life and
  death).
- **Learn by doing:** players learn from what their pets show them, not from walls of text. A short care guide
  explains why, once they've seen it, in the pet's info panel.
- **Chill pace:** the game is calm to play. Players earn money to add new pets and things, at a pace that doesn't
  rush them.

### Core loop

The core loop is what the player does over and over:

1. **Notice:** pets show what they need through behavior, like real animals (a cat ignoring a dirty litter box, a
   dog pacing by the door, a bird plucking feathers, a goat calling because it's alone), with UI to help: the
   border on a habitat's cell in the home map, and simple signs on or near the pet. Behavior comes first; the UI
   points the player to it. What the UI looks like is not decided.
2. **Care:** feed the right amount of the right food, clean, groom, play, exercise, give them space.
3. **See it work:** pets get healthier and happier, show new behavior and trust the player more.
4. **Grow:** earn allowance and XP, then add pets, items and new habitats as the player levels up.

### The player

**A teen, around 13 to 16**, living at home and looking after their own pets. Their parents pay the allowance
(see Money). This is the character in the game; the players themselves can be any age (see Audience).

### Setting: the home map

The player's home is a **honeycomb of habitats**, like the app grid on Apple Watch. Each cell is one habitat shown
as a cut-away room, open at the front like a dollhouse, in the stylized low-poly style.

- **Only what the player has is shown:** their habitats, plus an empty cell when a new habitat is ready to add. No
  locked cells.
- **Tap a cell** and the camera flies into that habitat; pinch out to go back to the map.
- **Pets that need attention** are shown on their cell, most likely with a border around it (not final). It must
  not rely on color alone (for example, it also pulses or thickens).
- **The map grows outward** from the center as habitats are added; the player chooses where each new one goes.
- **Habitats can repeat:** a player can have several of the same type (for example three tanks set up as an
  aquarium, a paludarium and a terrarium).
- **All habitats keep running** while the game is open. Only the one the player is in is drawn in full detail;
  on the map the others are drawn simply, to protect 60 fps.

### Levels

- **XP comes from care:** feeding the right amount, cleaning, playing, healthy pets, raising babies. Neglect earns
  none.
- **XP can't be bought.** Levels show how good a carer the player is.
- **New habitats unlock at levels,** for example 10, 20 and 30. The levels are data, tuned by playtesting.
- **On each unlock** the player picks the habitat type (house room, yard, cage, tank) and where it goes on the map.

### First launch

1. **In-game name (IGN):** asked first, checked by the name filter (see Player safety).
2. **Favorite pets:** the player picks the kind of pets they like (cats, dogs, birds, fish). This decides their
   first habitat and their first pet: a random breed of that kind (for example a Persian or a British Shorthair
   for cats), picked with the seeded random.
3. **Character customization:** the player makes their character (see Customization). Changeable any time later.

### Onboarding (first few minutes)

A **product tour**: right after first launch, the game spotlights one part of the screen at a time with a short
tip, and the player does each step for real.

- **Learn by doing:** each step waits for the player to do the action (feed, scrub, open the pet's info), then
  moves on. No step is just reading.
- **Short:** about six or seven steps, one short sentence each. Draft:
  1. Look around: drag to turn, pinch to zoom.
  2. Meet your pet: the camera eases to it.
  3. Feed: select the Feed tool and drop a little food (not too much: overfeeding harms pets).
  4. Clean: select Clean and scrub.
  5. Pets: open your pet's info panel to see its needs and care guide.
  6. Play as your pet: tap it, then leave again.
  7. Shop and Home: pointed out, not forced.
- **Skippable and replayable:** a Skip button on every step; the tour can be replayed from Settings.
- **Tips at the right moment afterwards:** a one-time tip the first time something new happens (the first
  allowance, the first warning signs of sickness, the first level unlock, the first time in build mode or the
  shop), instead of explaining everything up front.
- **Styled per Apple's guidelines:** brief, dims the rest of the screen gently, respects reduce motion.
- **Saved:** which steps and tips have been seen is part of the save, so they never repeat.

### Time

- **Day and night:** a short cycle, about **5 minutes of day and 5 minutes of night** (not final).
- **While the game is closed, the game pauses.** Nothing happens to pets while the player is away: no hunger, no
  sickness, no death, no allowance. Pets only change while the player can see them and act, which keeps the
  "warning signs first" rule fair.

### Customization

- **The player's character:** made at first launch and changeable any time: body, skin tone, face, hair, and
  clothes in slots (hat, top, bottoms, shoes, full outfits). Shown in pose mode.
- **Default looks (a small color nod):** the two starting presets use a familiar color scheme as a quiet easter egg:
  one with medium-tan skin, dark brown hair, a teal top and blue jeans; one with light skin, orange hair, a green top
  and brown pants. Only the colors: the characters are our own smooth, rounded design, with no blocky shapes, pixel
  textures, names or logos from any other game, and the store listing never mentions it. Colors come from our own
  palette.
- **Pets:** every pet has a look of its own, changed any time from its panel ("Change look"), on a screen like the
  character's: the pet on a turntable (birds on a perch, fish floating), poses to see it move, eat and sleep, and the
  choices beside it. Dogs and cats have tabs for coat, markings, eyes, collar and bandana; birds and fish have the
  color regions they have. Each breed's real varieties are there to start from.
- **Pet accessories:** some pets can wear accessories. Dogs and cats have a collar (plain, or with a name tag, a bone
  tag or a bell) and a bandana (plain or dotted) at the neck, worn alone or together, with a line on wearing them
  safely. Hats, sweaters and something for birds may come later; fish have none.
- **True to life:** accessories are only ones a real pet could safely wear, and never affect the pet's health or
  needs. Sweaters are for looks (or warmth for short-coated dogs); nothing that hurts or restricts a pet.
- **From the shop:** clothes and accessories are items, bought with allowance and tradeable with friends. (For now
  every one is free to use, for people and pets.)

### Where pets come from

- **The shop:** players buy new pets in the shop, with their allowance.
- **Naming:** players name their pets. Pet names go through the same name filter as player names (see Player
  safety), since friends can see them.
- **Shelters (later):** adopting from a shelter may be added in the future.

### Personalities

Each pet has **one simple personality**, picked at random (seeded) when it's born or bought, for example playful,
shy, lazy or curious. It changes how the pet behaves (how much it explores, hides, rests or wants to play, and which
toys it likes), never its real needs: a shy dog still needs walks. A few personalities only, kept simple.

### Money

Players earn an **allowance from their parents for taking good care of their pets**. Healthy, happy pets and clean
homes earn more; neglect earns less. Money buys new pets, food, care items and things for the pets' homes in the
shop.

**When parents pay:** once a day, at a random time between morning and afternoon in game time (not final). How care
turns into the amount: not decided.

### Habitats and decorating

Inspired by house-decorating games: every home can be customized, and pets use what the player places.

| Habitat       | Surfaces                                        | Things to place                                                            |
| ------------- | ----------------------------------------------- | -------------------------------------------------------------------------- |
| House         | wallpaper, flooring                             | furniture, beds, cat trees, scratching posts, toys, litter box, food bowls |
| Yard / coop   | grass, paths, fences                            | coop, dog house, nesting boxes, feeders                                    |
| Cage / aviary | cage style, floor lining                        | perches, swings, ladders, chew toys, bowls                                 |
| Tank          | background, substrate (sand, gravel), its shape | rocks, driftwood, caves, live plants, heater, filter, heat lamp            |

**Tank** covers every glass enclosure. Its water level decides what it is: all water is an aquarium, part water
and part land is a paludarium, no water is a terrarium (all are kinds of vivarium). The kind comes from how the
player sets it up, never from a list, and the game can show the real name ("Tank (paludarium)") to teach it.

**Items offer needs.** Each item lists what it's good for (a scratching post offers scratching to cats, a cave
offers hiding to fish). A pet picks the item that best meets its most urgent need. A pet missing something it
needs shows it, which teaches the player what to buy.

**Size and upgrades.** Every habitat has a size, and size matters the way it does in real life:

- **Each animal has a minimum size and a comfortable size** in its data (for example a betta's minimum tank, a
  goldfish's much bigger one). Below the minimum it isn't sold for that habitat; between minimum and comfortable
  it's cramped and gets stressed.
- **Overcrowding harms pets:** too many animals for the space makes them stressed, then sick (and, in tanks,
  dirties the water faster). Players learn real stocking limits this way.
- **Habitats can be upgraded** to bigger sizes in the shop.
- **Tanks** grow in real sizes, in gallons and liters: a round **5 gal (19 L) bowl**, then 15 gal (57 L), 40 gal
  (151 L) and 125 gal (473 L) tanks (not final). The lesson is size and gear, not shape: a betta can live well in
  the 5 gal bowl once it has a heater and a filter, but a goldfish's minimum size rules the bowl out, which is how
  the game teaches that the small goldfish bowl is a myth.
- **Other habitats** (house rooms, yards, cages): how they're upgraded is not decided.

**Placement** is set per item:

- **Grid:** big or structural things (furniture, beds, cat trees, litter boxes, coops, wall items, tank gear);
  snaps to cells, turns in 90° steps.
- **Free:** natural or small things (rocks, driftwood, plants, moss, small toys, shaping the tank's sand and
  land); any position and angle, with a little pull toward nearby surfaces so it's easy to set down on touch.
- Both: items can't overlap, and only go where they suit (the right habitat, zone and surface).

**Physics and interactions** for some items: a ball rolls and the dog chases it, a feather toy dangles for the
cat, a swing rocks when the bird lands, a log floats, bubbles rise, plants sway in the current. Players can tap,
flick, drag and push items. Most items stay still and cost nothing.

### Life and death

Pets are living beings, and the game shows it:

- **Neglect and overfeeding** both harm pets. Not feeding, not cleaning, overfeeding or the wrong home makes a pet
  unhappy, then sick.
- **A pet that is really neglected can die.** No rehoming instead: the loss is meant to be felt.
- **Warning signs first:** a pet never dies without clear, growing signs the player could see and act on (behavior,
  look, messages), and with time to fix things.
- **Shown with care:** death is calm and respectful, never graphic, since the game is for all ages.
- **Growing up:** pets age and grow (a kitten becomes a cat, fry become fish), and their needs change as they do.
- **No death from old age (for now):** only neglect can kill a pet.
- **Babies:** a species can breed in the game if it breeds in captivity in real life, the way it does in real
  life (a pair, the right conditions, care for the young). Each species' data says whether it can, so every animal added later follows the same rule. Babies grow up
  and can be kept, or traded and sold to other players. How long growing up takes: not decided.
- **Getting better:** a sick pet recovers when the cause is fixed (cleaning its home, the right food, the right
  conditions) or with medicine and care items from the shop.

### Not in the game (for now)

- **Vets.**
- **Harmful foods** such as chocolate: everything the game offers is safe food; the lesson is the right food in the
  right amount.

### Examples of real-life care the game teaches

- **Cats:** a clean litter box, scratching posts, high places to rest.
- **Dogs:** daily walks and play, training with rewards.
- **Birds:** a big enough cage, time out of it, company.
- **Goats:** herd animals that need at least one goat friend, hay and things to browse, shelter, hoof trimming.
- **Fish:** clean, cycled water, the right tank size and tank mates, not overfeeding.

Each fact used in the game is checked against a reliable source (vets, animal welfare groups) before it ships.

### Starting animals

The first eight, two of each kind. Goats come later. Care notes are a starting point, to be checked against sources
like every other fact.

| Kind | Animal              | What it teaches                                                                                                                                                             |
| ---- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dog  | Golden Retriever    | Lots of daily exercise and play; sheds and needs regular brushing; gains weight easily if overfed.                                                                          |
| Dog  | Husky               | Very high energy; heavy seasonal shedding; struggles in heat; escapes a yard that isn't secure. A harder dog: not every breed suits every home.                             |
| Fish | Betta splendens     | Needs a heated, filtered tank (not a bowl), gentle water flow and access to the surface to breathe air; males can't share a tank with other males.                          |
| Fish | Common goldfish     | The baseline fish, but not an easy one: grows large, lives many years and makes a lot of waste, so it needs a big tank or a pond. Teaches that the goldfish bowl is a myth. |
| Bird | Budgerigar (budgie) | A flock bird: happiest in pairs or with lots of daily attention; a varied diet, not seeds only; toys to chew and climb.                                                     |
| Bird | Cockatiel           | Social and needs daily time out of the cage; can panic in the dark ("night frights"), so a dim light at night helps; lives many years.                                      |
| Cat  | Persian             | Long coat needs daily brushing; flat face means daily eye cleaning and care in hot weather; a calm indoor cat.                                                              |
| Cat  | British Shorthair   | Easygoing; dense coat needs weekly brushing; prone to weight gain, so portions matter (ties into overfeeding).                                                              |

The prototype has **all eight**, each kept simple at first (see Roadmap).

## Art style

**Smooth, toy-like 3D.** People and animals look like soft vinyl toys: rounded one-piece bodies, clean color regions
with crisp edges, and a matte finish in soft light. Cute and cozy, but true to life in what makes each animal itself.
The nature around them stays chunky and faceted.

The style was worked out from reference images. They are not stored in the repository (some aren't free to use),
and no image, model or character from them is copied: only the style is described here.

### Three looks, one world

| Look                                | Used for                             | In short                                                                              |
| ----------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| **Smooth toy-like people and pets** | the player, every pet and animal     | Rounded one-piece bodies, clean color regions with crisp edges, simple friendly faces |
| **Rounded toy-like items**          | furniture, pet items, decor, gear    | Chunky shapes with rounded, bevelled edges, like vinyl toys or clay                   |
| **Chunky faceted nature**           | rocks, trees, plants, coral, terrain | Broad visible facets, stacked tiers (pine trees), simple blobs (bushes)               |

All three share the same palette, matte finish and lighting, which is what makes them feel like one world.

### Animals

- **Real proportions:** each breed is recognizable from its silhouette alone (a Golden Retriever's build and feathered
  tail, a Husky's mask and curled tail, a Persian's flat face and round body, a betta's long fins), with a slightly
  bigger head and paws than in life. Not chibi cartoon animals.
- **Smooth, one-piece surface:** the body, legs, neck and head flow into each other with no seams or visible facets.
- **Markings:** clean color regions with crisp edges, each its own part of the look: blaze, mask, brow spots, bib, belly,
  socks and tail tip on dogs and cats; cap, cheeks, breast and wing bars on birds; belly and tail color on fish. Only
  fins fade softly toward the edge.
- **Thin parts** (ears, fins, wings, tails) are thin shapes with a little thickness; fins are paler toward the edge
  and slightly see-through on higher settings.
- **Faces:** glossy eyes set almost flush with the head. Dogs and cats have a colored iris (brown, blue, copper) around
  a dark pupil, a slit on cats; birds and fish have plain black eyes. No white around them and no painted highlight: the
  shine comes from the light. Matte shaped noses, a smile with a dark lip line, a red tongue on dogs, fine whiskers on
  cats.
- **Real coat colors:** colors follow real breeds and varieties (no pink or blue dogs).
- **Babies:** rounder bodies, bigger heads and shorter legs than adults, growing into adult proportions.
- **Poses with personality:** sitting, lying down, rolling over, stretching, mid-stride.

### Items and decor

- Rounded, bevelled edges and chunky, slightly squashed proportions: thick cushions, stubby legs, big knobs.
- Mostly one solid color per part, with small simple decals where needed (paw prints, stripes).
- Cute touches on pet items are welcome (a frog-shaped bowl, a cat-ear bowl).

### Nature

- Rocks and cliffs with broad flat facets; moss as separate caps on top.
- Trees as stacked chunky tiers; bushes as simple rounded blobs; leaves as flat shapes with zigzag edges.
- Ground and sand mostly flat color, with at most a faint variation.

### Color

- **Pastel-bright:** saturated but soft, never neon or harsh; natural colors for animals and plants.
- **One palette in one place** (`src/render/palette.ts`), used by every model, so everything matches.
- **No detailed textures:** color comes from vertex colors and gradients.

### Light and materials

- **Soft light from above:** a sky-and-ground light (`HemisphereLight`) plus one soft main light.
- **Clear, soft shadows** on the ground, and gentle darkening where objects meet the ground or each other
  (computed once when a model is built, not live).
- **A faint lighter edge** on animals (a small rim-light tweak to the standard material) to separate them from the
  background.
- **Matte everywhere,** except eyes (glossy) and things that are shiny in real life (water, glass).
- **Warm day, calm night,** to match the chill pace.

### Characters

- Toy-like proportions: a big round head on a slim body, about three heads tall. A simple friendly face (tall black eyes,
  brows, a button nose, a small smile, blushing cheeks) and soft mitten hands with a thumb. The player is still a teen
  in the story.
- **Built from parts in slots:** skin, hair, hat, glasses, top, bottoms and shoes (full outfits later), so character
  customization can swap them. Parts are one skinned model, so any mix moves as one.

### Performance

- Low polygon counts and no textures help hold 60 fps on the low graphics setting.
- Effects that cost more (see-through fins, extra detail) are only on higher settings.

### Models built in code

Every model is built in code: no model or texture files. To make that look and move well:

- **A modeling kit** of reusable builders in `src/render/kit/`: rounded boxes and capsules (for items), sculpted bodies
  (simple shapes melted into one smooth surface, for people and animals), tubes for tails and cords, shells, fins and
  wings. Each breed is the kit plus numbers:
  proportions, colors and markings live in the breed's data file.
- **Markings painted in code:** masks, patches, stripes and socks are shapes in space. The surface is cut along their
  edges, so borders stay crisp without textures.
- **Shape first, colors after:** a builder names regions (back, blaze, socks, collar), never colors, and cuts in every
  marking its animal can have. Each pet's look then dyes that one shape, which takes a few milliseconds, so trying
  colors is instant. Collars and bandanas are fitted to the breed's own body and built the first time they're worn.
- **Detail scales with the graphics setting:** the same builder makes fewer facets on low and more on high.
- **One shape per breed is built once** and shared by every pet of that breed. Pets that look the same share their
  colors too, and a look's colors are released when no pet on screen wears it.

### Animation in code

Animals are animated by rules, not keyframes, so they react to what's happening instead of replaying clips:

- **Skeletons built in code:** each model gets bones (spine, neck, tail, legs) and bends smoothly around them.
- **Gaits from rhythm:** each leg moves on its own timing (a dog's trot, a cat's walk, a bird's hop); feet are
  placed on the ground with simple inverse kinematics so they don't slide.
- **Swimming as a wave:** fish bend in a wave that travels from head to tail, faster when they swim faster.
- **Follow-through:** tails, ears, fins and long coats trail and settle on springs, so motion looks soft and alive.
- **Small life details:** breathing, blinking, ear twitches, looking at the player or at a toy, stretching after
  sleep.
- **Moods and actions blend:** idle, walk, run, eat, play, sleep and sick each have a pose and a way of moving, and
  the animal blends smoothly between them.
- **Driven by the simulation:** `sim/` says what the animal is doing and how it feels (hungry, sick, playful);
  `render/` decides how that looks. Animation lives only in `render/`, so it never affects game results.

### Checking the art

- **A gallery page** (a dev-only page) shows every animal, plant and item from all sides, playing each animation,
  at each graphics setting. Every model is checked there before it goes in the game.
- **Work from real photos and videos** of each breed: silhouette first, then face and markings, then movement.

## Controls and platforms

- **Apple's design guidelines:** the UI and animation follow the latest Apple Human Interface Guidelines (layout,
  controls, motion and accessibility), on every platform. Notes:
  - Fluid, interruptible motion with spring animations; respects "reduce motion".
  - Tap targets at least 44 × 44 points.
  - Apple's own fonts (SF Pro) and icons (SF Symbols) are licensed only for Apple platforms, so the game doesn't ship
    them (see Fonts and Icons below).
- **Fonts:** web-safe system fonts only, no font files to download:
  `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Each device shows its own
  system font (San Francisco on Apple devices, Roboto on Android, Segoe UI on Windows), so the UI feels native
  everywhere at no download cost.
- **Icons:** plain **SVG files** in the repository (`src/ui/icons/`), no npm package.
  - Icons come from [Lucide](https://lucide.dev/icons): each one the game uses is downloaded as an `.svg` file and
    committed. Lucide's ISC license is kept beside them (`src/ui/icons/LICENSE`), as the license requires.
  - Icons Lucide doesn't have (pet-specific ones, for example) are drawn as our own SVGs in Lucide's style: a
    24 × 24 grid, 2px strokes, round line ends and joins, no fills, `currentColor` so they take the text color.
  - **Minimal SVG:** each file keeps only the `viewBox` and the shapes. No `xmlns`, `width`, `height`, `class`,
    `id`, comments, metadata or stroke and fill attributes. Icons are placed inline in the page, and one CSS rule
    gives them all the same look:

    ```svg
    <svg viewBox="0 0 24 24"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
    ```

    ```css
    .icon {
      width: 24px;
      height: 24px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    ```
- **Mobile first:** the UI is designed for phones first (touch, one hand where possible, big tap targets,
  portrait and landscape), then scaled up for tablets and desktop.
- **Touch first:** every action works with touch. Desktop adds **mouse and keyboard** (shortcuts are extras, never
  required).
- **Offline first:** the whole single-player game works with no connection. Online features are extras that appear
  when the server can be reached.
- **Installable web app (PWA):** a web app manifest and a service worker let players install it to their home screen
  and play offline.
- **Camera:** the player moves a camera around the habitats (drag to turn, pinch or scroll to zoom, tap to select).
  There is no player character in the world for now.
- **Play as a pet:** the player can take control of one of their pets and move around as it.
  - **Controls:** a joystick on touch screens (on either side, for left- or right-handed players), WASD or arrow
    keys on desktop, plus a button for the kind's special move (a dog runs and fetches, a cat pounces and climbs, a
    bird flies and perches, a fish swims and darts).
  - **Camera:** follows behind the pet on springs, low to the ground for small animals and underwater in tanks.
  - **True to life:** the pet can only do what it could do right now. A hungry, tired or sick pet is slow and can't
    dart or jump; a pet can't leave its habitat.
  - **Uses the same world:** the pet can play with items and physics toys (push a ball, ring a bell) and meet the
    other pets, and its needs keep changing as normal.
  - **In the code:** the player's input replaces the pet's own choices with a "steer" action into `sim/`, so the
    rules stay the same and testable. Leaving (tapping the pet again, or `Esc`) hands the pet back to its own behavior.
  - **How it starts:** with no tool selected, one tap on a pet takes control (for now). Pet info opens from the
    bottom bar (see below).
- **Panels and pages:** never popovers, on any screen. Shop, Settings, Friends and first launch are whole pages. Short
  ones (pets, a pet, adding a habitat, Build) are panels floating over the right side of the game on wide screens, and
  sheets on the bottom edge on phones and upright tablets, pulled down to close. Opening one never moves the bars or the
  game behind it. Questions are bottom sheets everywhere; the tour and tips float under the top bar, always in the same
  place. Back closes sheets and pages.
- **Bottom bar:** the main controls sit in a bar at the bottom of the screen, in easy reach of a thumb, styled per
  Apple's guidelines. Contents (not final):
  - **Tools:** Feed, Clean, Move (build mode). Selecting a tool changes what a tap or drag does (tap to drop food,
    drag to scrub); tapping it again turns it off. Keyboard `1`, `2`, `3` on desktop.
  - **Pets:** a list of the habitat's pets; tapping one opens its info panel (needs, health, personality, care
    guide).
  - **Shop.**
  - **Home:** back to the home map.
- **Pose mode (later):** the player's character appears with their pets for pictures and interactions, wearing
  the look the player made (see Customization).

### Saves

- **Local first:** the game saves on the device and works fully offline.
- **Cloud later:** cloud saves come with the online features, to keep the same game across devices. They add game
  data to What the game sends to its server.

**The save and the settings are separate:**

| File         | Holds                                                                     | Stored in    | In cloud saves  |
| ------------ | ------------------------------------------------------------------------- | ------------ | --------------- |
| **Save**     | the game: player, habitats, pets, items, wallet, progress, game time      | IndexedDB    | yes             |
| **Settings** | this device's preferences: graphics level, sound, reduce motion, controls | localStorage | no (per device) |

**The save is compact and normalized:**

- **Only state, never content:** a pet stores its breed's id (`"betta"`), not the breed's data; an item stores its
  id and position. Breed, item and habitat data always come from `content/`, so they can be fixed or rebalanced
  without touching saves.
- **Nothing stored twice:** every pet, item and habitat has an id and is stored once; everything else points to
  it by id (a pet's habitat, a trade's pet).
- **Nothing that can be worked out:** values the game can recompute (a habitat's kind from its water level) aren't
  saved.
- **Defaults left out:** fields at their default value aren't written. A pet's look stores only the ids of what the
  player changed; anything else, or an id the game doesn't know, looks as the breed does.
- **Versioned:** every save has a version number, and old saves are migrated step by step when loaded (tested).
- **Compressed:** the save is gzipped with the browser's built-in `CompressionStream` before it's stored or sent.

**The server's database is normalized too:** players, pets, items, friends and trades are separate Postgres
tables linked by ids, so a trade moves a pet by changing one row, and nothing can be copied or lost on the way.

### Online features

Only for playing with others; never needed for the single-player game:

- **Friends.**
- **Trading and selling** pets and items, only between players (not back to the shop). Details: later.
- **Competitions** (later): not designed yet. One idea: the best habitats. They must reward good care, never
  anything that harms a pet.

Each one adds its data to What the game sends to its server, and comes with report and block.

## Tech stack

| Part                         | Choice                                    | Notes                                                                                          |
| ---------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Runtime, bundler, dev server | **Bun 1.5**                               | `bun --hot` for dev, `Bun.build` for production, `bun test` for tests.                         |
| 3D                           | **three.js** (latest release)             | No external engine. Stylized low-poly models and animation, all built in code (see Art style). |
| Language                     | **JavaScript, typed with TypeScript**     | TypeScript is used **only for type checking**.                                                 |
| Linting                      | **`bun lint`**                            | Built into Bun. No ESLint.                                                                     |
| Formatting                   | **`bun fmt`**                             | Built into Bun. No Prettier.                                                                   |
| Testing                      | **`bun test`**                            | Built into Bun. Deterministic tests of core logic only (see Testing).                          |
| Online server                | **`Bun.serve`** with **WebSockets**       | Built into Bun. HTTP for requests, a WebSocket for live updates (see Online).                  |
| Physics                      | **Our own code**                          | In `sim/physics/`; deterministic, simple shapes (see Physics).                                 |
| Icons                        | **SVG files** (from Lucide, plus our own) | Committed to the repo, no npm package. ISC license kept with them.                             |

No extra tools for linting, formatting or testing: Bun covers all three. Settings live in `bunfig.toml`
(`bun lint --init` and `bun fmt --init` add the sections).

### Online

The server is Bun too: `Bun.serve` handles both HTTP and WebSockets, so no extra server library is needed.

- **HTTP** for one-off requests: sign up, load a friend list, post a trade or a sale.
- **A WebSocket** for live updates while the game is open: friends coming online, a trade offer arriving, a trade
  both players are in at once, competitions as they happen.
- **The server decides.** Every trade, sale and competition result is checked on the server, so a modified game
  can't duplicate pets or money.
- **Drops are normal.** Phones close connections when the app goes to the background or the network changes. The
  game reconnects quietly, catches up on what it missed, and keeps working offline in between.
- **Hosting** must allow long-lived connections (a running server, not short-lived serverless functions). See
  Hosting.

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

### Build and download size

`Bun.build` splits the game into small files (chunks) so the first load is fast, using its built-in options:
`splitting` (code splitting), `minify`, hashed chunk names, and `min-chunk-size` so it doesn't make many tiny files.

- **Load first only what's needed to start:** the core of `sim/`, the renderer, the first-launch screens, and the
  player's own habitats and animals.
- **Load the rest when it's first needed**, with `import()`:
  - each animal (its data, model builder and animations), loaded when the player owns or sees one;
  - each habitat type, the shop, build mode, settings;
  - physics, when a habitat with physics items is opened;
  - the online client (`net/`), only once online features are used.
- **three.js** goes in its own chunk. It changes rarely, so returning players keep it cached across updates. Import
  only the parts the game uses, so unused parts are left out.
- **Offline still works:** after the game starts, the service worker downloads the remaining chunks quietly in the
  background, so everything is available offline (for example an animal unlocked with no connection).
- **Hashed file names:** a chunk's name changes only when its code changes, so updates download only what changed.
- **Compressed by the host** (gzip or Brotli); no extra build tools.
- **Dev-only code** (the model gallery) is never in the production build.
- **No model or texture files:** models are built in code, which keeps the download small to begin with.

## Codebase

A fresh codebase, written in an **object-oriented** style with plain JavaScript classes, built to grow: new
animals, plants, items and habitats are mostly data.

### Folder layout

```
lo-fi/
├── GAME_PLAN.md
├── package.json            scripts: dev, build, typecheck, lint, fmt, test, server
├── bunfig.toml             bun lint / bun fmt settings
├── tsconfig.json           types only (erasableSyntaxOnly)
├── index.html              entry page (bun --hot ./index.html)
├── scripts/
│   └── build.ts            Bun.build + PWA manifest, icons, service worker
│
├── src/                    the game (runs in the browser)
│   ├── main.ts             starts everything, runs the frame loop
│   ├── sim/                GAME RULES: pure logic, no three.js, no DOM, no network
│   │   ├── world.ts        the whole game: step(dt) updates everything
│   │   ├── home/           Home (the honeycomb map), Cell (hex coordinates)
│   │   ├── progress/       XP, levels, unlocks
│   │   ├── clock.ts        day/night, game time
│   │   ├── random.ts       seeded random (never Math.random)
│   │   ├── entities/       Entity, Animal, Plant, Need
│   │   ├── traits/         Trait and each trait (Exercise, Company, ColdBlooded…)
│   │   ├── habitats/       Habitat, House, Yard, Cage, Tank
│   │   ├── build/          Layout, Surface, Item, Decor, Interactable, placement rules
│   │   ├── physics/        PhysicsWorld, Body (our own; see Physics)
│   │   ├── care.ts         player actions: feed, clean, groom, play…
│   │   └── economy.ts      allowance, wallet, shop
│   ├── content/            DATA ONLY: no logic
│   │   ├── animals/        dogs/, cats/, birds/, fish/ (one file per breed)
│   │   ├── plants/
│   │   ├── items/          decor, toys, gear
│   │   └── surfaces/       wallpaper, flooring, substrates, backgrounds
│   ├── save/               save format, version migrations, on-device storage
│   ├── render/             THREE.JS ONLY: draws the sim's state, never changes it
│   │   ├── scene.ts, camera.ts
│   │   ├── quality.ts      graphics settings (low must hold 60 fps)
│   │   ├── palette.ts      the one color palette
│   │   ├── kit/            modeling kit: rounded boxes, lofted bodies, tubes, fins, wings, skeletons
│   │   ├── animation/      gaits, swimming, springs, poses and blending
│   │   └── views/          EntityView, AnimalView, PlantView, HabitatView, ItemView…
│   ├── ui/                 mobile-first screens: HUD, shop, build mode, pet panel, first launch, settings
│   │   └── icons/          SVG icons (Lucide + our own) and Lucide's LICENSE
│   ├── input/              touch first, plus mouse and keyboard → actions
│   ├── audio/
│   ├── net/                online client: http.ts, socket.ts (reconnects quietly)
│   └── pwa/                service worker (offline play)
│
├── shared/                 used by both the game and the server
│   ├── protocol.ts         message types for HTTP and WebSocket
│   └── nameFilter.ts       runs on the device; the server runs it again
│
├── server/                 online server (Bun.serve)
│   ├── index.ts            HTTP + WebSocket
│   ├── players.ts          sign up, sign in (token), rename, find a player, delete account
│   ├── friends.ts
│   ├── trades.ts           the server decides every trade and sale
│   ├── safety.ts           report and block
│   └── db.ts
│
└── test/                   every test, mirroring the folders above
    ├── sim/                living things, traits, care, economy, placement, physics
    ├── save/               old saves still load
    ├── shared/             name filter
    └── server/             players, trades
```

### How data flows each frame

```
 touch / mouse / keys
        │
     input/  ── action (e.g. "feed betta") ──▶  sim/  world.step(dt)
                                                  │
                                    new state ────┼──────────────┐
                                                  ▼              ▼
                                            render/ (3D)     ui/ (screens)
                                                  │
                                    save/ ◀───────┘ (saved on the device)

 net/  ◀── WebSocket / HTTP ──▶  server/   (online only; the game works without it)
```

### Rules

- **`sim/` imports nothing** from `render/`, `ui/`, `net/` or the browser. Time and randomness are passed in.
- **`render/` and `ui/` only read state.** Every change goes through an action into `sim/`.
- **`content/` is data only.** Breeds, plants, items and surfaces are plain objects, not classes.
- **Plain JavaScript classes:** `#private` fields (real JavaScript), not TypeScript's `private`; no constructor
  parameter properties.
- **Saving:** every `sim/` class has `toJSON()` and `fromJSON()`.

### Main classes

```
Entity (base)             health, age, needs, alive → struggling → dead
├── Animal                eats, behaves, trusts the player, built from traits
└── Plant                 grows, needs light and water, wilts

Need                      one need (hunger, cleanliness, exercise…): rises, falls, harms health when ignored

Trait (base)              small classes an animal is built from
├── Exercise, Grooming, Company, Shedding, LitterTrained
├── Aquatic               depends on water quality
├── ColdBlooded           needs a warm and a cool side (future: snakes)
└── LaysEggs              (future: chickens)

Habitat (base)            conditions (temperature, humidity, light, cleanliness), layout, living things
├── House, Yard, Cage
└── Tank                  water level (0% terrarium … 100% aquarium), zones (underwater, shore, land), gear

Layout                    what's placed where in a habitat
├── Surface               wallpaper, flooring, background, substrate
└── Item (base)           anything placed: footprint, price, look, grid or free placement
    ├── Decor             looks only
    └── Interactable      offers needs to pets; may have a physics Body

PhysicsWorld              fixed time step, gravity, collisions, water (buoyancy, drag, current)
└── Body                  static, dynamic (falls, rolls), hinged (swings), floating
```

Animals and items say what they need, not which habitat: a betta needs deep warm water, a frog needs shallow
water, land and high humidity. An animal can live in any habitat that meets its needs.

### How it grows

| Adding                                      | What you write                     |
| ------------------------------------------- | ---------------------------------- |
| A new breed (a Beagle)                      | 1 data file + its model            |
| A new animal using existing traits (a goat) | 1 data file + its model            |
| An animal with something new (a snake)      | the new trait class + data + model |
| A new plant                                 | 1 data file + its model            |
| A new item or surface                       | 1 data file + its model            |
| A new kind of habitat                       | a `Habitat` subclass + its view    |

### Physics

**Our own code**, not a library: small, fully deterministic, and enough for rolling, bouncing, swinging,
floating, bubbles and currents.

- A fixed time step, so the same inputs always give the same result (and tests stay deterministic).
- Only some items have a body; bodies that stop moving go to sleep and cost nothing.
- Simple collision shapes only (spheres, boxes, capsules), whatever the model looks like.

## Performance

Target: a steady **60 fps on the low graphics setting**, on 2026 baseline phones, with no stutters. Every technique here
is standard practice in shipped games; each one is used where profiling shows it's needed, not everywhere at once.

### Budgets

Starting targets for the low setting, checked on **2026 baseline phones**: the entry and mid-range iPhone and
Android models sold in 2026 (adjust after profiling):

| Budget                       | Low setting                           |
| ---------------------------- | ------------------------------------- |
| Frame time                   | under 16.6 ms (60 fps), with headroom |
| Draw calls                   | about 100 or fewer                    |
| Triangles on screen          | about 100,000 or fewer                |
| Shadow-casting lights        | 1                                     |
| Memory allocations per frame | none in the main loop                 |

### The game loop

- **Fixed time step with interpolation:** the simulation steps at a fixed rate; rendering runs every frame and
  draws between the last two steps, so motion is smooth and the simulation stays deterministic.
- **Different systems, different rates:** physics every step; needs, health and economy a few times per second;
  pet decisions (which item to use, where to go) every second or so, spread across pets so they never all think on
  the same frame (time slicing).
- **Only what matters runs in full:** every habitat keeps simulating, but only the open one is animated and drawn
  in detail.
- **Rest when nothing changes:** when the scene is still (paused, menus open), the game draws less often to save
  battery and heat.

### Rendering

- **Few draw calls:**
  - static decor in a habitat is **merged** into a few meshes;
  - repeated things (food, bubbles, plants, grass, pebbles) use **instancing** (`InstancedMesh`);
  - many different static items can share one draw with `BatchedMesh`.
- **Few materials:** colors come from vertex colors, so most models share a handful of materials (fewer shader
  switches). Shaders are **compiled up front** (`renderer.compile`) while loading, so nothing hitches the first time
  something appears.
- **Level of detail:** the modeling kit builds fewer facets on low and for distant objects (`LOD`).
- **Cheap shadows:** one shadow-casting light; the shadow map is redrawn only when something moves; on low, small
  animals use a soft round shadow under them instead.
- **Resolution:** pixel ratio capped (1 on low, up to 2 on high), and **dynamic resolution**: if frames get slow,
  the game lowers render resolution a little before anything drops.
- **No post-processing on low:** baked darkening where objects meet replaces screen-space effects.
- **Animation cost:** few bones per animal; distant or background animals use simpler animation; fish swimming can
  run in the vertex shader (on the GPU).
- **The home map** draws each cell as a simple version or a snapshot, never every habitat in full.

### Simulation and memory

- **No garbage in the main loop:** reuse vectors and arrays; **object pools** for food, bubbles, particles and
  effects; no new objects per frame. Garbage collection pauses are a common cause of stutters on phones.
- **Spatial grid:** pets find nearby items and collisions through a simple grid, not by checking every object.
- **Typed arrays** for hot data with many entries (particles, physics bodies).
- **Build models in idle time:** new models are built a little at a time in spare moments
  (`requestIdleCallback`), and built shapes are cached and shared.
- **Clean up:** geometry, materials and listeners for a habitat are released (`dispose()`) when it closes.
- **Web Worker (if needed):** `sim/` has no browser dependencies, so it can move to a worker thread if profiling
  shows the main thread is busy.

### Measuring

- **A dev overlay:** fps, frame time, draw calls and triangles (`renderer.info`) and memory, toggled in dev builds.
- **Profile on the real test phone** regularly (browser dev tools), not only on a desktop.
- **Automatic quality:** the game picks the starting graphics setting from a short check of the device, and can step
  down if it can't hold 60 fps.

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
- Any pure math the game relies on (physics, placement, procedural generation from a seed).
- The online server's rules: accounts, trades and sales, the name filter.

Don't test:

- three.js itself, meshes, materials, shaders or how things look.
- UI layout, CSS, menus and button wiring.
- Simple getters, constants and config tables.
- Code that only passes data through to something else.
- The same behavior twice in slightly different ways.

If a test wouldn't catch a bug a player could notice, it isn't worth keeping.

### Layout

All tests live in the `test/` folder, mirroring the source folders and named `*.test.ts` (for example
`test/sim/economy.test.ts`). No test files sit next to the code.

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
- **No chat or free-text messages** between players. This keeps player names from becoming a way to contact a child.

### What the game sends to its server

Only for online features, and only what they need. Known so far:

| Data               | Why                                       | Store form category    |
| ------------------ | ----------------------------------------- | ---------------------- |
| In-game name (IGN) | How players see each other                | User ID                |
| Login token        | Signs the player in                       | User ID                |
| Pet names          | Friends see them when visiting or trading | User-generated content |
| Purchases (if any) | Gives players what they paid for          | Purchase history       |

Each online feature adds its rows here before it's built (for example game data for cloud saves). Every row must
appear in the privacy policy and in both stores' data forms.

### Player safety

- **Name filter:** player and pet names are checked on the device against a word filter when chosen or changed,
  so it works offline. The server runs the same filter (`shared/nameFilter.ts`) once more before a name goes
  online. The player name screen says "Don't use your real name."
- **Report:** any player can report another player's name, or anything else other players can see. Reports go to an
  admin page.
- **Block:** blocking a player hides everything of theirs and stops anything they could send.
- **Contact:** a support email or page, listed in the game and on the store pages.

### Player pictures (probably not)

Likely left out. If the game ever lets players add their own picture, they choose who sees it:

| Setting               | Uploaded | Notes                                                    |
| --------------------- | -------- | -------------------------------------------------------- |
| **Only me** (default) | No       | Stays on the device. Not collected, nothing to moderate. |
| **Friends**           | Yes      | Only players they added can see it.                      |
| **Everyone**          | Yes      | Most exposure: report must work well.                    |

- **Only me** is the default, and the only choice for players under 13 (a photo of a child is personal information
  under COPPA). A neutral age question ("What year were you born?") at first launch decides this.
- People not allowed to see a picture see a default one made by the game.
- Switching back to **Only me** deletes the copy on the server.
- Every shared picture can be reported, and an admin can remove it.

### Required before submitting to the stores

- [ ] Privacy policy page (public URL), matching the table above.
- [ ] Google Play: Data safety form, target audience (all ages) and content rating questionnaire.
- [ ] Apple: App Privacy form and age rating questionnaire.
- [ ] Delete account in the game (deletes everything the server holds for the player), plus a web page for deletion
      requests (Google requires one).
- [ ] Name filter, report and block working.
- [ ] Support contact published.
- [ ] In-app purchases set up in both stores, verified by the server, with the real price shown.

This is a plan, not legal advice: check Google's and Apple's current policy pages before submitting.

## Hosting

**[Render](https://render.com), on the free plan for now.** Two separate services:

| Part                          | Render service                     | When                                |
| ----------------------------- | ---------------------------------- | ----------------------------------- |
| The game (built PWA, `dist/`) | **Static site** (free)             | From the prototype on               |
| The online server (`server/`) | **Web service** running Bun (free) | From the Online phase (see Roadmap) |
| The database                  | To decide when the server is built | From the Online phase               |

What the free plan means (as of the last check; confirm against Render's current pricing and docs before relying on
it):

- **The game itself is unaffected.** A static site has no server to sleep, and the game is offline first.
- **The free web service sleeps when idle** (after about 15 minutes with no traffic) and takes up to about a minute
  to wake on the next request. Online features are slow to connect after a quiet spell, then normal. The game
  already treats dropped and late connections as normal (see Online), so it keeps working while the server wakes.
- **Free monthly hours are limited**, shared by all free services in the account.
- **No persistent disk on free web services:** files written by the server are lost on each restart or deploy, so
  player data can't live in a file such as SQLite there.
- **Free Postgres expires** after a set number of days unless upgraded. Fine for testing, not for real players'
  accounts.

### No lock-in

The code never depends on Render. Moving to another host should mean new settings, not code changes:

- **The game is plain static files** (`dist/`): any static host can serve it (Render, GitHub Pages, Netlify,
  Cloudflare Pages, any web server).
- **The server is a plain Bun program** (`bun server/index.ts`): it reads its settings from environment variables
  only (`PORT`, `DATABASE_URL`, and so on) and runs anywhere Bun runs (another host, a VPS, a container).
- **Standard Postgres** through Bun's built-in SQL client: works with any Postgres provider. No host-specific
  database features.
- **No host-specific APIs or SDKs** in the code. Logs go to standard output, and a plain `/health` endpoint answers
  for any host's health checks.
- **Host settings stay outside the code:** a Render setup file (such as `render.yaml`), if used, is the only
  Render-specific file and is never required to build or run the game.
- **Moving hosts:** deploy the same build elsewhere, set the same environment variables, copy the database, point
  the domain at the new host.

So: free hosting is enough for the prototype and for testing online features. Before real players rely on online
features (accounts, trades, cloud saves), move the server and database to a paid plan or another host.

## Roadmap

No deadlines: each phase is done when it's done. Phases can change as the plan does. Publishing is not a goal in
itself: the game may never be released to the stores.

1. **Setup:** Bun project, three.js scene rendering, tsconfig above; type check, lint, format check and tests in CI.
2. **Prototype:** all eight starting animals, each simple: a basic home, a few core needs, feeding (and
   overfeeding), sickness, death, day and night. Playable on desktop and phone. All animals share one pet system
   (needs, health, life and death) so each new animal is mostly its own settings, not new code.
3. **Core systems:** allowance from parents, the shop, saving and loading on the device, pausing while closed,
   aging and babies.
4. **First launch:** IGN with the name filter, favorite pets, character customization.
5. **Deeper animals:** build on what's missing: more of each animal's real-life needs and behavior (grooming,
   walks, out-of-cage time, water quality and so on), richer homes, then new animals such as goats. Each fact is
   checked before it ships.
6. **Online:** friends, trading and selling, cloud saves, maybe competitions (see Online features), with report, block and delete
   account built at the same time.
7. **Business and polish:** see Business and polish.
8. **Release (optional):** web only for now, as an installable web app. App stores maybe later (see Privacy and
   store release).

## Business and polish

Not decided unless marked.

- **Making money from the game:** most likely **in-game currency bought with real money** (in-app purchases).
  No ads (decided). Rules for it:
  - **Care can't be bought.** Money buys supplies (food, medicine, items), but the player must still do the care:
    feed, clean, give the medicine. Nothing bought heals, feeds or saves a pet by itself, and nothing skips the
    warning signs in Life and death. That would break the "true to life" and "animals are living beings" pillars.
  - **Kid-safe:** the audience is all ages, so no pressure to buy (no countdown offers, no "your pet is sad, buy
    now"), the real-money price is always shown, and no random rewards for money (loot boxes).
  - **Store billing:** in the store apps, purchases must use Google Play Billing and Apple in-app purchases. The
    web version needs its own payment provider, or no purchases on the web.
  - **Checked by the server:** the server verifies each purchase with the store before adding currency, so the
    game needs an account on the server for buyers.
  - **On the store forms:** purchase history is collected data (see What the game sends to its server).
  - **Likely the same money as the allowance** (not final): bought money adds to the same balance players earn
    from their parents.
  - Only matters if the game is published to the stores (see Roadmap).
- **Accessibility:** readable text sizes, pet health shown by more than color alone (for colorblind players),
  sound not required to play, options to reduce motion.
- **Languages:** English first; others later? Keep all text in one place so it can be translated.
- **Performance:** a steady **60 fps on the low graphics setting**, on 2026 baseline phones; small download (see
  Performance).
  - Two graphics settings, low and high, plus Auto. They trade looks for speed: resolution, shadows, effects and
    how detailed models are. Low is the one that must hold 60 fps.
  - Auto picks the setting from how fast the device runs (phones and tablets get low), and players can change it.
  - **Target phones:** 2026 baseline phones, the entry and mid-range iPhone and Android models sold in 2026. They
    must hold 60 fps on the low setting and are the test devices for profiling. Older phones aren't a target.
- **Sound and music:** calm and relaxing, but with enough warmth and life that it doesn't make players sleepy.
- **Fact sources:** a list of the vet and animal-welfare sources each care fact comes from.
- **Name:** "lo-fi" is the working title for now. Before choosing a final name, search Google Play, the App Store
  and trademark databases for games or apps already using it.

## Open questions

- Notice UI: what the signs on or near a pet look like.
- The shop: how it's laid out and what it sells at the start.
- Allowance: how care turns into the amount parents pay.
- Growing up: how long a baby takes to become an adult.
- Trading and selling: details (prices, how a trade works).
- Competitions: later; maybe best habitats.
- App stores: later, if at all (web only for now).
- Upgrades for house rooms, yards and cages: how they work.
- A list of every screen and panel.
- The bottom bar: its final buttons and order.
