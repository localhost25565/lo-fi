import type { PaletteColor } from "../render/palette.ts";
import type { CharacterLook, LookSlot } from "../sim/player.ts";
import { CONTENT_TEXT } from "../text/content.ts";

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

/** Cloth colors, for the character's clothes and what pets wear. */
export const CLOTHES: readonly ColorOption[] = [
  { id: "clothTeal", name: CONTENT_TEXT.character.clothTeal.name },
  { id: "clothGreen", name: CONTENT_TEXT.character.clothGreen.name },
  { id: "clothSky", name: CONTENT_TEXT.character.clothSky.name },
  { id: "clothJeans", name: CONTENT_TEXT.character.clothJeans.name },
  { id: "clothNavy", name: CONTENT_TEXT.character.clothNavy.name },
  { id: "clothLilac", name: CONTENT_TEXT.character.clothLilac.name },
  { id: "clothPink", name: CONTENT_TEXT.character.clothPink.name },
  { id: "clothRed", name: CONTENT_TEXT.character.clothRed.name },
  { id: "clothYellow", name: CONTENT_TEXT.character.clothYellow.name },
  { id: "clothKhaki", name: CONTENT_TEXT.character.clothKhaki.name },
  { id: "clothBrown", name: CONTENT_TEXT.character.clothBrown.name },
  { id: "clothCharcoal", name: CONTENT_TEXT.character.clothCharcoal.name },
  { id: "clothWhite", name: CONTENT_TEXT.character.clothWhite.name },
];

/** Every slot, in the order the customization screen shows them. */
export const LOOK_SLOTS: Readonly<Record<LookSlot, SlotSpec>> = {
  skin: {
    name: CONTENT_TEXT.character.slot_skin.name,
    styles: [{ id: "body", name: CONTENT_TEXT.character.body.name }],
    colors: [
      { id: "skinFair", name: CONTENT_TEXT.character.skinFair.name },
      { id: "skinLight", name: CONTENT_TEXT.character.skinLight.name },
      { id: "skinMediumTan", name: CONTENT_TEXT.character.skinMediumTan.name },
      { id: "skinTan", name: CONTENT_TEXT.character.skinTan.name },
      { id: "skinBrown", name: CONTENT_TEXT.character.skinBrown.name },
      { id: "skinDeep", name: CONTENT_TEXT.character.skinDeep.name },
    ],
  },
  hair: {
    name: CONTENT_TEXT.character.slot_hair.name,
    styles: [
      { id: "short", name: CONTENT_TEXT.character.short.name },
      { id: "buzz", name: CONTENT_TEXT.character.buzz.name },
      { id: "curly", name: CONTENT_TEXT.character.curly.name },
      { id: "bob", name: CONTENT_TEXT.character.bob.name },
      { id: "ponytail", name: CONTENT_TEXT.character.ponytail.name },
      { id: "bun", name: CONTENT_TEXT.character.bun.name },
      { id: "long", name: CONTENT_TEXT.character.long.name },
    ],
    colors: [
      { id: "hairBlack", name: CONTENT_TEXT.character.hairBlack.name },
      { id: "hairDarkBrown", name: CONTENT_TEXT.character.hairDarkBrown.name },
      { id: "hairBrown", name: CONTENT_TEXT.character.hairBrown.name },
      { id: "hairAuburn", name: CONTENT_TEXT.character.hairAuburn.name },
      { id: "hairOrange", name: CONTENT_TEXT.character.hairOrange.name },
      { id: "hairBlonde", name: CONTENT_TEXT.character.hairBlonde.name },
      { id: "hairGrey", name: CONTENT_TEXT.character.hairGrey.name },
    ],
  },
  hat: {
    name: CONTENT_TEXT.character.slot_hat.name,
    styles: [
      { id: "none", name: CONTENT_TEXT.character.none.name },
      { id: "cap", name: CONTENT_TEXT.character.cap.name },
      { id: "beanie", name: CONTENT_TEXT.character.beanie.name },
    ],
    colors: CLOTHES,
  },
  glasses: {
    name: CONTENT_TEXT.character.slot_glasses.name,
    styles: [
      { id: "none", name: CONTENT_TEXT.character.none.name },
      { id: "round", name: CONTENT_TEXT.character.round.name },
      { id: "square", name: CONTENT_TEXT.character.square.name },
    ],
    colors: CLOTHES,
  },
  top: {
    name: CONTENT_TEXT.character.slot_top.name,
    styles: [
      { id: "tee", name: CONTENT_TEXT.character.tee.name },
      { id: "longSleeve", name: CONTENT_TEXT.character.longSleeve.name },
      { id: "hoodie", name: CONTENT_TEXT.character.hoodie.name },
      { id: "tank", name: CONTENT_TEXT.character.tank.name },
    ],
    colors: CLOTHES,
  },
  bottoms: {
    name: CONTENT_TEXT.character.slot_bottoms.name,
    styles: [
      { id: "pants", name: CONTENT_TEXT.character.pants.name },
      { id: "shorts", name: CONTENT_TEXT.character.shorts.name },
      { id: "skirt", name: CONTENT_TEXT.character.skirt.name },
    ],
    colors: CLOTHES,
  },
  shoes: {
    name: CONTENT_TEXT.character.slot_shoes.name,
    styles: [
      { id: "sneakers", name: CONTENT_TEXT.character.sneakers.name },
      { id: "boots", name: CONTENT_TEXT.character.boots.name },
    ],
    colors: CLOTHES,
  },
};

/**
 * The two starting looks. Only their colors are a small nod to a familiar
 * scheme; the character itself is our own design.
 */
export const LOOK_PRESETS: readonly CharacterLook[] = [
  {
    skin: { style: "body", color: "skinMediumTan" },
    hair: { style: "short", color: "hairDarkBrown" },
    hat: { style: "none", color: "clothNavy" },
    glasses: { style: "none", color: "clothCharcoal" },
    top: { style: "tee", color: "clothTeal" },
    bottoms: { style: "pants", color: "clothJeans" },
    shoes: { style: "sneakers", color: "clothCharcoal" },
  },
  {
    skin: { style: "body", color: "skinLight" },
    hair: { style: "long", color: "hairOrange" },
    hat: { style: "none", color: "clothNavy" },
    glasses: { style: "none", color: "clothCharcoal" },
    top: { style: "tee", color: "clothGreen" },
    bottoms: { style: "pants", color: "clothBrown" },
    shoes: { style: "sneakers", color: "clothCharcoal" },
  },
];
