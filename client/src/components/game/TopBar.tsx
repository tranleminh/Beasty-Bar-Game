import type { GameState, PlayerId } from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { useSound } from "../../audio/SoundContext";

export type PlaybackSpeed = 1 | 1.5;

interface TopBarProps {
  state: GameState;
  viewerId: PlayerId;
  speed: PlaybackSpeed;
  onToggleSpeed: () => void;
  onBack?: () => void;
  onOpenCheatsheet?: () => void;
}

export function TopBar({
  state,
  viewerId,
  speed,
  onToggleSpeed,
  onBack,
  onOpenCheatsheet,
}: TopBarProps) {
  const { theme, themeId, setThemeId } = useTheme();
  const { muted, toggleMute, bgmMuted, toggleBgmMute } = useSound();

  if (!theme) return null;

  const isMyTurn = state.currentTurn === viewerId;
  const activePlayerName = state.players[state.currentTurn].name;

  return (
    <header
      style={{
        backgroundColor: theme.palette.panelBg,
        borderColor: theme.palette.boardBorder,
      }}
      className="flex shrink-0 items-center justify-between gap-1.5 border-b-2 px-2 py-1.5 shadow-[0_3px_0_0_#000] sm:px-4 sm:py-2"
    >
      {/* Trái: Nút quay lại + Điểm số 2 bên */}
      <div className="flex items-center gap-1.5 sm:gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            title="Quay về màn hình chính"
            className="cursor-pointer border border-white/35 bg-black/40 px-2 py-0.5 text-base leading-none hover:bg-white/10 sm:text-lg"
          >
            ←
          </button>
        )}

        <div className="flex items-center gap-1 sm:gap-2">
          {/* Điểm P1 */}
          <div
            style={{ borderColor: theme.palette.p1Color }}
            className={`flex items-center gap-1 border-2 bg-black/50 px-1.5 py-0.5 sm:px-2.5 ${
              state.currentTurn === "p1"
                ? "ring-1 ring-amber-300"
                : "opacity-85"
            }`}
          >
            <span
              style={{ backgroundColor: theme.palette.p1Color }}
              className="px-1 text-xs leading-tight text-white sm:text-sm"
            >
              P1
            </span>
            <span className="text-lg leading-none font-bold sm:text-2xl">
              {state.scores.p1.animalCount}
            </span>
            <span className="hidden text-sm text-amber-300 sm:inline">
              (★{state.scores.p1.totalPoints})
            </span>
          </div>

          <span className="text-sm opacity-60 sm:text-lg">vs</span>

          {/* Điểm P2 */}
          <div
            style={{ borderColor: theme.palette.p2Color }}
            className={`flex items-center gap-1 border-2 bg-black/50 px-1.5 py-0.5 sm:px-2.5 ${
              state.currentTurn === "p2"
                ? "ring-1 ring-amber-300"
                : "opacity-85"
            }`}
          >
            <span
              style={{ backgroundColor: theme.palette.p2Color }}
              className="px-1 text-xs leading-tight text-white sm:text-sm"
            >
              P2
            </span>
            <span className="text-lg leading-none font-bold sm:text-2xl">
              {state.scores.p2.animalCount}
            </span>
            <span className="hidden text-sm text-amber-300 sm:inline">
              (★{state.scores.p2.totalPoints})
            </span>
          </div>
        </div>
      </div>

      {/* Giữa: Thông báo lượt hiện tại */}
      <div
        style={{
          borderColor: isMyTurn
            ? theme.palette.accent
            : theme.palette.boardBorder,
        }}
        className="truncate border bg-black/50 px-2 py-0.5 text-center text-sm leading-tight sm:px-3 sm:text-xl"
      >
        <span className="hidden opacity-75 md:inline">
          Lượt {state.turnNumber} ·{" "}
        </span>
        <strong style={{ color: isMyTurn ? theme.palette.accent : undefined }}>
          {isMyTurn ? "Lượt bạn" : `Lượt ${activePlayerName}`}
        </strong>
      </div>

      {/* Phải: Tốc độ 1x/1.5x, Mute, đổi Theme nhanh */}
      <div className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={onToggleSpeed}
          title="Đổi tốc độ diễn hoạt (1x / 1.5x)"
          style={{ borderColor: theme.palette.boardBorder }}
          className="cursor-pointer border bg-black/50 px-1.5 py-0.5 text-sm leading-tight hover:bg-white/10 sm:px-2.5 sm:text-lg"
        >
          {speed}x
        </button>

        <button
          type="button"
          onClick={toggleMute}
          title={muted ? "Bật âm thanh" : "Tắt âm thanh"}
          style={{
            borderColor: muted ? "#f43f5e" : theme.palette.accent,
          }}
          className="cursor-pointer border bg-black/50 px-1.5 py-0.5 text-sm leading-tight hover:bg-white/10 sm:px-2.5 sm:text-lg"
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
          className={`cursor-pointer border bg-black/50 px-1.5 py-0.5 text-sm leading-tight hover:bg-white/10 sm:px-2 sm:text-lg ${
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
          className="hidden cursor-pointer border border-white/30 bg-black/40 px-2 py-0.5 text-sm leading-tight hover:bg-white/10 sm:inline-block sm:text-base"
        >
          {themeId === "tet_zodiac" ? "Tết" : "Temp"}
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
            className="cursor-pointer border-2 bg-black/60 px-2 py-0.5 text-sm leading-tight font-bold hover:bg-amber-400 hover:text-black sm:px-2.5 sm:text-lg"
          >
            ?
          </button>
        )}
      </div>
    </header>
  );
}
