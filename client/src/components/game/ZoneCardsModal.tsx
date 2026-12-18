import { useEffect, useState } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type CardInstance,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { getPlayerColor } from "../../utils/playerColors";
import { AnimalSprite } from "../AnimalSprite";

export type InspectableZone = "gate" | "banished";

interface ZoneCardsModalProps {
  zone: InspectableZone | null;
  cards: readonly CardInstance[];
  playerOrder: readonly PlayerId[];
  playerNames: Partial<Record<PlayerId, string>>;
  onClose: () => void;
}

export function ZoneCardsModal({
  zone,
  cards,
  playerOrder,
  playerNames,
  onClose,
}: ZoneCardsModalProps) {
  const { theme, t, getRoleText } = useTheme();
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerId | null>(null);

  // Reset bộ lọc mỗi khi đổi khu vực hoặc đóng/mở lại popup
  useEffect(() => {
    setSelectedPlayer(null);
  }, [zone]);

  useEffect(() => {
    if (!zone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zone, onClose]);

  if (!zone || !theme) return null;

  const isGate = zone === "gate";
  const title = isGate ? t("zones.gateTitle") : t("zones.banishedTitle");
  const totalPoints = cards.reduce(
    (sum, card) => sum + ANIMAL_ROLE_SPECS[card.roleId].points,
    0,
  );

  const playerGroups = playerOrder.map((pid) => {
    const owned = cards.filter((c) => c.ownerId === pid);
    const points = owned.reduce(
      (sum, c) => sum + ANIMAL_ROLE_SPECS[c.roleId].points,
      0,
    );
    return {
      playerId: pid,
      name: playerNames[pid] ?? pid.toUpperCase(),
      cards: owned,
      points,
    };
  });

  const hasFilter = selectedPlayer !== null;
  const togglePlayerFilter = (pid: PlayerId) => {
    setSelectedPlayer((prev) => (prev === pid ? null : pid));
  };

  const visibleGroups = hasFilter
    ? playerGroups.filter((g) => g.playerId === selectedPlayer)
    : playerGroups.filter((g) => g.cards.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Danh sách thẻ trong ${title}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: isGate ? theme.palette.accent : "#fb7185",
          color: theme.palette.textPrimary,
        }}
        className="flex h-[min(540px,82dvh)] w-full max-w-lg flex-col border-4 shadow-[6px_6px_0_0_#000] sm:h-[min(600px,82dvh)]"
      >
        {/* Header */}
        <div
          style={{
            borderColor: isGate
              ? `${theme.palette.accent}66`
              : "rgba(251, 113, 133, 0.45)",
          }}
          className="flex shrink-0 items-center justify-between gap-2 border-b-2 bg-black/40 px-3 py-2.5 sm:px-4"
        >
          <div className="min-w-0">
            <h2
              className={`truncate text-xl leading-tight font-bold sm:text-2xl ${
                isGate ? "text-amber-300" : "text-rose-300"
              }`}
            >
              {title} ({cards.length} lá)
            </h2>
            <p className="text-xs text-amber-100/75 sm:text-sm">
              {isGate
                ? `Tổng điểm đã vào cổng: ★${totalPoints} · Bấm tên người chơi để lọc`
                : "Nhóm theo người chơi · Bấm tên người chơi để lọc"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="shrink-0 cursor-pointer border-2 border-white/40 bg-black/50 px-2.5 py-0.5 text-lg leading-none hover:bg-white/15"
          >
            ✕
          </button>
        </div>

        {/* Thanh bộ lọc theo từng người chơi */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/15 bg-black/25 px-3 py-2 sm:px-4">
          <button
            type="button"
            onClick={() => setSelectedPlayer(null)}
            aria-pressed={!hasFilter}
            style={
              !hasFilter
                ? {
                    borderColor: theme.palette.accent,
                    color: theme.palette.accent,
                  }
                : undefined
            }
            className={`cursor-pointer border px-2 py-0.5 text-xs font-bold transition-all sm:text-sm ${
              !hasFilter
                ? "bg-amber-400/15"
                : "border-white/25 bg-black/40 text-amber-100/70 hover:bg-white/10"
            }`}
          >
            Tất cả ({cards.length})
          </button>

          {playerGroups.map((group) => {
            const pColor = getPlayerColor(group.playerId);
            const isSelected = selectedPlayer === group.playerId;
            const isDimmed = hasFilter && !isSelected;

            return (
              <button
                key={group.playerId}
                type="button"
                onClick={() => togglePlayerFilter(group.playerId)}
                aria-pressed={isSelected}
                style={{
                  borderColor: isSelected ? theme.palette.accent : pColor.border,
                  backgroundColor: isSelected ? `${pColor.border}33` : pColor.softBg,
                }}
                className={`flex cursor-pointer items-center gap-1.5 border px-2 py-0.5 text-xs transition-all hover:brightness-115 sm:text-sm ${
                  isSelected
                    ? "ring-1 ring-amber-300"
                    : isDimmed
                      ? "opacity-45 hover:opacity-80"
                      : ""
                }`}
              >
                <span
                  style={{
                    backgroundColor: pColor.badgeBg,
                    color: pColor.badgeText,
                  }}
                  className="border border-black px-1 text-[10px] leading-tight font-bold"
                >
                  {pColor.shortLabel}
                </span>
                <span className="max-w-[90px] truncate font-semibold text-amber-100">
                  {group.name}
                </span>
                <span className="text-amber-200 tabular-nums">
                  · <strong>{group.cards.length}</strong>
                  {isGate ? ` · ★${group.points}` : ""}
                </span>
              </button>
            );
          })}
        </div>

        {/* Danh sách các lá bài được nhóm theo từng người chơi */}
        <div className="flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
          {cards.length === 0 && !hasFilter ? (
            <div className="flex min-h-[140px] items-center justify-center border-2 border-dashed border-white/20 bg-black/25 p-4 text-center text-sm text-amber-100/70 sm:text-base">
              Chưa có linh thú nào trong {title}.
            </div>
          ) : (
            visibleGroups.map((group) => {
              const pColor = getPlayerColor(group.playerId);
              return (
                <div
                  key={group.playerId}
                  style={{ borderColor: `${pColor.border}88` }}
                  className="border-2 bg-black/30"
                >
                  {/* Header nhóm của từng người chơi */}
                  <div
                    style={{
                      backgroundColor: pColor.softBg,
                      borderColor: `${pColor.border}66`,
                    }}
                    className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        style={{
                          backgroundColor: pColor.badgeBg,
                          color: pColor.badgeText,
                        }}
                        className="shrink-0 border border-black px-1.5 py-0.5 text-[11px] leading-none font-bold"
                      >
                        {pColor.shortLabel}
                      </span>
                      <span className="truncate text-sm font-bold text-amber-100 sm:text-base">
                        {group.name}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-xs font-bold text-amber-200 tabular-nums sm:text-sm">
                      <span>{group.cards.length} lá</span>
                      {isGate && (
                        <span className="border border-yellow-300/60 bg-amber-950/75 px-1.5 py-0.5 text-yellow-300">
                          ★{group.points}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Các thú thuộc người chơi này */}
                  {group.cards.length === 0 ? (
                    <div className="px-3 py-3 text-center text-xs text-amber-100/65 sm:text-sm">
                      Chưa có linh thú nào của {group.name} trong {title}.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/10">
                      {group.cards.map((card, idx) => {
                        const spec = ANIMAL_ROLE_SPECS[card.roleId];
                        const roleText = getRoleText(card.roleId);

                        return (
                          <div
                            key={`${card.id}-${idx}`}
                            className="flex items-center justify-between gap-2.5 px-2.5 py-2"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="w-5 shrink-0 text-center text-xs font-bold text-amber-200/60 tabular-nums">
                                #{idx + 1}
                              </span>

                              <AnimalSprite
                                roleId={card.roleId}
                                ownerId={card.ownerId}
                                state="idle"
                                size={42}
                              />

                              <div className="min-w-0">
                                <div className="truncate text-sm font-bold text-amber-100 sm:text-base">
                                  {roleText.name}
                                </div>
                                <div className="text-xs text-amber-200/70">
                                  {roleText.abilityName}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5 text-xs sm:text-sm">
                              <span
                                title="Sức mạnh"
                                className="border border-amber-400/50 bg-black/55 px-1.5 py-0.5 font-bold text-amber-200 tabular-nums"
                              >
                                Sức mạnh {spec.rank}
                              </span>
                              <span
                                title="Điểm vào cổng"
                                className="border border-yellow-300/60 bg-amber-950/70 px-1.5 py-0.5 font-bold text-yellow-300 tabular-nums"
                              >
                                ★{spec.points}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
