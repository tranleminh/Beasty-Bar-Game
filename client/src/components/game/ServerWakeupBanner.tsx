import { useTheme } from "../../theme/ThemeContext";
import { useThemeAsset } from "../../theme/useThemeAsset";
import { NpcSprite } from "../AnimalSprite";

interface ServerWakeupBannerProps {
  elapsedSec: number;
  isColdStart: boolean;
  onRetry: () => void;
  onPlayLocal: () => void;
}

export function ServerWakeupBanner({
  elapsedSec,
  isColdStart,
  onRetry,
  onPlayLocal,
}: ServerWakeupBannerProps) {
  const { theme } = useTheme();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);

  if (!theme) return null;

  // Thanh tiến trình ước lượng ~30s cho Render free tier cold-start (dừng tối đa 95% cho tới khi thực sự nối xong)
  const progressPct = Math.min(
    95,
    Math.max(8, Math.round((elapsedSec / 30) * 100)),
  );

  const isLight = Boolean(theme.palette.isLight);
  const surfaceMuted = theme.palette.surfaceMuted ?? "rgba(0, 0, 0, 0.72)";

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        backgroundColor: surfaceMuted,
        borderColor: theme.palette.boardBorder,
        color: theme.palette.textPrimary,
      }}
      className="mt-4 border-2 p-3.5 text-center shadow-[0_3px_0_rgba(43,24,16,0.2)] sm:p-4"
    >
      {/* Hoạt ảnh nhỏ Nam Tào - Cổng - Bắc Đẩu đang mở cổng */}
      <div className="mb-2 flex items-end justify-center gap-2">
        <NpcSprite roleId="npc_gate_left" state="action" size={48} />
        {gateUrl && (
          <img
            src={gateUrl}
            alt={theme.zones.gate}
            className="pixelated h-[52px] w-[78px] animate-pulse object-contain"
          />
        )}
        <NpcSprite roleId="npc_gate_right" state="action" size={48} />
      </div>

      <div
        style={{ color: theme.palette.accent }}
        className="text-lg leading-snug font-extrabold sm:text-xl"
      >
        {isColdStart
          ? "Đang đánh thức Cổng Thiên Đình, vui lòng chờ 20-30s..."
          : "Đang kết nối tới Cổng Thiên Đình..."}
      </div>

      <p
        style={{ color: theme.palette.textMuted }}
        className="mt-1 text-sm font-medium sm:text-[15px]"
      >
        Máy chủ miễn phí tự nghỉ khi ít người chơi. Đã chờ{" "}
        <strong className="font-num">{elapsedSec}s</strong>
        {elapsedSec >= 35
          ? " — sắp xong rồi, bạn có thể bấm Thử lại nếu chờ lâu."
          : "..."}
      </p>

      {/* Thanh tiến trình kiểu pixel */}
      <div
        className={`mt-2.5 h-3 w-full overflow-hidden border p-0.5 ${
          isLight
            ? "border-[#C48A28] bg-[#FFFDF8]"
            : "border-amber-300/60 bg-black/70"
        }`}
      >
        <div
          style={{
            width: `${progressPct}%`,
            backgroundColor: theme.palette.accent,
          }}
          className="h-full transition-all duration-700"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={onRetry}
          className={`cursor-pointer border px-3 py-1 text-sm font-semibold sm:text-base ${
            isLight
              ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
              : "border-amber-300/75 bg-black/55 text-amber-200 hover:bg-white/10"
          }`}
        >
          ↻ Thử kết nối lại
        </button>
        <button
          type="button"
          onClick={onPlayLocal}
          className="cursor-pointer border border-[#0F5249] bg-[#16786B] px-3 py-1 text-sm font-bold text-white hover:brightness-110 sm:text-base"
        >
          Chơi Local trong lúc chờ
        </button>
      </div>
    </div>
  );
}
