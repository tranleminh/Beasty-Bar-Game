import type { GameState, PlayerId } from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { useSound } from "../../audio/SoundContext";
import { getPlayerColor } from "../../utils/playerColors";

export type PlaybackSpeed = 1 | 1.5;

interface TopBarProps {
  state: GameState;
  viewerId: PlayerId;
  speed: PlaybackSpeed;
  modeLabel?: string;
  onToggleSpeed: () => void;
  onBack?: () => void;
  onOpenCheatsheet?: () => void;
}

export function TopBar({
  state,
  viewerId,
  speed,
  modeLabel,
  onToggleSpeed,
  onBack,
  onOpenCheatsheet,
}: TopBarProps) {
  const { theme, themeId, setThemeId } = useTheme();
  const { muted, toggleMute, bgmMuted, toggleBgmMute } = useSound();

  if (!theme) return null;

  const isMyTurn = state.currentTurn === viewerId;
  const activeColor = getPlayerColor(state.currentTurn);
  const activePlayerName =
    state.players[state.currentTurn]?.name ?? activeColor.shortLabel;
  const resolvedModeLabel =
    modeLabel ?? `Local ${state.playerOrder.length}P`;

  return (
    <header
      style={{
        backgroundColor: theme.palette.panelBg,
        borderColor: theme.palette.boardBorder,
      }}
      className="flex h-10 shrink-0 items-center justify-between gap-1.5 border-b-2 px-2 shadow-[0_3px_0_0_#000] sm:h-11 sm:px-4"
    >
      {/* Trái: Nút về sảnh + Nhãn chế độ + Số lượt */}
      <div className="flex min-w-0 items-center gap-1 sm:gap-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            title="Quay về màn hình chính"
            className="shrink-0 cursor-pointer border border-white/35 bg-black/40 px-1.5 py-0.5 text-sm leading-none hover:bg-white/10 sm:px-2 sm:text-base"
          >
            ←
          </button>
        )}

        <span className="hidden truncate border border-white/25 bg-black/40 px-1.5 py-0.5 text-xs leading-none text-amber-200/90 sm:inline sm:text-sm">
          {resolvedModeLabel}
        </span>

        <span className="shrink-0 border border-amber-400/50 bg-black/45 px-1.5 py-0.5 text-xs leading-none font-bold text-amber-100 tabular-nums sm:px-2 sm:text-sm">
          Lượt {state.turnNumber}
        </span>
      </div>

      {/* Giữa: Chỉ báo lượt hiện tại gọn với màu phe */}
      <div
        style={{
          borderColor: isMyTurn ? theme.palette.accent : activeColor.border,
          backgroundColor: activeColor.softBg,
        }}
        className="flex min-w-0 items-center gap-1.5 truncate border px-2 py-0.5 text-center text-xs leading-none sm:px-3 sm:text-base"
      >
        <span
          style={{
            backgroundColor: activeColor.badgeBg,
            color: activeColor.badgeText,
          }}
          className="shrink-0 border border-black px-1 py-0.5 text-[10px] leading-none font-bold sm:text-xs"
        >
          {activeColor.shortLabel}
        </span>
        <strong
          style={{ color: isMyTurn ? theme.palette.accent : activeColor.accentText }}
          className="truncate"
        >
          {isMyTurn ? "Đến lượt bạn!" : `Lượt ${activePlayerName}`}
        </strong>
      </div>

      {/* Phải: Tốc độ 1x/1.5x, Bí Kíp ?, Loa & Nhạc nền */}
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onToggleSpeed}
          title="Đổi tốc độ diễn hoạt (1x / 1.5x)"
          style={{ borderColor: theme.palette.boardBorder }}
          className="cursor-pointer border bg-black/50 px-1.5 py-0.5 text-xs leading-tight hover:bg-white/10 sm:px-2 sm:text-sm"
        >
          {speed}x
        </button>

        {onOpenCheatsheet && (
          <button
            type="button"
            onClick={onOpenCheatsheet}
            title="Mở Bí Kíp 12 Con Giáp (Luật chơi nhanh)"
            aria-label="Mở Bí Kíp 12 Con Giáp"
            style={{
              borderColor: theme.palette.accent,
              color: theme.palette.accent,
            }}
            className="cursor-pointer border-2 bg-black/60 px-1.5 py-0.5 text-xs leading-none font-bold hover:bg-amber-400 hover:text-black sm:px-2 sm:text-sm"
          >
            ?
          </button>
        )}

        <button
          type="button"
          onClick={toggleMute}
          title={muted ? "Bật âm thanh" : "Tắt âm thanh"}
          style={{
            borderColor: muted ? "#f43f5e" : theme.palette.accent,
          }}
          className="cursor-pointer border bg-black/50 px-1.5 py-0.5 text-xs leading-tight hover:bg-white/10 sm:px-2 sm:text-sm"
        >
          {muted ? "🔇" : "🔊"}
        </button>

        <button
          type="button"
          onClick={toggleBgmMute}
          title={bgmMuted ? "Bật nhạc nền" : "Tắt nhạc nền"}
          style={{
            borderColor: bgmMuted || muted ? "#78716c" : theme.palette.accent,
          }}
          className={`hidden cursor-pointer border bg-black/50 px-1.5 py-0.5 text-xs leading-tight hover:bg-white/10 sm:inline-block sm:text-sm ${
            bgmMuted || muted ? "opacity-50 line-through" : ""
          }`}
        >
          ♪
        </button>

        <button
          type="button"
          onClick={() =>
            setThemeId(themeId === "tet_zodiac" ? "placeholder" : "tet_zodiac")
          }
          title="Chuyển nhanh Theme (tet_zodiac / placeholder)"
          className="hidden cursor-pointer border border-white/30 bg-black/40 px-1.5 py-0.5 text-xs leading-tight hover:bg-white/10 md:inline-block"
        >
          {themeId === "tet_zodiac" ? "Tết" : "Temp"}
        </button>
      </div>
    </header>
  );
}
