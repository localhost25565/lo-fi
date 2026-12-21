import type { PaletteColor } from "../render/palette.ts";
import type { CharacterLook, LookSlot } from "../sim/player.ts";

/**
 * The player's character, as data: the parts each slot can hold and the
 * colors each can be. Colors are names from the one palette
 * (src/render/palette.ts). Saves store ids only, so parts and colors can be
 * renamed on screen or recolored here without touching saves.
 */

export type PartOption = { id: string; name: string };
export type ColorOption = { id: PaletteColor; name: string };

export type SlotSpec = {
  /** Shown on the slot's tab. */
  name: string;
  /** The parts this slot can hold (a single part: only its color is chosen). */
  styles: readonly PartOption[];
  colors: readonly ColorOption[];
};

const CLOTHES: readonly ColorOption[] = [
  { id: "clothTeal", name: "Teal" },
  { id: "clothGreen", name: "Green" },
  { id: "clothSky", name: "Sky blue" },
  { id: "clothJeans", name: "Denim blue" },
  { id: "clothNavy", name: "Navy" },
  { id: "clothLilac", name: "Lilac" },
  { id: "clothPink", name: "Pink" },
  { id: "clothRed", name: "Red" },
  { id: "clothYellow", name: "Yellow" },
  { id: "clothKhaki", name: "Khaki" },
  { id: "clothBrown", name: "Brown" },
  { id: "clothCharcoal", name: "Charcoal" },
  { id: "clothWhite", name: "White" },
];

/** Every slot, in the order the customization screen shows them. */
export const LOOK_SLOTS: Readonly<Record<LookSlot, SlotSpec>> = {
  skin: {
    name: "Skin",
    styles: [{ id: "body", name: "Body" }],
    colors: [
      { id: "skinFair", name: "Fair" },
      { id: "skinLight", name: "Light" },
      { id: "skinMediumTan", name: "Medium tan" },
      { id: "skinTan", name: "Tan" },
      { id: "skinBrown", name: "Brown" },
      { id: "skinDeep", name: "Deep brown" },
    ],
  },
  hair: {
    name: "Hair",
    styles: [
      { id: "short", name: "Short" },
      { id: "buzz", name: "Buzz cut" },
      { id: "curly", name: "Curly" },
      { id: "bob", name: "Bob" },
      { id: "ponytail", name: "Ponytail" },
      { id: "long", name: "Long" },
    ],
    colors: [
      { id: "hairBlack", name: "Black" },
      { id: "hairDarkBrown", name: "Dark brown" },
      { id: "hairBrown", name: "Brown" },
      { id: "hairAuburn", name: "Auburn" },
      { id: "hairOrange", name: "Ginger" },
      { id: "hairBlonde", name: "Blonde" },
      { id: "hairGrey", name: "Silver" },
    ],
  },
  top: {
    name: "Top",
    styles: [
      { id: "tee", name: "T-shirt" },
      { id: "longSleeve", name: "Long sleeves" },
      { id: "hoodie", name: "Hoodie" },
      { id: "tank", name: "Tank top" },
    ],
    colors: CLOTHES,
  },
  bottoms: {
    name: "Bottoms",
    styles: [
      { id: "pants", name: "Pants" },
      { id: "shorts", name: "Shorts" },
      { id: "skirt", name: "Skirt" },
    ],
    colors: CLOTHES,
  },
  shoes: {
    name: "Shoes",
    styles: [
      { id: "sneakers", name: "Sneakers" },
      { id: "boots", name: "Boots" },
    ],
    colors: CLOTHES,
  },
};

/**
 * The two starting looks. Only their colors are a small nod to a familiar
 * scheme; the character itself is our own soft-faceted teen design.
 */
export const LOOK_PRESETS: readonly CharacterLook[] = [
  {
    skin: { style: "body", color: "skinMediumTan" },
    hair: { style: "short", color: "hairDarkBrown" },
    top: { style: "tee", color: "clothTeal" },
    bottoms: { style: "pants", color: "clothJeans" },
    shoes: { style: "sneakers", color: "clothCharcoal" },
  },
  {
    skin: { style: "body", color: "skinLight" },
    hair: { style: "long", color: "hairOrange" },
    top: { style: "tee", color: "clothGreen" },
    bottoms: { style: "pants", color: "clothBrown" },
    shoes: { style: "sneakers", color: "clothCharcoal" },
  },
];
