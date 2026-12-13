/**
 * The official App Store and Google Play badges (D-67), from Apple's and Google's marketing pages,
 * kept as they are and served from our own site. Both at the same height, at least Apple's
 * 40px minimum, with clear space between them.
 */
import { APP_STORE_URL, PLAY_STORE_URL } from "@salonstaff/shared";
import { cn } from "@salonstaff/ui/lib/utils";
import appStoreBadge from "@/assets/badges/download-on-the-app-store.svg";
import googlePlayBadge from "@/assets/badges/en_badge_web_generic.png";

/** Apple's badge: an SVG drawn at 119.66 × 40. */
const APPLE = { width: 119.66407, height: 40 };
/**
 * Google's badge is a 646 × 250 PNG with 41px of clear space round the 564 × 168 badge: that
 * space is cropped off here, so the two badges line up.
 */
const PLAY = { width: 646, height: 250, badgeWidth: 564, badgeHeight: 168, inset: 41 };

const link =
  "block rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-teal/40";

export function StoreBadges({ height = 48, className }: { height?: number; className?: string }) {
  const play = height / PLAY.badgeHeight;
  return (
    <div className={cn("flex flex-wrap items-center gap-4", className)}>
      <a href={APP_STORE_URL} className={link}>
        <img
          src={appStoreBadge}
          alt="Download on the App Store"
          width={(height * APPLE.width) / APPLE.height}
          height={height}
          className="block max-w-none"
        />
      </a>
      <a href={PLAY_STORE_URL} className={link}>
        <span className="block overflow-hidden" style={{ width: PLAY.badgeWidth * play, height }}>
          <img
            src={googlePlayBadge}
            alt="Get it on Google Play"
            width={PLAY.width * play}
            height={PLAY.height * play}
            className="block max-w-none"
            style={{ margin: -PLAY.inset * play }}
          />
        </span>
      </a>
    </div>
  );
}
