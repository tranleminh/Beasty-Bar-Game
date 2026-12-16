import { memo } from "react";
import type { PlayerId, PlayerScore } from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { getPlayerColor } from "../../utils/playerColors";

export interface OpponentStripItem {
  id: PlayerId;
  name: string;
  handCount: number;
  deckCount: number;
  score: PlayerScore;
  isCurrentTurn: boolean;
  connected: boolean;
}

interface OpponentStripProps {
  opponents: OpponentStripItem[];
}

export const OpponentStrip = memo(function OpponentStrip({
  opponents,
}: OpponentStripProps) {
  const { t } = useTheme();
  if (opponents.length === 0) return null;

  const gridColsClass =
    opponents.length === 1
      ? "grid-cols-1"
      : opponents.length === 2
        ? "grid-cols-2"
        : "grid-cols-3";

  return (
    <div
      className={`mx-auto grid w-full max-w-4xl shrink-0 gap-1.5 px-2 py-1 sm:gap-2 sm:px-3 ${gridColsClass}`}
    >
      {opponents.map((opp) => {
        const theme = getPlayerColor(opp.id);
        const isOffline = !opp.connected;

        return (
          <div
            key={opp.id}
            style={{
              borderColor: opp.isCurrentTurn
                ? theme.border
                : isOffline
                  ? "rgba(251, 191, 36, 0.45)"
                  : "rgba(255, 255, 255, 0.16)",
              backgroundColor: opp.isCurrentTurn
                ? theme.softBg
                : "rgba(24, 6, 6, 0.65)",
            }}
            className={`relative flex min-w-0 flex-col justify-center rounded border px-1.5 py-1 transition-colors sm:px-2.5 sm:py-1.5 ${
              opp.isCurrentTurn ? "border-2" : "border"
            } ${isOffline ? "opacity-75" : ""}`}
          >
            {/* Dòng 1: Badge phe + Tên + Trạng thái lượt / Mất mạng */}
            <div className="flex min-w-0 items-center justify-between gap-1">
              <div className="flex min-w-0 items-center gap-1">
                <span
                  style={{
                    backgroundColor: theme.badgeBg,
                    color: theme.badgeText,
                  }}
                  className="shrink-0 rounded px-1 py-0.5 text-[10px] leading-none font-bold sm:text-xs"
                >
                  {theme.shortLabel}
                </span>
                <span className="truncate text-xs leading-tight font-semibold text-amber-50 sm:text-sm">
                  {opp.name}
                </span>
              </div>

              {isOffline ? (
                <span
                  title="Mất kết nối — đang giữ ghế 60s"
                  className="shrink-0 rounded bg-amber-500/25 px-1 text-[10px] font-bold text-amber-300"
                >
                  <span className="sm:hidden">⚠</span>
                  <span className="hidden sm:inline">Mất mạng</span>
                </span>
              ) : opp.isCurrentTurn ? (
                <span
                  style={{ color: theme.accentText }}
                  className="shrink-0 text-[10px] leading-none font-bold sm:text-xs"
                >
                  <span className="sm:hidden">▶</span>
                  <span className="hidden sm:inline">▶ Đang đi</span>
                </span>
              ) : null}
            </div>

            {/* Dòng 2: Điểm vào cổng / sao & Số lá tay / bộ */}
            <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] leading-none text-amber-200/85 tabular-nums sm:text-xs">
              <span
                title={`Số ${t("zones.unitSingular")} vào ${t("zones.gateTitle")} & Tổng điểm phụ`}
              >
                <strong className="text-amber-100">
                  {opp.score.animalCount}
                </strong>
                <span className="hidden sm:inline"> vào</span>
                {" · "}★{opp.score.totalPoints}
              </span>
              <span
                title="Bài trên tay / Còn trong bộ"
                className="text-amber-200/70"
              >
                <span className="hidden sm:inline">Bài </span>
                {opp.handCount}/{opp.deckCount}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
});
