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
  const headerBg = theme.palette.headerBg ?? theme.palette.panelBg;
  const headerText = theme.palette.headerText ?? theme.palette.textPrimary;
  const p1Color = theme.palette.teamColors?.p1 ?? theme.palette.p1Color;
  const p2Color = theme.palette.teamColors?.p2 ?? theme.palette.p2Color;

  return (
    <header
      style={{
        backgroundColor: headerBg,
        borderColor: theme.palette.boardBorder,
        color: headerText,
      }}
      className="flex shrink-0 items-center justify-between gap-1.5 border-b-2 px-2 py-1.5 shadow-[0_2px_0_rgba(43,24,16,0.22)] sm:px-4 sm:py-2"
    >
      {/* Trái: Nút quay lại + Điểm số 2 bên */}
      <div className="flex items-center gap-1.5 sm:gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            title="Quay về màn hình chính"
            className="cursor-pointer border border-white/40 bg-black/25 px-2 py-0.5 text-base leading-none font-bold text-[#FFF8EB] hover:bg-white/15 sm:text-lg"
          >
            ←
          </button>
        )}

        <div className="flex items-center gap-1 sm:gap-2">
          {/* Điểm P1 */}
          <div
            style={{ borderColor: p1Color }}
            className={`flex items-center gap-1.5 border-2 bg-black/25 px-1.5 py-0.5 sm:px-2.5 ${
              state.currentTurn === "p1"
                ? "ring-2 ring-[#FDE68A]"
                : "opacity-85"
            }`}
          >
            <span
              style={{ backgroundColor: p1Color }}
              className="px-1.5 py-0.5 text-xs leading-none font-bold text-white sm:text-sm"
            >
              P1
            </span>
            <span className="font-num text-base leading-none sm:text-xl">
              {state.scores.p1.animalCount}
            </span>
            <span className="font-num hidden text-sm text-[#FDE68A] sm:inline">
              (★{state.scores.p1.totalPoints})
            </span>
          </div>

          <span className="text-xs font-semibold opacity-75 sm:text-sm">
            vs
          </span>

          {/* Điểm P2 */}
          <div
            style={{ borderColor: p2Color }}
            className={`flex items-center gap-1.5 border-2 bg-black/25 px-1.5 py-0.5 sm:px-2.5 ${
              state.currentTurn === "p2"
                ? "ring-2 ring-[#FDE68A]"
                : "opacity-85"
            }`}
          >
            <span
              style={{ backgroundColor: p2Color }}
              className="px-1.5 py-0.5 text-xs leading-none font-bold text-white sm:text-sm"
            >
              P2
            </span>
            <span className="font-num text-base leading-none sm:text-xl">
              {state.scores.p2.animalCount}
            </span>
            <span className="font-num hidden text-sm text-[#FDE68A] sm:inline">
              (★{state.scores.p2.totalPoints})
            </span>
          </div>
        </div>
      </div>

      {/* Giữa: Thông báo lượt hiện tại */}
      <div
        style={{
          borderColor: isMyTurn ? "#FDE68A" : "rgba(255, 248, 235, 0.35)",
        }}
        className="truncate border-2 bg-black/25 px-2.5 py-0.5 text-center text-sm leading-tight font-bold sm:px-3.5 sm:text-base"
      >
        <span className="font-num hidden font-semibold opacity-85 md:inline">
          Lượt {state.turnNumber} ·{" "}
        </span>
        <strong style={{ color: isMyTurn ? "#FDE68A" : headerText }}>
          {isMyTurn ? "Lượt bạn" : `Lượt ${activePlayerName}`}
        </strong>
      </div>

      {/* Phải: Tốc độ 1x/1.5x, Mute, đổi Theme nhanh, ? Bí Kíp */}
      <div className="flex items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={onToggleSpeed}
          title="Đổi tốc độ diễn hoạt (1x / 1.5x)"
          className="font-num cursor-pointer border border-white/40 bg-black/25 px-2 py-0.5 text-sm leading-tight text-[#FFF8EB] hover:bg-white/15 sm:px-2.5 sm:text-base"
        >
          {speed}x
        </button>

        <button
          type="button"
          onClick={toggleMute}
          title={muted ? "Bật âm thanh" : "Tắt âm thanh"}
          style={{
            borderColor: muted ? "#FCA5A5" : "#FDE68A",
          }}
          className="cursor-pointer border bg-black/25 px-1.5 py-0.5 text-sm leading-tight text-[#FFF8EB] hover:bg-white/15 sm:px-2.5 sm:text-base"
        >
          {muted ? "🔇" : "🔊"}
        </button>

        <button
          type="button"
          onClick={toggleBgmMute}
          title={bgmMuted ? "Bật nhạc nền" : "Tắt nhạc nền"}
          style={{
            borderColor:
              bgmMuted || muted ? "rgba(255, 248, 235, 0.35)" : "#FDE68A",
          }}
          className={`cursor-pointer border bg-black/25 px-1.5 py-0.5 text-sm leading-tight font-bold text-[#FFF8EB] hover:bg-white/15 sm:px-2 sm:text-base ${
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
          className="hidden cursor-pointer border border-white/40 bg-black/25 px-2 py-0.5 text-sm leading-tight font-semibold text-[#FFF8EB] hover:bg-white/15 sm:inline-block"
        >
          {themeId === "tet_zodiac" ? "Tết" : "Temp"}
        </button>

        {onOpenCheatsheet && (
          <button
            type="button"
            onClick={onOpenCheatsheet}
            title="Mở Bí Kíp 12 Con Giáp (Luật chơi nhanh)"
            aria-label="Mở Bí Kíp 12 Con Giáp"
            className="cursor-pointer border-2 border-[#FDE68A] bg-[#FFFDF8] px-2 py-0.5 text-sm leading-tight font-extrabold text-[#9E2A22] hover:bg-[#FDE68A] sm:px-2.5 sm:text-base"
          >
            ?
          </button>
        )}
      </div>
    </header>
  );
}
