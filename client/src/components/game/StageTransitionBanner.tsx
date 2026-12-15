import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "../../theme/ThemeContext";

export type BannerStage = "mid" | "late";

interface StageTransitionBannerProps {
  stage: BannerStage | null;
  bannerKey: number;
}

const STAGE_COPY: Record<
  BannerStage,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    borderClass: string;
    bgClass: string;
    eyebrowClass: string;
    titleClass: string;
  }
> = {
  mid: {
    eyebrow: "✦ GIỮA TRẬN · NHỊP ĐẤU TĂNG TỐC ✦",
    title: "Linh thú đang kéo đến ngày một đông!",
    subtitle: "Cổng Nam Thiên Môn bắt đầu nhộn nhịp",
    borderClass: "border-amber-300",
    bgClass: "bg-amber-950/92",
    eyebrowClass: "text-amber-300",
    titleClass: "text-amber-100",
  },
  late: {
    eyebrow: "⚡ CHẶNG CUỐI · CAO TRÀO ⚡",
    title: "Khẩn trương! Không còn nhiều chỗ trên Thiên Đình!",
    subtitle: "Từng nước đi cuối sẽ định đoạt thắng thua",
    borderClass: "border-rose-400",
    bgClass: "bg-rose-950/94",
    eyebrowClass: "text-amber-300",
    titleClass: "text-white",
  },
};

export function StageTransitionBanner({
  stage,
  bannerKey,
}: StageTransitionBannerProps) {
  const { theme } = useTheme();
  const copy = stage ? STAGE_COPY[stage] : null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[15%] z-40 flex justify-center px-3 sm:top-[18%]"
    >
      <AnimatePresence mode="wait">
        {stage && copy && (
          <motion.div
            key={`${stage}-${bannerKey}`}
            initial={{ opacity: 0, scale: 0.9, y: -14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.03, y: -10 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            style={{
              boxShadow:
                stage === "late"
                  ? "0 0 24px rgba(244,63,94,0.45), 4px 4px 0 0 #000"
                  : `0 0 20px ${theme?.palette.accent ?? "#f59e0b"}55, 4px 4px 0 0 #000`,
            }}
            className={`w-full max-w-md border-2 px-4 py-2.5 text-center backdrop-blur-[2px] sm:max-w-lg sm:px-6 sm:py-3 ${copy.borderClass} ${copy.bgClass}`}
          >
            <div
              className={`text-xs font-bold tracking-[0.16em] uppercase sm:text-sm ${copy.eyebrowClass}`}
            >
              {copy.eyebrow}
            </div>
            <div
              className={`mt-0.5 text-xl leading-tight font-bold drop-shadow-[2px_2px_0_#000] sm:text-2xl ${copy.titleClass}`}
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
