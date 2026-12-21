import alert from "./icons/alert.svg" with { type: "text" };
import bed from "./icons/bed.svg" with { type: "text" };
import bird from "./icons/bird.svg" with { type: "text" };
import brushCleaning from "./icons/brush-cleaning.svg" with { type: "text" };
import cat from "./icons/cat.svg" with { type: "text" };
import dog from "./icons/dog.svg" with { type: "text" };
import droplets from "./icons/droplets.svg" with { type: "text" };
import drumstick from "./icons/drumstick.svg" with { type: "text" };
import fastForward from "./icons/fast-forward.svg" with { type: "text" };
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
import x from "./icons/x.svg" with { type: "text" };
import zap from "./icons/zap.svg" with { type: "text" };

/** Every icon the game uses: Lucide's, plus our own in Lucide's style (src/ui/icons/). */
const SVG = {
  alert,
  bed,
  bird,
  brushCleaning,
  cat,
  dog,
  droplets,
  drumstick,
  fastForward,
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
} as const;

export type IconName = keyof typeof SVG;

/** An icon as inline SVG markup; one CSS rule (.icon) gives every icon its look. */
export function icon(name: IconName): string {
  return SVG[name].trim().replace("<svg", '<svg class="icon" aria-hidden="true"');
}
