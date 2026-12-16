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
  const { theme, t } = useTheme();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);

  if (!theme) return null;

  const gateTitle = t("zones.gateTitle");

  // Thanh tiến trình ước lượng ~30s cho Render free tier cold-start (dừng tối đa 95% cho tới khi thực sự nối xong)
  const progressPct = Math.min(
    95,
    Math.max(8, Math.round((elapsedSec / 30) * 100)),
  );

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        backgroundColor: "rgba(0, 0, 0, 0.72)",
        borderColor: theme.palette.accent,
      }}
      className="mt-4 border-2 p-3.5 text-center shadow-[4px_4px_0_0_#000] sm:p-4"
    >
      {/* Hoạt ảnh nhỏ 2 NPC + Cổng đang mở */}
      <div className="mb-2 flex items-end justify-center gap-2">
        <NpcSprite roleId="npc_gate_left" state="action" size={48} />
        {gateUrl && (
          <img
            src={gateUrl}
            alt={gateTitle}
            decoding="async"
            className="pixelated h-[52px] w-[78px] object-contain"
          />
        )}
        <NpcSprite roleId="npc_gate_right" state="action" size={48} />
      </div>

      <div
        style={{ color: theme.palette.accent }}
        className="text-xl leading-snug font-bold sm:text-2xl"
      >
        {isColdStart
          ? `Đang đánh thức ${gateTitle}, vui lòng chờ 20-30s...`
          : `Đang kết nối tới ${gateTitle}...`}
      </div>

      <p
        style={{ color: theme.palette.textMuted }}
        className="mt-1 text-sm opacity-90 sm:text-base"
      >
        Máy chủ miễn phí tự nghỉ khi ít người chơi. Đã chờ{" "}
        <strong>{elapsedSec}s</strong>
        {elapsedSec >= 35
          ? " — sắp xong rồi, bạn có thể bấm Thử lại nếu chờ lâu."
          : "..."}
      </p>

      {/* Thanh tiến trình kiểu pixel */}
      <div className="mt-2.5 h-3 w-full overflow-hidden border border-amber-300/60 bg-black/70 p-0.5">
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
          className="cursor-pointer border border-amber-300/75 bg-black/55 px-3 py-1 text-base text-amber-200 hover:bg-white/10"
        >
          ↻ Thử kết nối lại
        </button>
        <button
          type="button"
          onClick={onPlayLocal}
          className="cursor-pointer border border-cyan-300/75 bg-cyan-900/70 px-3 py-1 text-base text-cyan-100 hover:bg-cyan-800"
        >
          Chơi Local trong lúc chờ
        </button>
      </div>
    </div>
  );
}
