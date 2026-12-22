# Fact sources

Every real-world care fact the game teaches (breed care lines in
`src/text/content.ts` → `breeds.*.care`, item `about` lines, and the rules in
`src/content/animals/*`, `src/content/water.ts`) with where it comes from.

**Read this first.** The sources below are the standard care guides of
reputable vet and animal-welfare organizations. The links were written down
while the build container could not reach any of these sites (its network
blocked every host), so **no link here has been opened or checked yet.**
Before release, open each link and check it still says what we claim. Change
`Status` once you have:

- `checked`: someone opened the page and it says this.
- `to check`: from a reputable source we know of, but the page hasn't been opened yet.
- `unconfirmed`: common advice we haven't matched to a source yet. Find one, or soften or drop the line.

Sources (short names used below):

| Key        | Source                                                                   | Link (not yet checked)                                                               |
| ---------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| AKC-GR     | American Kennel Club, Golden Retriever breed page                        | https://www.akc.org/dog-breeds/golden-retriever/                                     |
| AKC-SH     | American Kennel Club, Siberian Husky breed page                          | https://www.akc.org/dog-breeds/siberian-husky/                                       |
| CFA-P      | Cat Fanciers' Association, Persian breed profile                         | https://cfa.org/breed/persian/                                                       |
| CFA-BSH    | Cat Fanciers' Association, British Shorthair breed profile               | https://cfa.org/breed/british-shorthair/                                             |
| PDSA-P     | PDSA, Persian cat advice                                                 | https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/cats/persian      |
| ASPCA-CAT  | ASPCA, General cat care                                                  | https://www.aspca.org/pet-care/cat-care/general-cat-care                             |
| ASPCA-LILY | ASPCA Animal Poison Control, Lily                                        | https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants/lily |
| ICC-SCR    | International Cat Care, Scratching                                       | https://icatcare.org/advice/scratching/                                              |
| ICC-LIT    | International Cat Care, Litter trays                                     | https://icatcare.org/advice/litter-trays/                                            |
| VCA-COCK   | VCA Animal Hospitals, Cockatiels: owning                                 | https://vcahospitals.com/know-your-pet/cockatiels-owning                             |
| VCA-BUDG   | VCA Animal Hospitals, Budgerigars: owning                                | https://vcahospitals.com/know-your-pet/budgerigars-owning                            |
| VCA-GF     | VCA Animal Hospitals, Goldfish care                                      | https://vcahospitals.com/know-your-pet/goldfish-care                                 |
| RSPCA-GF   | RSPCA, Goldfish advice                                                   | https://www.rspca.org.uk/adviceandwelfare/pets/fish/goldfish                         |
| PETMD-B    | PetMD, Betta fish care guide                                             | https://www.petmd.com/fish/care/betta-fish-care-guide                                |
| UF-NH3     | University of Florida IFAS Extension, Ammonia in aquatic systems (FA031) | https://edis.ifas.ufl.edu/publication/FA031                                          |

## Dogs

| Fact (where)                                                                                        | Source | Status      |
| --------------------------------------------------------------------------------------------------- | ------ | ----------- |
| Golden needs a walk every day as well as play; a yard alone isn't enough (care; `exercise` trait)   | AKC-GR | to check    |
| Golden sheds a lot: brush a few times a week, daily when shedding most (care; `grooming.days 3`)    | AKC-GR | to check    |
| Golden loves to fetch and chew; gets bored without toys (care)                                      | AKC-GR | to check    |
| Golden gains weight easily; measure meals (care)                                                    | AKC-GR | to check    |
| Husky very high energy, needs long walks or runs daily (care; `exercise.perDay 3`, `yard 0.25`)     | AKC-SH | to check    |
| Husky: brush weekly, daily when it blows its undercoat about twice a year (care; `grooming.days 7`) | AKC-SH | to check    |
| Bored huskies dig, chew and howl (care)                                                             | AKC-SH | to check    |
| Husky struggles in hot weather; needs shade and water (care; dog house/shade `about`)               | AKC-SH | to check    |
| Husky escapes an insecure yard (care)                                                               | AKC-SH | to check    |
| Chewing is natural for dogs; give a tough toy (chew toy `about`)                                    | —      | unconfirmed |

## Cats

| Fact (where)                                                                                                          | Source             | Status                                |
| --------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------- |
| Persian's long coat needs brushing every day or it mats (care; `grooming.days 1`)                                     | CFA-P, PDSA-P      | to check                              |
| Persian's flat face means daily eye cleaning (care; `eyeCare.days 1`, Wipe eyes)                                      | CFA-P, PDSA-P      | to check                              |
| Flat-faced cats need care in hot weather (care)                                                                       | PDSA-P             | to check                              |
| Persian is a calm indoor cat (care; `needsFeatures: indoors`)                                                         | CFA-P              | to check                              |
| British Shorthair is easygoing; dense coat needs weekly brushing (care; `grooming.days 7`)                            | CFA-BSH            | to check                              |
| British Shorthair is prone to weight gain (care)                                                                      | CFA-BSH            | to check                              |
| Scratching is natural and keeps claws healthy; give a sturdy post (care; scratching post `about`; `scratching` trait) | ICC-SCR            | to check                              |
| Cats need a clean litter box (care; litter box `about`)                                                               | ICC-LIT, ASPCA-CAT | to check                              |
| Play keeps indoor cats fit (care; cat ball, feather wand `about`; `enrichment`)                                       | ASPCA-CAT          | to check                              |
| Fresh, clean water every day (water bowl `about`)                                                                     | ASPCA-CAT          | to check                              |
| Cats sleep 12 to 16 hours a day (cat bed `about`)                                                                     | —                  | unconfirmed                           |
| Cats like high places (cat tree `about`); like watching from windows (window `about`)                                 | —                  | unconfirmed                           |
| Lilies are poisonous to cats; cat grass is safe (cat grass `about`)                                                   | ASPCA-LILY         | to check (cat grass part unconfirmed) |

## Birds

| Fact (where)                                                                                                      | Source             | Status      |
| ----------------------------------------------------------------------------------------------------------------- | ------------------ | ----------- |
| Budgie is a flock bird: happiest in pairs or with lots of daily attention (care; `company` trait)                 | VCA-BUDG           | to check    |
| Budgies and cockatiels need time out of the cage every day in a safe room (care; `outings.days 1`)                | VCA-BUDG, VCA-COCK | to check    |
| A varied diet, not seeds only; greens as well as seed (care; food dish `about`)                                   | VCA-BUDG, VCA-COCK | to check    |
| Toys to chew and climb, and swings (care; swing, chew toy, ladder `about`; `enrichment`)                          | VCA-BUDG, VCA-COCK | to check    |
| Perches of different heights and widths keep feet healthy (perch `about`)                                         | VCA-BUDG           | to check    |
| Cockatiels can panic in the dark ("night frights"); a dim light helps (care; night light `about`; `nightFrights`) | VCA-COCK           | to check    |
| Cockatiels live 15 to 20 years or more (care)                                                                     | VCA-COCK           | to check    |
| Birds sleep on the highest perch (top perch `about`)                                                              | —                  | unconfirmed |
| Bird bells should have a clapper they can't pull out (bell `about`)                                               | —                  | unconfirmed |
| Fresh water every day (water dish `about`)                                                                        | VCA-BUDG           | to check    |

## Fish

| Fact (where)                                                                                                               | Source           | Status                                  |
| -------------------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------- |
| Goldfish grows large (up to 30 cm) and lives many years (care)                                                             | VCA-GF, RSPCA-GF | to check (the 30 cm figure most of all) |
| Goldfish make a lot of waste; need a big filtered tank or pond; a bowl is far too small (care; tank sizes)                 | VCA-GF, RSPCA-GF | to check                                |
| Weekly partial water change and gravel cleaning (care; `WATER.change 0.25`)                                                | VCA-GF, RSPCA-GF | to check                                |
| Goldfish are fine in cool water without a heater (care; `aquatic 16–24 °C`)                                                | VCA-GF, RSPCA-GF | to check                                |
| Goldfish nibble plants; anubias and java fern last (care; plant `about`)                                                   | —                | unconfirmed                             |
| Gravel big enough that goldfish can't swallow it (gravel `about`)                                                          | —                | unconfirmed                             |
| Betta needs a heated, filtered tank of 5 gallons or more, not a bowl (care; `space.min 5`)                                 | PETMD-B          | to check                                |
| Betta water 24 to 28 °C (care; heater `about`; `aquatic 24–28 °C`)                                                         | PETMD-B          | to check                                |
| Betta must reach the surface to breathe air; likes gentle flow, plants, a leaf near the surface (care; betta leaf `about`) | PETMD-B          | to check                                |
| Male bettas can't share a tank (care)                                                                                      | PETMD-B          | to check                                |
| A pinch of food a day; leftovers foul the water (care; `mealsPerDay 1`)                                                    | PETMD-B          | to check                                |
| Smooth decor only: sharp edges tear long fins (stones `about`)                                                             | PETMD-B          | to check                                |
| Fish feel safe with places to hide (cave, driftwood `about`; `cover` trait)                                                | PETMD-B          | to check                                |
| Soak driftwood so it sinks (driftwood `about`)                                                                             | —                | unconfirmed                             |

## Water chemistry (`src/content/water.ts`, filter and plant `about` lines)

| Fact                                                                                                                                         | Source | Status   |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------- |
| Fish waste and rotting food make ammonia                                                                                                     | UF-NH3 | to check |
| Filter bacteria turn ammonia into nitrite, then into far less harmful nitrate                                                                | UF-NH3 | to check |
| A new filter takes time to cycle; ammonia and nitrite build up until it has (`daysToCycle`; shortened to 2 game days for play, really weeks) | UF-NH3 | to check |
| Partial water changes remove nitrate; live plants take some up                                                                               | UF-NH3 | to check |

## Game simplifications (on purpose, not facts)

Game days are short. Rates in content data (how fast needs fall, cycling in
2 game days, ages, litters, prices) are tuned for play and are **not**
real-world figures. The care text says the real advice ("daily", "weekly");
the timing only keeps the same order (daily cares come round more often than
weekly ones).
