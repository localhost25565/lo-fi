import alert from "./icons/alert.svg" with { type: "text" };
import bed from "./icons/bed.svg" with { type: "text" };
import bird from "./icons/bird.svg" with { type: "text" };
import brushCleaning from "./icons/brush-cleaning.svg" with { type: "text" };
import cat from "./icons/cat.svg" with { type: "text" };
import dog from "./icons/dog.svg" with { type: "text" };
import droplets from "./icons/droplets.svg" with { type: "text" };
import eye from "./icons/eye.svg" with { type: "text" };
import drumstick from "./icons/drumstick.svg" with { type: "text" };
import fence from "./icons/fence.svg" with { type: "text" };
import fish from "./icons/fish.svg" with { type: "text" };
import heart from "./icons/heart.svg" with { type: "text" };
import heartPulse from "./icons/heart-pulse.svg" with { type: "text" };
import house from "./icons/house.svg" with { type: "text" };
import info from "./icons/info.svg" with { type: "text" };
import maximize from "./icons/maximize.svg" with { type: "text" };
import moon from "./icons/moon.svg" with { type: "text" };
import pawPrint from "./icons/paw-print.svg" with { type: "text" };
import sparkles from "./icons/sparkles.svg" with { type: "text" };
import sun from "./icons/sun.svg" with { type: "text" };
import thermometer from "./icons/thermometer.svg" with { type: "text" };
import users from "./icons/users.svg" with { type: "text" };
import utensils from "./icons/utensils.svg" with { type: "text" };
import shoppingBag from "./icons/shopping-bag.svg" with { type: "text" };
import banknote from "./icons/banknote.svg" with { type: "text" };
import sofa from "./icons/sofa.svg" with { type: "text" };
import star from "./icons/star.svg" with { type: "text" };
import plus from "./icons/plus.svg" with { type: "text" };
import settings from "./icons/settings.svg" with { type: "text" };
import pill from "./icons/pill.svg" with { type: "text" };
import baby from "./icons/baby.svg" with { type: "text" };
import palette from "./icons/palette.svg" with { type: "text" };
import pencil from "./icons/pencil.svg" with { type: "text" };
import chevronLeft from "./icons/chevron-left.svg" with { type: "text" };
import mars from "./icons/mars.svg" with { type: "text" };
import venus from "./icons/venus.svg" with { type: "text" };
import x from "./icons/x.svg" with { type: "text" };
import zap from "./icons/zap.svg" with { type: "text" };
import check from "./icons/check.svg" with { type: "text" };
import userRound from "./icons/user-round.svg" with { type: "text" };
import refreshCw from "./icons/refresh-cw.svg" with { type: "text" };
import rotateCcw from "./icons/rotate-ccw.svg" with { type: "text" };
import chevronRight from "./icons/chevron-right.svg" with { type: "text" };
import brush from "./icons/brush.svg" with { type: "text" };
import smile from "./icons/smile.svg" with { type: "text" };
import claw from "./icons/claw.svg" with { type: "text" };
import leaf from "./icons/leaf.svg" with { type: "text" };
import doorOpen from "./icons/door-open.svg" with { type: "text" };
import hammer from "./icons/hammer.svg" with { type: "text" };
import logOut from "./icons/log-out.svg" with { type: "text" };
import footprints from "./icons/footprints.svg" with { type: "text" };
import rotateCw from "./icons/rotate-cw.svg" with { type: "text" };
import archive from "./icons/archive.svg" with { type: "text" };
import waves from "./icons/waves.svg" with { type: "text" };
import gamepad from "./icons/gamepad.svg" with { type: "text" };
import blocks from "./icons/blocks.svg" with { type: "text" };
import trash from "./icons/trash.svg" with { type: "text" };
import testTube from "./icons/test-tube.svg" with { type: "text" };

/** Every icon the game uses: Lucide's, plus our own in Lucide's style (src/ui/icons/). */
const SVG = {
  shoppingBag,
  banknote,
  sofa,
  star,
  plus,
  settings,
  pill,
  baby,
  palette,
  pencil,
  chevronLeft,
  mars,
  venus,
  alert,
  bed,
  bird,
  brushCleaning,
  cat,
  dog,
  droplets,
  eye,
  drumstick,
  fence,
  fish,
  heart,
  heartPulse,
  house,
  info,
  maximize,
  moon,
  pawPrint,
  sparkles,
  sun,
  thermometer,
  users,
  utensils,
  x,
  zap,
  check,
  userRound,
  refreshCw,
  rotateCcw,
  chevronRight,
  brush,
  smile,
  claw,
  leaf,
  doorOpen,
  hammer,
  logOut,
  footprints,
  rotateCw,
  archive,
  waves,
  gamepad,
  blocks,
  trash,
  testTube,
} as const;

export type IconName = keyof typeof SVG;

/** An icon as inline SVG markup; one CSS rule (.icon) gives every icon its look. */
export function icon(name: IconName): string {
  return SVG[name].trim().replace("<svg", '<svg class="icon" aria-hidden="true"');
}
