import { NAME_MAX, type NameCheck } from "../../shared/nameFilter.ts";
import type { SlotGroup } from "../content/animals/options.ts";
import type { CharacterPose } from "../render/animation/characterAnimator.ts";
import type { PetPose } from "../render/views/petStage.ts";
import type { Animal } from "../sim/entities/animal.ts";
import type { Kind } from "../sim/entities/breed.ts";
import type { LifeState } from "../sim/entities/entity.ts";
import type { Need, NeedId } from "../sim/entities/need.ts";
import type { Habitat, HabitatKind } from "../sim/habitats/habitat.ts";
import { Tank } from "../sim/habitats/tank.ts";
import type { FailReason } from "../sim/world.ts";
import type { IconName } from "../ui/icons.ts";

/** Every piece of player-facing text lives here, so it can be translated later. */

export const TEXT = {
  gameView:
    "Game view: drag to turn, pinch or scroll to zoom. Arrow keys turn, plus and minus zoom.",
  mainControls: "Main controls",
  joystick: "Joystick",
  needsCare: "Needs care",
  medicineNote: "Helps a sick pet get better while you fix the cause",
  backHome: (habitat: string) => `${habitat}. Back to your home`,
  clockLabel: (night: boolean, time: string) => `${night ? "Night" : "Day"}, ${time}`,
  statsLabel: (level: string, toNext: number, coins: string) =>
    `Level ${level}, ${toNext} XP to the next. ${coins} coins.`,
  memorial: (name: string, cause: string) =>
    `${name} passed away${cause ? `, from ${cause}` : ""}. Every pet depends on the right food in the right amount, a clean home and the right conditions.`,
  surfaceSlot: {
    wall: "Wallpaper",
    floor: "Floor",
    ground: "Ground",
    lining: "Cage lining",
    substrate: "Substrate",
    background: "Background",
  },
  feed: "Feed",
  clean: "Clean",
  pets: "Pets",
  home: "Home",
  close: "Close",
  back: "Back",
  health: "Health",
  needs: "Needs",
  about: "About",
  careGuide: "Care guide",
  personality: "Personality",
  age: "Age",
  habitats: "Your home",
  noPets: "No pets here.",
  plentyOfFood: "That's plenty of food for now.",
  feedHint: "Tap to drop a little food. Not too much!",
  cleanHint: "Drag to scrub it clean.",
  build: "Build",
  brush: "Brush",
  water: "Water",
  buildHint: "Drag things to move them. Tap one to turn or store it.",
  buildKeys: "Keyboard: arrows move it, R turns it, Delete puts it away.",
  placedHere: "Placed here",
  brushHint: "Stroke a pet to brush its coat.",
  useKey: "Or press E.",
  noBrushing: "No pet here needs brushing.",
  brushed: (name: string) => `${name} is brushed and comfy.`,
  waterChanged: "Changed a quarter of the water for fresh, conditioned water.",
  waterTest: (a: string, n: string, no3: string) =>
    `Water test: ammonia ${a}, nitrite ${n}, nitrate ${no3} ppm.`,
  waterSafe: "Safe",
  waterHigh: "Needs a water change",
  walk: "Take for a walk",
  wipeEyes: "Wipe eyes",
  eyesWiped: (name: string) => `${name}'s eyes are clean and comfy.`,
  eyesFine: (name: string) => `${name}'s eyes are already clean.`,
  letOut: "Let out of the cage",
  out: (what: string, seconds: number) => `${what}: back in ${seconds} s`,
  onWalk: "On a walk",
  outOfCage: "Out of the cage",
  walkStarted: (name: string) => `You took ${name} for a walk.`,
  outStarted: (name: string) => `${name} is flying about the room with you.`,
  backFromWalk: (name: string) => `${name} is back from a walk, happy and tired.`,
  backFromOuting: (name: string) => `${name} is back in the cage.`,
  changeLook: "Change look",
  playAs: (name: string) => `Play as ${name}`,
  playing: (name: string) => `Playing as ${name}`,
  leave: "Leave",
  controlHint: "Move with WASD or the arrow keys. Press Esc to stop.",
  controlHintTouch: (name: string) => `Move with the stick. Tap ${name} again to stop.`,
  slow: {
    sick: "Too unwell for tricks",
    tired: "Too tired for tricks",
    hungry: "Too hungry for tricks",
  },
  items: "Items",
  yourThings: "Your things",
  noThings: "Nothing to place yet. Toys and decor are in the Shop.",
  surfaces: "Walls, floors and ground",
  placeHint: "Drag it where it should go.",
  rotate: "Turn",
  store: "Put away",
  done: "Done",
  stored: (name: string) => `${name} put away.`,
  boughtItem: (name: string) => `${name} bought. Open Build to place it.`,
  placeNow: "Place it",
  offers: "Used for",
  cleanDone: "Sparkling clean.",
  inMemory: "In memory",
  shop: "Shop",
  settings: "Settings",
  level: "Level",
  coins: "coins",
  yourHome: "Home",
  buy: "Buy",
  free: "Free",
  owned: "You have",
  name: "Name",
  namePlaceholder: "Name your pet",
  nameHint: "Friends may see pet names. Don't use real names.",
  female: "Female",
  male: "Male",
  sex: "Sex",
  chooseHome: "Which home?",
  rename: "Rename",
  save: "Save",
  cancel: "Cancel",
  giveMedicine: "Give medicine",
  medicineWorking: "Medicine is working",
  baby: "Baby",
  growingUp: "Growing up",
  grownUp: "Grown up",
  addHabitat: "Add a habitat",
  addHabitatHint: "Pick what to build here.",
  newHabitatReady: "A new habitat is ready to add. Tap + on your home map.",
  outOfFood: (food: string) => `Out of ${food.toLowerCase()}. Buy more in the shop.`,
  noPetsToFeed: "No pets here to feed.",
  bought: (what: string) => `Bought ${what}.`,
  welcome: (name: string) => `Welcome home, ${name}!`,
  graphics: "Graphics",
  auto: "Auto",
  low: "Low",
  high: "High",
  sound: "Sound",
  music: "Music",
  effects: "Effects",
  soundNote: "Sound is never needed to play: everything it tells you is on screen too.",
  textSize: "Text size",
  textDefault: "Default",
  textLarge: "Large",
  textLarger: "Larger",
  on: "On",
  off: "Off",
  system: "System",
  reduceMotion: "Reduce motion",
  stickSide: "Joystick when playing as a pet",
  left: "Left",
  right: "Right",
  updates: "Updates",
  update: {
    idle: { title: "Check for updates", note: "" },
    checking: { title: "Checking…", note: "" },
    latest: { title: "Check for updates", note: "You have the latest version." },
    ready: { title: "Restart to update", note: "A new version is ready. Your game is saved." },
    failed: { title: "Check for updates", note: "Couldn't check. Are you online?" },
    dev: { title: "Check for updates", note: "Dev build: it always runs the latest code." },
  },
  privacy: "Privacy policy",
  startOver: "Start over",
  startOverConfirm: {
    title: "Start a new game?",
    text: "Your pets, coins and progress on this device will be lost.",
    confirm: "Start over",
    danger: true,
  },
  graphicsApplied: "Graphics changed.",
  graphicsRestart: "Graphics changed. Smoother edges come or go the next time the game opens.",
  saved: "Saved on this device.",
  pinchBack: "Pinch out to go back to your home.",
  shopTabs: { pets: "Pets", food: "Food", items: "Toys", care: "Care", homes: "Homes" },
  upgradeTo: (name: string) => `Upgrade to ${name}`,
  biggest: "Biggest size",
  forHome: (home: string) => `For ${home}`,
  wouldBeCramped: "Would be cramped: pets get stressed, then sick",
  levelUp: (level: number) => `Level ${level}! Your pets are lucky to have you.`,
  allowance: (amount: number, care: number) =>
    care > 0.85
      ? `Your parents gave you ${amount} coins for looking after your pets so well.`
      : care > 0.5
        ? `Your parents gave you ${amount} coins. Healthier pets and cleaner homes earn more.`
        : `Your parents gave you ${amount} coins, and asked you to take better care of your pets.`,
  born: (mother: string, count: number, word: string) =>
    `${mother} had ${count === 1 ? `a ${word}` : `${count} ${word}s`}! Name ${count === 1 ? "it" : "them"} in Pets.`,
  grew: (name: string) => `${name} is all grown up.`,
};

/** What young of each kind are called. */
export const BABY_WORD: Record<Kind, string> = {
  dog: "puppy",
  cat: "kitten",
  bird: "chick",
  fish: "fry",
};

/** Why a purchase or action didn't happen, in a few words. */
export const FAIL_TEXT: Record<FailReason, string> = {
  price: "Not enough coins",
  name: "Please pick another name",
  full: "No room left",
  "too-small": "Needs a bigger home",
  "wrong-home": "Not for this home",
  "wrong-unit": "Can't live here",
  biggest: "Already the biggest size",
  "has-gear": "Already have it",
  "not-tank": "For tanks only",
  "not-sick": "Only for a sick pet",
  "none-left": "None left: buy some in the shop",
  "not-ready": "Level up to add a habitat",
  cell: "Pick a free spot next to your home",
  outside: "Doesn't fit there",
  overlap: "Something's in the way",
  unwell: "Too unwell: let it rest",
  busy: "Out right now",
  baby: "Too young yet",
  "not-needed": "Not needed now",
  "no-home": "Needs a home with room first",
  trade: "Can't be traded",
  unknown: "Something went wrong",
};

/** Why a name can't be used: what to do instead, kindly. */
export const NAME_TEXT: Record<Exclude<NameCheck, { ok: true }>["reason"], string> = {
  empty: "Type a name to continue.",
  "too-long": `That's a little long. Names can be up to ${NAME_MAX} letters.`,
  characters: "Use letters, numbers, spaces, hyphens and apostrophes.",
  "not-allowed": "That name isn't allowed here. Please pick a kinder one.",
  contact: "Names can't include phone numbers, emails or web addresses.",
};

/** First launch, character customization and onboarding. */
export const LAUNCH_TEXT = {
  welcome: "Welcome to lo-fi",
  nameTitle: "What should we call you?",
  nameLabel: "Your name in the game",
  namePlaceholder: "Your in-game name",
  nameNote: "Don't use your real name. Friends may see this name later.",
  continue: "Continue",
  back: "Back",
  kindTitle: "Which pets do you like best?",
  kindNote: "Your first pet will be one of these. You can get more later in the shop.",
  kinds: {
    cat: "Cats",
    dog: "Dogs",
    bird: "Birds",
    fish: "Fish",
  } satisfies Record<Kind, string>,
  customizeTitle: "Make your character",
  customizeNote: "Drag to turn. You can change this any time in Settings.",
  changePose: "Change pose",
  poses: {
    relaxed: "Relaxed",
    wave: "Waving",
    proud: "Hands on hips",
    cheer: "Cheering",
    dance: "Dancing",
  } satisfies Record<CharacterPose, string>,
  looks: "Starting looks",
  look: (n: number) => `Look ${n}`,
  style: "Style",
  color: "Color",
  done: "Done",
  save: "Save",
  cancel: "Cancel",
  character: "Your character",
  editCharacter: "Change your look",
  playerName: "Your name",
  replayTour: "Replay the tour",
  tourNext: "Next",
  tourSkip: "Skip tour",
  tourDone: "Done",
  tourStep: (n: number, of: number) => `${n} of ${of}`,
  gotIt: "Got it",
  nameSaved: "Name saved.",
};

/** A pet's customization screen (its options' names are in text/content.ts). */
export const PET_LOOK_TEXT = {
  title: (pet: string) => `${pet}'s look`,
  note: "Drag to turn. Looks never change how a pet feels or what it needs.",
  varieties: "Varieties",
  groups: {
    coat: "Coat",
    markings: "Markings",
    eyes: "Eyes",
    collar: "Collar",
    bandana: "Bandana",
    colors: "Colors",
  } satisfies Record<SlotGroup, string>,
  poses: {
    idle: "Awake",
    move: "Moving",
    eat: "Eating",
    sleep: "Sleeping",
  } satisfies Record<PetPose, string>,
};

/** The product tour: one short sentence a step (two parts for steps that pick a tool first). */
export const TOUR_TEXT = {
  label: "Tour",
  playTap: (pet: string) => `Tap ${pet} to play as it. Pets know what they like: try it out.`,
  playMove: "Move with WASD or the arrow keys, try the special move, then press Esc to stop.",
  playMoveTouch: (pet: string) =>
    `Move with the stick, try the special move, then tap ${pet} again to stop.`,
  look: (pet: string, breed: string) =>
    `Meet ${pet}, your ${breed}! Drag to look around; pinch or scroll to zoom.`,
  feedPick: "Select Feed.",
  feedDrop: "Tap the floor to drop a little food. Not too much: overfeeding harms pets.",
  cleanPick: "Select Clean.",
  cleanScrub: "Drag across the floor to scrub it clean.",
  petsOpen: (pet: string) => `Open Pets, then tap ${pet} to see its needs and care guide.`,
  petsPick: (pet: string) => `Tap ${pet} to see its needs and care guide.`,
  shop: "The Shop sells food, medicine, new pets and bigger homes, paid with your allowance.",
  home: "Home takes you to your home map, where new habitats go as you level up.",
};

/** What each use of an item is, in words (the shop and build mode). */
export const USE_TEXT: Record<"play" | "scratch" | "hide" | "climb" | "watch", string> = {
  play: "Play",
  scratch: "Scratching",
  hide: "Hiding",
  climb: "Climbing",
  watch: "Watching",
};

/** One-time tips, the first time something new happens. */
export const TIP_TEXT = {
  hunger: "Pets get hungry a few times a day. Select Feed and drop a little food near them.",
  dirty: "Homes get dirty as pets live in them. Select Clean and scrub to keep pets healthy.",
  sick: "A sick pet gets better when you fix the cause. Open Pets to see what it needs; medicine from the shop helps.",
  allowance:
    "Your parents pay an allowance once a day. Healthier pets and cleaner homes earn more. Spend it in the Shop.",
  unlock: "You unlocked a new habitat! Go to your home map and tap + to choose where it goes.",
};

/** A habitat kind's name when adding one, and what it's for. */
export const HABITAT_KIND_TEXT: Record<HabitatKind, { name: string; about: string }> = {
  house: { name: "House room", about: "For cats (and indoor dogs)." },
  yard: { name: "Yard", about: "For dogs: room to run." },
  cage: { name: "Cage", about: "For birds, with perches." },
  tank: { name: "Tank", about: "For fish. Starts as a 5 gal bowl." },
};

export const NEED_NAME: Record<NeedId, string> = {
  food: "Food",
  rest: "Rest",
  clean: "Clean home",
  water: "Clean water",
  warmth: "Warmth",
  exercise: "Exercise",
  company: "Company",
  space: "Space",
  grooming: "Grooming",
  eyes: "Eyes",
  fun: "Play",
  scratch: "Scratching",
  cover: "Hiding places",
  outing: "Time out",
};

export const NEED_ICON: Record<NeedId, IconName> = {
  food: "drumstick",
  rest: "bed",
  clean: "sparkles",
  water: "droplets",
  warmth: "thermometer",
  exercise: "zap",
  company: "users",
  space: "maximize",
  grooming: "brush",
  eyes: "eye",
  fun: "smile",
  scratch: "claw",
  cover: "leaf",
  outing: "doorOpen",
};

export const KIND_ICON: Record<Kind, IconName> = {
  dog: "dog",
  cat: "cat",
  bird: "bird",
  fish: "fish",
};
export const HABITAT_ICON: Record<HabitatKind, IconName> = {
  house: "sofa",
  yard: "fence",
  cage: "bird",
  tank: "fish",
};

/** Low and high words for each need: [harm low, notice low, fine, notice high, harm high]. */
const NEED_WORDS: Record<NeedId, [string, string, string, string, string]> = {
  food: ["Hungry", "Getting hungry", "Fed", "Full", "Overfed"],
  rest: ["Exhausted", "Tired", "Rested", "Rested", "Rested"],
  clean: ["Dirty home", "Getting dirty", "Clean", "Clean", "Clean"],
  water: ["Dirty water", "Water getting dirty", "Clean water", "Clean water", "Clean water"],
  warmth: ["Too cold", "A bit cold", "Just right", "A bit warm", "Too warm"],
  exercise: ["Restless", "Wants a run", "Exercised", "Exercised", "Exercised"],
  company: ["Lonely", "A bit lonely", "Has company", "Has company", "Has company"],
  space: ["Cramped", "Cramped", "Roomy", "Roomy", "Roomy"],
  grooming: ["Matted coat", "Needs brushing", "Groomed", "Groomed", "Groomed"],
  eyes: ["Sore, stained eyes", "Teary eyes", "Clean eyes", "Clean eyes", "Clean eyes"],
  fun: ["Bored", "Getting bored", "Entertained", "Entertained", "Entertained"],
  scratch: ["Needs to scratch", "Wants to scratch", "Scratched", "Scratched", "Scratched"],
  cover: ["Stressed: no cover", "Wants to hide", "Feels safe", "Feels safe", "Feels safe"],
  outing: ["Cooped up", "Wants out", "Had time out", "Had time out", "Had time out"],
};

/** A need's status in a word or two ("Getting hungry", "Overfed"). */
export function needStatus(need: Need): string {
  const words = NEED_WORDS[need.id];
  if (need.value < need.low) return words[0];
  if (need.value > need.high) return words[4];
  if (need.isLow) return words[1];
  if (need.isHigh) return words[3];
  return words[2];
}

/** The short word shown in a pet's sign bubble. */
export function signWord(animal: Animal): string {
  const state = animal.state;
  if (state === "dying") return "Dying";
  if (state === "sick" && !animal.signNeed) return "Sick";
  const need = animal.signNeed ? animal.need(animal.signNeed) : undefined;
  return need ? needStatus(need) : STATE_NAME[state];
}

export const STATE_NAME: Record<LifeState, string> = {
  healthy: "Healthy",
  unhappy: "Unhappy",
  sick: "Sick",
  dying: "Dying: needs help now",
  dead: "Passed away",
};

/** "Kiwi", "Kiwi and Pip", "Earl, Kiwi and Pip". */
export function nameList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** Verbs and pronouns for one pet or several. */
function grammar(count: number) {
  const one = count === 1;
  return {
    is: one ? "is" : "are",
    has: one ? "has" : "have",
    needs: one ? "needs" : "need",
    it: one ? "it" : "they",
  };
}

/** What a calm message says when a new sign appears (for one pet or several at once). */
export function signMessage(names: readonly string[], need: NeedId, low: boolean): string {
  const who = nameList(names);
  const g = grammar(names.length);
  switch (need) {
    case "food":
      return low
        ? `${who} ${g.is} getting hungry.`
        : `${who} ${g.has} eaten too much. Feed less next time.`;
    case "rest":
      return `${who} ${g.is} tired.`;
    case "clean":
      return `${who}'s home needs cleaning.`;
    case "water":
      return `${who}'s water is getting dirty.`;
    case "warmth":
      return low ? `${who} ${g.is} too cold.` : `${who} ${g.is} too warm.`;
    case "exercise":
      return `${who} ${g.needs} to run about.`;
    case "company":
      return `${who} ${g.is} lonely.`;
    case "space":
      return `${who} ${g.is} cramped.`;
    case "grooming":
      return `${who} ${g.needs} brushing.`;
    case "eyes":
      return `${who} ${g.needs} ${g.it === "it" ? "its" : "their"} eyes wiped.`;
    case "fun":
      return `${who} ${g.is} getting bored. Toys help.`;
    case "scratch":
      return `${who} ${g.needs} something to scratch.`;
    case "cover":
      return `${who} ${g.needs} plants or a cave to hide in.`;
    case "outing":
      return `${who} ${g.needs} time out of the cage.`;
  }
}

/** What a calm message says when pets' state changes, with what's causing it. */
export function stateMessage(
  names: readonly string[],
  state: LifeState,
  why: string,
): string | null {
  const who = nameList(names);
  const g = grammar(names.length);
  switch (state) {
    case "sick":
      return `${who} ${g.is} sick${why ? ` from ${why}` : ""}. Fix the cause and ${g.it} will get better.`;
    case "dying":
      return `${who} ${g.is} dying${why ? ` from ${why}` : ""}. ${g.it === "it" ? "It needs" : "They need"} help now.`;
    case "dead":
      return `${who} ${g.has} died${why ? `, from ${why}` : ""}. Pets depend on us for everything.`;
    case "healthy":
      return `${who} ${g.is} healthy again.`;
    case "unhappy":
      return null;
  }
}

/** What harmed a pet, in words ("not enough food", "too much food", "dirty water"). */
export function causeText(animal: Animal): string {
  const id = animal.cause;
  if (!id) return "";
  if (id === "food")
    return animal.food.value > animal.food.high * 0.9 ? "too much food" : "not enough food";
  if (id === "warmth")
    return (animal.need("warmth")?.value ?? 0.5) > 0.5
      ? "water that's too warm"
      : "water that's too cold";
  return CAUSE[id];
}

const CAUSE: Record<NeedId, string> = {
  food: "the wrong amount of food",
  rest: "not enough rest",
  clean: "a dirty home",
  water: "dirty water",
  warmth: "the wrong water temperature",
  exercise: "not enough exercise",
  company: "loneliness",
  space: "too little space",
  grooming: "a matted coat",
  eyes: "sore, uncleaned eyes",
  fun: "boredom",
  scratch: "nothing to scratch",
  cover: "nowhere to hide",
  outing: "being cooped up",
};

/** A habitat's size, in its own units ("90 m²", "5 gal (19 L)"). */
export function habitatSize(habitat: Habitat): string {
  if (habitat instanceof Tank) {
    const gear = [habitat.gear.heater ? "heater" : "", habitat.gear.filter ? "filter" : ""].filter(
      Boolean,
    );
    return `${habitat.tankSize.gallons} gal (${habitat.tankSize.liters} L)${gear.length ? ` · ${gear.join(", ")}` : ""}`;
  }
  return `${habitat.size.toLocaleString("en", { maximumFractionDigits: 2 })} m²`;
}

/** The in-game clock, "8:24 AM". */
export function clockText(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const suffix = h < 12 ? "AM" : "PM";
  return `${h % 12 === 0 ? 12 : h % 12}:${m.toString().padStart(2, "0")} ${suffix}`;
}

export function ageText(days: number): string {
  const d = Math.floor(days);
  return d === 1 ? "1 day" : `${d} days`;
}

/** Online: friends, trading, cloud saves, block, report and the online account. */
export const ONLINE_TEXT = {
  friends: "Friends",
  goOnlineTitle: "Play with friends",
  goOnlineAbout:
    "Go online to add friends, visit their homes and trade pets and things. Your game keeps a copy online, so you can carry it to another device.",
  goOnlinePrivacy:
    "Going online sends your in-game name, your pets' names and your saved game to the game's server. Never your real name, and there's no chat. You can delete it all at any time.",
  goOnline: "Go online",
  haveCode: "Have a code from another device?",
  useCode: "Use code",
  useCodeConfirm: {
    title: "Use your other game here?",
    text: "The game on this device will be replaced by the one from your other device.",
    confirm: "Replace",
    danger: true,
  },
  linked: "This device now plays your online game.",
  yourCode: "Your friend code",
  yourCodeNote: "Share it only with people you know. They add you with it.",
  addFriend: "Add a friend",
  friendCode: "Friend code",
  add: "Add",
  requestSent: "Friend request sent.",
  nowFriends: (name: string) => `You and ${name} are friends now.`,
  requests: "Friend requests",
  wantsToBeFriends: "Wants to be friends",
  requestPending: "Request sent",
  accept: "Accept",
  decline: "Decline",
  noFriends: "No friends yet. Share your friend code, or add a friend's.",
  online: "Online",
  offline: "Offline",
  offers: "Trades",
  offersFrom: (name: string) => `${name} offers`,
  offerTo: (name: string) => `You offered ${name}`,
  forThem: "and asks for",
  forYou: "for",
  nothing: "nothing",
  gift: "a gift",
  takeBack: "Take back",
  waitingHome: (name: string) => `${name} is waiting for a home with room.`,
  received: (what: string) => `Received: ${what}.`,
  returned: (what: string) => `Back from a trade: ${what}.`,
  offerArrived: (name: string) => `${name} sent you a trade offer.`,
  requestArrived: (name: string) => `${name} wants to be friends.`,
  traded: "Trade done. What you get arrives in a moment.",
  offerSent: "Offer sent. What you offered is held until your friend answers.",
  visit: "Visit their home",
  makeOffer: "Make an offer",
  remove: "Remove friend",
  removeConfirm: (name: string) => ({
    title: `Remove ${name}?`,
    text: "You won't be friends anymore. You can add each other again later.",
    confirm: "Remove",
    danger: true,
  }),
  block: "Block",
  blockConfirm: (name: string) => ({
    title: `Block ${name}?`,
    text: "They won't be able to add you or send you anything, and pending trades are called off.",
    confirm: "Block",
    danger: true,
  }),
  blocked: (name: string) => `${name} is blocked.`,
  unblock: "Unblock",
  report: "Report",
  reportTitle: (name: string) => `Report ${name}`,
  reportAbout: "What's wrong? Reports go to the game's team.",
  reportSent: "Thanks. The report was sent.",
  reasons: {
    name: "Their player name",
    "pet-name": "A pet's name",
    home: "Something in their home",
    trade: "A trade",
    other: "Something else",
  },
  whichPet: "Which pet?",
  youGive: "You give",
  youAsk: "You ask for",
  yourPets: "Your pets",
  theirPets: (name: string) => `${name}'s pets`,
  supplies: "Supplies and things",
  coins: "Coins",
  sendOffer: "Send offer",
  cantTrade: "Sick or out",
  offerEmpty: "Pick something to give or ask for.",
  tradeRules:
    "Sick pets can't be traded, and every pet arrives just as it is: hungry or full, with its health and needs.",
  noHomeForIt: "You'll need a home with room for it first.",
  account: "Online account",
  signedInAs: (name: string) => `Online as ${name}`,
  linkDevice: "Play on another device",
  linkDeviceNote: "Shows a code to type on your other device. It works once, for 10 minutes.",
  linkCode: (code: string) => `Code: ${code}`,
  blockedPlayers: "Blocked players",
  deleteAccount: "Delete online account",
  deleteNote:
    "Deletes everything the server holds for you: your name, friends, trades and online copy of your game. The game on this device stays.",
  deleteConfirm: {
    title: "Delete your online account?",
    text: "Friends, trades and the online copy of your game are deleted for good. The game on this device stays.",
    confirm: "Delete",
    danger: true,
  },
  deleted: "Your online account is deleted.",
  cantReach: "Can't reach the game's server right now. Your game keeps working.",
  newerGame: "Your game was updated from your other device.",
  visiting: (name: string) => `${name}'s home`,
  leave: "Leave",
  loading: "Loading…",
} as const;

/** Why an online action didn't happen, kindly. */
export const NET_TEXT: Record<string, string> = {
  offline: "Can't reach the game's server right now. Try again in a little while.",
  "not-found": "Couldn't find that. Check the code and try again.",
  name: "That name can't be used online. Please pick another one in Settings.",
  conflict: "Your game was just updated. Try again.",
  blocked: "That can't be done.",
  limit: "That's the limit for now. Try again later.",
  "not-allowed": "That can't be done.",
  gone: "That's no longer there.",
  trade: "Something in it can't be traded.",
  save: "Your game couldn't be sent.",
  unauthorized: "You're not online.",
  "bad-request": "Something went wrong.",
  server: "Something went wrong. Try again in a little while.",
};
