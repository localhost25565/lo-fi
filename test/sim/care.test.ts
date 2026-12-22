import { describe, expect, test } from "bun:test";
import { CARE } from "../../src/content/care.ts";
import { WATER } from "../../src/content/water.ts";
import { Tank } from "../../src/sim/habitats/tank.ts";
import { World } from "../../src/sim/world.ts";
import { SEED, goodCare, homeFor, petWorld, run, runUntil } from "./helpers.ts";

describe("grooming", () => {
  test("a Persian's coat needs brushing daily; brushing it out earns XP", () => {
    const { world, pets } = petWorld(["persian"]);
    const cat = pets[0]!;
    const grooming = cat.need("grooming")!;
    run(world, 600);
    expect(grooming.isLow).toBe(true);
    const xp = world.progress.xp;
    expect(world.brush(cat.id, 0.5).ok).toBe(true);
    expect(world.brush(cat.id, 2).ok).toBe(true);
    expect(grooming.value).toBe(1);
    expect(world.progress.xp).toBeGreaterThan(xp);
    // Brushing a coat that's already done earns nothing more.
    const done = world.progress.xp;
    world.brush(cat.id, 2);
    expect(world.progress.xp).toBe(done);
  });

  test("a British Shorthair's short coat lasts about a week", () => {
    const { world, pets } = petWorld(["britishShorthair"]);
    run(world, 600 * 2);
    expect(pets[0]!.need("grooming")!.isLow).toBe(false);
  });

  test("an unbrushed shedding dog leaves fur about: the yard gets dirtier", () => {
    const dirtAfter = (brush: boolean) => {
      const { world, habitat, pets } = petWorld(["husky"]);
      const dog = pets[0]!;
      dog.need("grooming")!.set(0);
      run(world, 300, () => {
        if (brush) world.brush(dog.id, 1);
      });
      return habitat.dirt;
    };
    expect(dirtAfter(false)).toBeGreaterThan(dirtAfter(true));
  });

  test("only pets with a coat to brush can be brushed", () => {
    const { world, pets } = petWorld(["goldfish"]);
    expect(world.brush(pets[0]!.id, 1)).toEqual({ ok: false, reason: "unknown" });
  });
});

describe("eye cleaning", () => {
  test("a Persian's eyes need wiping daily; a wipe earns XP only when needed", () => {
    const { world, pets } = petWorld(["persian"]);
    const cat = pets[0]!;
    const eyes = cat.need("eyes")!;
    const xp = world.progress.xp;
    // Already clean: nothing more to earn.
    expect(world.wipeEyes(cat.id).ok).toBe(true);
    expect(world.progress.xp).toBe(xp);
    run(world, 600);
    expect(eyes.isLow).toBe(true);
    world.wipeEyes(cat.id);
    world.wipeEyes(cat.id);
    expect(eyes.value).toBe(1);
    expect(world.progress.xp).toBeGreaterThan(xp);
  });

  test("only flat-faced breeds need their eyes wiped", () => {
    const { world, pets } = petWorld(["britishShorthair"]);
    expect(pets[0]!.need("eyes")).toBeUndefined();
    expect(world.wipeEyes(pets[0]!.id)).toEqual({ ok: false, reason: "unknown" });
  });
});

describe("walks and time out", () => {
  test("a husky in a yard still needs walks: running about isn't enough", () => {
    const { world, pets } = petWorld(["husky"]);
    const dog = pets[0]!;
    run(world, 600);
    expect(dog.need("exercise")!.value).toBeLessThan(0.3);
  });

  test("a walk takes the dog out for a while, fills its exercise, and it comes back", () => {
    const { world, habitat, pets } = petWorld(["goldenRetriever"]);
    const dog = pets[0]!;
    dog.need("exercise")!.set(0.2);
    expect(world.takeOut(dog.id)).toEqual({ ok: true, value: "walk" });
    expect(dog.away).toBe("walk");
    expect(world.takeOut(dog.id)).toEqual({ ok: false, reason: "busy" });
    world.events.length = 0;
    run(world, CARE.walkSeconds + 1);
    expect(dog.away).toBeNull();
    expect(dog.need("exercise")!.value).toBeGreaterThan(0.9);
    expect(world.events).toContainEqual({
      type: "back",
      habitatId: habitat.id,
      animalId: dog.id,
      name: dog.name,
      away: "walk",
    });
  });

  test("a sick dog isn't taken out", () => {
    const { world, pets } = petWorld(["husky"]);
    const dog = pets[0]!;
    dog.food.set(0);
    runUntil(world, 3000, () => dog.state === "sick");
    expect(dog.state).toBe("sick");
    expect(world.takeOut(dog.id)).toEqual({ ok: false, reason: "unwell" });
  });

  test("birds need time out of the cage each day", () => {
    const { world, pets } = petWorld(["budgie", "budgie"]);
    const bird = pets[0]!;
    run(world, 600);
    expect(bird.need("outing")!.isLow).toBe(true);
    expect(world.takeOut(bird.id)).toEqual({ ok: true, value: "outing" });
    run(world, CARE.outingSeconds + 1);
    expect(bird.need("outing")!.value).toBeGreaterThan(0.9);
    expect(bird.away).toBeNull();
  });

  test("fish and cats don't go out", () => {
    const { world, pets } = petWorld(["persian"]);
    expect(world.takeOut(pets[0]!.id).ok).toBe(false);
  });
});

describe("toys and furniture", () => {
  test("a cat uses its scratching post: without one, its need to scratch goes unmet", () => {
    const scratchAfter = (keepPosts: boolean) => {
      const { world, habitat, pets } = petWorld(["britishShorthair"]);
      if (!keepPosts) {
        for (const item of [...habitat.layout.items]) {
          if (item.offer("scratch", "cat")) world.storeItem(habitat.id, item.id);
        }
      }
      const cat = pets[0]!;
      let scratched = false;
      run(world, 1200, () => {
        goodCare(world, habitat, cat);
        if (cat.action === "scratch") scratched = true;
      });
      return { value: cat.need("scratch")!.value, scratched };
    };
    const withPost = scratchAfter(true);
    const without = scratchAfter(false);
    expect(withPost.scratched).toBe(true);
    expect(without.scratched).toBe(false);
    expect(withPost.value).toBeGreaterThan(without.value);
    expect(without.value).toBeLessThan(0.3);
  });

  test("a dog plays with its ball: the ball moves", () => {
    const { world, habitat, pets } = petWorld(["goldenRetriever"]);
    const ball = habitat.layout.items.find((i) => i.data.id === "dogBall")!;
    const start = { x: ball.x, z: ball.z };
    let played = false;
    run(world, 1200, () => {
      goodCare(world, habitat, pets[0]!);
      if (pets[0]!.action === "play") played = true;
    });
    expect(played).toBe(true);
    expect(Math.hypot(ball.x - start.x, ball.z - start.z)).toBeGreaterThan(0.2);
    expect(pets[0]!.need("fun")!.isLow).toBe(false);
  });

  test("the player can flick a ball", () => {
    const { world, habitat } = petWorld(["persian"]);
    const ball = habitat.layout.items.find((i) => i.data.id === "catBall")!;
    const x = ball.x;
    expect(world.pushItem(habitat.id, ball.id, 2, 0).ok).toBe(true);
    run(world, 2);
    expect(ball.x).not.toBe(x);
  });

  test("a betta with plants and a leaf to rest on feels safe; a bare bowl stresses it", () => {
    const coverAfter = (bare: boolean) => {
      const { world, habitat, pets } = petWorld(["betta"]);
      if (bare) {
        for (const item of [...habitat.layout.items]) {
          if (item.offer("cover", "fish")) world.storeItem(habitat.id, item.id);
        }
      }
      run(world, 1200, () => goodCare(world, habitat, pets[0]!));
      return pets[0]!.need("cover")!.value;
    };
    expect(coverAfter(false)).toBeGreaterThan(0.5);
    expect(coverAfter(true)).toBeLessThan(0.3);
  });

  test("a cockatiel without a night light gets less rest (night frights)", () => {
    const restAfterNights = (light: boolean) => {
      const { world, habitat, pets } = petWorld(["cockatiel", "budgie"]);
      const lamp = habitat.layout.items.find((i) => i.data.gear === "nightLight");
      if (!light && lamp) world.storeItem(habitat.id, lamp.id);
      if (light && !lamp) {
        world.wallet.earn(100);
        world.buyItem("nightLight");
        const spot = world.placeItem(habitat.id, "nightLight", 0.3, 0);
        expect(spot.ok).toBe(true);
      }
      let sum = 0;
      run(world, 1200, () => {
        goodCare(world, habitat, pets[0]!);
        goodCare(world, habitat, pets[1]!);
        sum += pets[0]!.rest.value;
      });
      return sum;
    };
    expect(restAfterNights(true)).toBeGreaterThan(restAfterNights(false));
  });
});

describe("tank water", () => {
  test("waste builds ammonia; a cycled filter turns it into nitrate; water changes take it out", () => {
    const test = (filter: boolean) => {
      const { world, habitat, pets } = petWorld(["goldfish"], { filter });
      const tank = habitat as Tank;
      run(world, 600, () => {
        if (pets[0]!.food.value < 0.5 && tank.foodLeft === 0) world.feed(tank.id, 0, 0);
        if (tank.dirt > 0.2) world.clean(tank.id, 100);
      });
      return tank;
    };
    const bare = test(false);
    const filtered = test(true);
    expect(bare.ammonia).toBeGreaterThan(filtered.ammonia * 4);
    expect(filtered.nitrate).toBeGreaterThan(bare.nitrate);
    expect(filtered.waterQuality).toBeGreaterThan(bare.waterQuality);
    const before = bare.test;
    expect(bare.waterQuality).toBeLessThan(1);
    // Cleaning the gravel doesn't change the water; a water change does.
    const world = new World(SEED);
    world.addHabitat(bare);
    world.clean(bare.id, 100);
    expect(bare.ammonia).toBe(before.ammonia);
    expect(world.changeWater(bare.id).ok).toBe(true);
    expect(bare.ammonia).toBeCloseTo(before.ammonia * (1 - CARE.waterChange), 9);
    expect(bare.nitrate).toBeCloseTo(before.nitrate * (1 - CARE.waterChange), 9);
  });

  test("a new filter takes days to cycle: until then ammonia and nitrite build", () => {
    const peak = (bacteria: number) => {
      const { world, habitat, pets } = petWorld(["goldfish"]);
      const tank = habitat as Tank;
      tank.bacteria = bacteria;
      let worst = 0;
      run(world, 600, () => {
        if (pets[0]!.food.value < 0.5 && tank.foodLeft === 0) world.feed(tank.id, 0, 0);
        worst = Math.max(worst, tank.ammonia + tank.nitrite);
      });
      return { worst, bacteria: tank.bacteria };
    };
    const fresh = peak(WATER.newFilter);
    const cycled = peak(1);
    expect(fresh.worst).toBeGreaterThan(cycled.worst * 2);
    expect(fresh.bacteria).toBeGreaterThan(WATER.newFilter);
    expect(fresh.bacteria).toBeLessThan(1);
  });

  test("a filter bought or placed in a tank without one starts uncycled; a cycled one stays so", () => {
    const { world, habitat } = petWorld(["goldfish"], { filter: false });
    const tank = habitat as Tank;
    expect(tank.gear.filter).toBe(false);
    world.wallet.earn(1000);
    world.inventory.add("item:filter", 1);
    expect(world.placeItem(tank.id, "filter", 0, 0).ok).toBe(true);
    expect(tank.gear.filter).toBe(true);
    expect(tank.bacteria).toBe(WATER.newFilter);

    const other = petWorld(["goldfish"], { filter: false });
    const bought = other.habitat as Tank;
    other.world.wallet.earn(1000);
    expect(other.world.buyGear(bought.id, "filter").ok).toBe(true);
    expect(bought.bacteria).toBe(WATER.newFilter);

    const cycled = petWorld(["goldfish"], { filter: true }).habitat as Tank;
    expect(cycled.bacteria).toBe(1);
  });

  test("water changes only work in tanks", () => {
    const world = new World(SEED);
    const yard = world.addHabitat(homeFor(world, "husky"));
    expect(world.changeWater(yard.id)).toEqual({ ok: false, reason: "not-tank" });
  });

  test("plants take up nitrate", () => {
    const nitrateAfter = (plants: boolean) => {
      const world = new World(SEED);
      const tank = world.addHabitat(homeFor(world, "goldfish")) as Tank;
      if (!plants) {
        for (const item of [...tank.layout.items]) {
          if (item.data.absorbs) world.storeItem(tank.id, item.id);
        }
      }
      tank.nitrate = 40;
      run(world, 600);
      return tank.nitrate;
    };
    expect(nitrateAfter(true)).toBeLessThan(nitrateAfter(false));
  });
});

describe("playing as a pet", () => {
  test("the player steers a pet; it can't leave its home", () => {
    const { world, habitat, pets } = petWorld(["goldenRetriever"]);
    const dog = pets[0]!;
    expect(world.control(dog.id).ok).toBe(true);
    expect(world.controlled).toBe(dog);
    const x = dog.position.x;
    world.steer(1, 0);
    run(world, 2);
    expect(dog.position.x).toBeGreaterThan(x + 0.5);
    run(world, 30);
    expect(dog.position.x).toBeLessThanOrEqual(habitat.spec.width / 2);
    world.release();
    expect(world.controlled).toBeNull();
    expect(dog.controlled).toBe(false);
  });

  test("a steered pet walks around furniture, not through it", () => {
    const { world, habitat, pets } = petWorld(["goldenRetriever"]);
    const dog = pets[0]!;
    const house = habitat.layout.items.find((i) => i.data.id === "dogHouse")!;
    dog.placeAt(house.x - 2.5, 0, house.z);
    world.control(dog.id);
    world.steer(1, 0);
    const half = house.data.size.w / 2;
    for (let i = 0; i < 6; i++) {
      run(world, 1);
      const inside =
        Math.abs(dog.position.x - house.x) < half && Math.abs(dog.position.z - house.z) < half;
      expect(inside).toBe(false);
    }
  });

  test("a dog's sprint is faster than its run; a tired dog can't sprint", () => {
    const distance = (tired: boolean, sprint: boolean) => {
      const { world, pets } = petWorld(["husky"]);
      const dog = pets[0]!;
      dog.placeAt(-3, 0, 0);
      if (tired) dog.rest.set(0.1);
      world.control(dog.id);
      world.steer(1, 0);
      if (sprint) world.special();
      run(world, 1);
      return dog.position.x + 3;
    };
    expect(distance(false, true)).toBeGreaterThan(distance(false, false) * 1.2);
    expect(distance(true, true)).toBeLessThan(distance(false, true));
  });

  test("a controlled pet goes on living: it gets hungry and is released if it goes out", () => {
    const { world, pets } = petWorld(["goldenRetriever"]);
    const dog = pets[0]!;
    const food = dog.food.value;
    world.control(dog.id);
    run(world, 60);
    expect(dog.food.value).toBeLessThan(food);
    world.takeOut(dog.id);
    expect(world.controlled).toBeNull();
  });

  test("a bird flies up when the player makes it", () => {
    const { world, pets } = petWorld(["budgie", "budgie"]);
    const bird = pets[0]!;
    world.control(bird.id);
    const y = bird.position.y;
    const top = runUntil(
      world,
      5,
      () => bird.position.y > y + 0.1,
      () => world.special(),
    );
    expect(top).toBeGreaterThan(0);
  });
});
