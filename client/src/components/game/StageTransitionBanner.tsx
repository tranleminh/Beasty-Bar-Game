import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "../../theme/ThemeContext";

export type BannerStage = "mid" | "late";

interface StageTransitionBannerProps {
  stage: BannerStage | null;
  bannerKey: number;
}

const STAGE_STYLE: Record<
  BannerStage,
  {
    borderClass: string;
    bgClass: string;
    eyebrowClass: string;
    titleClass: string;
  }
> = {
  mid: {
    borderClass: "border-amber-300",
    bgClass: "bg-amber-950/96",
    eyebrowClass: "text-amber-300",
    titleClass: "text-amber-100",
  },
  late: {
    borderClass: "border-rose-400",
    bgClass: "bg-rose-950/96",
    eyebrowClass: "text-amber-300",
    titleClass: "text-white",
  },
};

export function StageTransitionBanner({
  stage,
  bannerKey,
}: StageTransitionBannerProps) {
  const { t } = useTheme();
  const style = stage ? STAGE_STYLE[stage] : null;
  const unit = t("zones.unitSingular");
  const gateTitle = t("zones.gateTitle");

  const copy = stage
    ? stage === "mid"
      ? {
          eyebrow: t("stages.midEyebrow"),
          title: t("stages.midTitle", { unit }),
          subtitle: t("stages.midSubtitle", { gateTitle }),
        }
      : {
          eyebrow: t("stages.lateEyebrow"),
          title: t("stages.lateTitle", { gateTitle }),
          subtitle: t("stages.lateSubtitle", { gateTitle }),
        }
    : null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[15%] z-40 flex justify-center px-3 sm:top-[18%]"
    >
      <AnimatePresence mode="wait">
        {stage && style && copy && (
          <motion.div
            key={`${stage}-${bannerKey}`}
            initial={{ opacity: 0, scale: 0.9, y: -14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.03, y: -10 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            style={{ boxShadow: "4px 4px 0 0 #000" }}
            className={`w-full max-w-md border-2 px-4 py-2.5 text-center sm:max-w-lg sm:px-6 sm:py-3 ${style.borderClass} ${style.bgClass}`}
          >
            <div
              className={`text-xs font-bold tracking-[0.16em] uppercase sm:text-sm ${style.eyebrowClass}`}
            >
              {copy.eyebrow}
            </div>
            <div
              className={`mt-0.5 text-xl leading-tight font-bold [text-shadow:2px_2px_0_#000] sm:text-2xl ${style.titleClass}`}
            >
              {copy.title}
            </div>
            <div className="mt-0.5 text-xs text-white/80 sm:text-sm">
              {copy.subtitle}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
