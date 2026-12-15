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
    subtitleClass: string;
  }
> = {
  mid: {
    eyebrow: "✦ GIỮA TRẬN · NHỊP ĐẤU TĂNG TỐC ✦",
    title: "Linh thú đang kéo đến ngày một đông!",
    subtitle: "Cổng Nam Thiên Môn bắt đầu nhộn nhịp",
    borderClass: "border-[#C48A28]",
    bgClass: "bg-[#FFFDF8]/95",
    eyebrowClass: "text-[#B8332A]",
    titleClass: "text-[#2B1810]",
    subtitleClass: "text-[#634636]",
  },
  late: {
    eyebrow: "⚡ CHẶNG CUỐI · CAO TRÀO ⚡",
    title: "Khẩn trương! Không còn nhiều chỗ trên Thiên Đình!",
    subtitle: "Từng nước đi cuối sẽ định đoạt thắng thua",
    borderClass: "border-[#FDE68A]",
    bgClass: "bg-[#9E2A22]/95",
    eyebrowClass: "text-[#FDE68A]",
    titleClass: "text-[#FFF8EB]",
    subtitleClass: "text-[#FFF8EB]/90",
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
                  ? "0 6px 24px rgba(158,42,34,0.35), 0 4px 0 rgba(43,24,16,0.28)"
                  : `0 6px 20px ${theme?.palette.boardBorder ?? "#C48A28"}44, 0 4px 0 rgba(43,24,16,0.22)`,
            }}
            className={`w-full max-w-md border-2 px-4 py-3 text-center backdrop-blur-[2px] sm:max-w-lg sm:px-6 sm:py-3.5 ${copy.borderClass} ${copy.bgClass}`}
          >
            <div
              className={`text-xs font-extrabold tracking-[0.14em] uppercase sm:text-sm ${copy.eyebrowClass}`}
            >
              {copy.eyebrow}
            </div>
            <div
              className={`mt-1 text-lg leading-tight font-extrabold sm:text-xl ${copy.titleClass}`}
            >
              {copy.title}
            </div>
            <div
              className={`mt-1 text-sm font-medium sm:text-[15px] ${copy.subtitleClass}`}
            >
              {copy.subtitle}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
