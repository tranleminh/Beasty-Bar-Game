import { useEffect, useMemo, useRef } from "react";
import { ANIMAL_ROLE_SPECS, type GameEvent, type PlayerId } from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import {
  formatBattleLogRecord,
  type BattleLogTurnRecord,
} from "../../utils/battleLog";
import { getPlayerColor } from "../../utils/playerColors";

interface BattleLogDrawerProps {
  open: boolean;
  isWideDesktop: boolean;
  tabCenterY?: number | null;
  entries: readonly BattleLogTurnRecord[];
  unreadCount: number;
  playerNames: Partial<Record<PlayerId, string>>;
  onToggle: () => void;
  onClose: () => void;
}

function getEventAccentClass(type: GameEvent["type"]): string {
  switch (type) {
    case "CARD_PLAYED":
      return "border-amber-400/50 text-amber-100";
    case "BANISH":
    case "KICK":
      return "border-rose-400/60 text-rose-200";
    case "ENTER_GATE":
    case "GAME_OVER":
      return "border-emerald-400/60 text-emerald-200";
    case "BLOCKED":
      return "border-sky-400/60 text-sky-200";
    case "DRAW_CARD":
      return "border-white/20 text-amber-100/65";
    default:
      return "border-amber-300/35 text-amber-100/90";
  }
}

export function BattleLogDrawer({
  open,
  isWideDesktop,
  tabCenterY,
  entries,
  unreadCount,
  playerNames,
  onToggle,
  onClose,
}: BattleLogDrawerProps) {
  const { theme, t, getRoleText } = useTheme();
  const scrollListRef = useRef<HTMLDivElement | null>(null);

  const formattedEntries = useMemo(
    () =>
      entries.map((record) => ({
        record,
        lines: formatBattleLogRecord(record, t, getRoleText, playerNames),
      })),
    [entries, t, getRoleText, playerNames],
  );

  // Chỉ cuộn dọc bên trong danh sách log; tuyệt đối không dùng scrollIntoView để tránh trình duyệt tự cuộn ngang làm lắc màn hình chính
  useEffect(() => {
    if (!open) return;
    const listEl = scrollListRef.current;
    if (!listEl) return;
    listEl.scrollTo({ top: listEl.scrollHeight, behavior: "smooth" });
  }, [open, entries.length]);

  if (!theme) return null;

  const drawerWidthPx = 360;

  return (
    <aside
      aria-label="Nhật kí trận đấu"
      style={isWideDesktop ? { width: open ? drawerWidthPx : 0 } : undefined}
      className={
        isWideDesktop
          ? "relative z-20 h-full shrink-0 transition-[width] duration-300 ease-out"
          : `absolute inset-y-0 right-0 z-[38] h-full w-[85vw] transition-transform duration-300 ease-out sm:w-[360px] ${
              open
                ? "pointer-events-auto translate-x-0"
                : "pointer-events-none translate-x-full"
            }`
      }
    >
      {/* Nút tab đặt dọc gắn ngay mép trái thanh trượt — bấm để slide mở/đóng */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        title={open ? "Ẩn Nhật kí trận đấu" : "Mở Nhật kí trận đấu"}
        style={{
          top: tabCenterY != null ? `${tabCenterY}px` : "50%",
          transform: "translateY(-50%)",
          backgroundColor: theme.palette.panelBg,
          borderColor: open ? theme.palette.accent : theme.palette.boardBorder,
          color: theme.palette.textPrimary,
        }}
        className="pointer-events-auto absolute -left-8 z-10 flex w-8 cursor-pointer flex-col items-center gap-1.5 border-2 border-r-0 py-2.5 shadow-[-3px_3px_0_0_#000] transition-[top,border-color,filter] duration-200 hover:brightness-110"
      >
        <span
          style={{ color: theme.palette.accent }}
          className="text-xs leading-none font-bold"
        >
          {open ? "▸" : "◂"}
        </span>
        <span
          style={{ writingMode: "vertical-rl" }}
          className="text-xs font-bold tracking-wider whitespace-nowrap select-none sm:text-sm"
        >
          Nhật kí
        </span>
        {!open && unreadCount > 0 && (
          <span
            style={{
              backgroundColor: theme.palette.accent,
              color: "#000",
            }}
            className="inline-flex h-4 min-w-[16px] items-center justify-center border border-black px-0.5 text-[10px] leading-none font-bold"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Thân bảng Nhật kí trận đấu */}
      <div
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
        }}
        className={`flex h-full w-[85vw] flex-col border-l-2 shadow-[-8px_0_24px_rgba(0,0,0,0.65)] sm:w-[360px] ${
          open ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        {/* Header của Nhật kí */}
        <div
          style={{ borderColor: theme.palette.boardBorder }}
          className="flex h-10 shrink-0 items-center justify-between gap-2 border-b-2 bg-black/35 px-3 sm:h-11"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              style={{ color: theme.palette.accent }}
              className="truncate text-base font-bold sm:text-lg"
            >
              Nhật kí trận đấu
            </span>
            <span className="shrink-0 border border-amber-400/40 bg-black/45 px-1.5 py-0.5 text-xs text-amber-200/85 tabular-nums">
              {entries.length} lượt
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Nhật kí"
            className="cursor-pointer border border-amber-300/60 bg-black/50 px-2 py-0.5 text-xs font-bold text-amber-200 hover:bg-amber-400/20 sm:text-sm"
          >
            Đóng ▸
          </button>
        </div>

        {/* Danh sách các lượt */}
        <div
          ref={scrollListRef}
          className="flex-1 space-y-2.5 overflow-y-auto p-2.5 sm:p-3"
        >
          {formattedEntries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 border-2 border-dashed border-white/15 bg-black/25 p-4 text-center text-sm text-amber-100/75">
              <span>Chưa có diễn biến nào được ghi lại.</span>
              <span className="text-xs text-amber-200/60">
                Mỗi lá bài được đánh và chuỗi hiệu ứng sẽ tự động lưu theo từng lượt tại đây.
              </span>
            </div>
          ) : (
            formattedEntries.map(({ record, lines }) => {
              const pColor = getPlayerColor(record.playerId);
              const playedText = record.playedRoleId
                ? getRoleText(record.playedRoleId)
                : null;
              const playedSpec = record.playedRoleId
                ? ANIMAL_ROLE_SPECS[record.playedRoleId]
                : null;

              return (
                <div
                  key={record.id}
                  style={{ borderColor: `${pColor.border}88` }}
                  className="border bg-black/40 p-2 shadow-[2px_2px_0_0_rgba(0,0,0,0.45)]"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-white/10 pb-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        style={{
                          backgroundColor: pColor.badgeBg,
                          color: pColor.badgeText,
                        }}
                        className="shrink-0 border border-black px-1 text-[10px] leading-tight font-bold"
                      >
                        {pColor.shortLabel}
                      </span>
                      <span className="truncate text-xs font-bold text-amber-100 sm:text-sm">
                        {record.playerName}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 text-xs">
                      {playedText && playedSpec && (
                        <span className="border border-amber-400/35 bg-amber-950/50 px-1.5 py-0.5 text-[11px] text-amber-200">
                          [{playedSpec.rank}] {playedText.shortName}
                        </span>
                      )}
                      <span className="text-amber-200/70 tabular-nums">
                        L{record.turnNumber}
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-1">
                    {lines.map((line) => (
                      <li
                        key={line.id}
                        className={`border-l-2 pl-2 text-xs leading-snug sm:text-sm ${getEventAccentClass(line.eventType)}`}
                      >
                        <span>{line.text}</span>
                        {line.detail && (
                          <span className="ml-1.5 text-[11px] text-amber-200/65">
                            ({line.detail})
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
