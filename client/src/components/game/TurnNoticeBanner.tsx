import { AnimatePresence, motion } from "framer-motion";
import type { PlayerId } from "@game/shared";
import { getPlayerColor } from "../../utils/playerColors";

interface TurnNoticeBannerProps {
  notice: {
    key: number;
    playerId: PlayerId;
    label: string;
  } | null;
}

/**
 * Thông báo nổi ngắn gọn khi lượt chuyển sang người chơi (hoặc sang ghế tiếp theo ở chế độ Local).
 * Đặt cao hơn StageTransitionBanner (top-[15%]) để không đè nhau nếu kích hoạt cùng lúc.
 */
export function TurnNoticeBanner({ notice }: TurnNoticeBannerProps) {
  const color = notice ? getPlayerColor(notice.playerId) : null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[10.5%] z-[35] flex justify-center px-3 sm:top-[11%]">
      <AnimatePresence mode="wait">
        {notice && color && (
          <motion.div
            key={notice.key}
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            style={{
              borderColor: color.border,
              backgroundColor: "rgba(38, 10, 10, 0.92)",
              boxShadow: `0 6px 20px rgba(0, 0, 0, 0.55), 0 0 12px ${color.border}44`,
            }}
            className="flex items-center gap-2 border-2 px-3.5 py-1.5 sm:px-5 sm:py-2"
          >
            <span
              style={{
                backgroundColor: color.badgeBg,
                color: color.badgeText,
              }}
              className="px-1.5 py-0.5 text-xs font-bold sm:text-sm"
            >
              {color.shortLabel}
            </span>
            <span className="text-sm font-bold tracking-wide text-amber-200 sm:text-lg">
              {notice.label}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
