import { useCallback, useState } from "react";
import {
  ALL_PLAYER_IDS,
  ANIMAL_ROLE_IDS,
  type AnimalRoleId,
  type CardInstance,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { getPlayerColor } from "../utils/playerColors";
import { CardDetailModal } from "./game/CardDetailModal";
import { HandCard } from "./game/HandCard";

const SAMPLE_FOUR_ROLES: AnimalRoleId[] = [
  "12_apex",
  "10_predator",
  "04_swarm",
  "03_jumper",
];

function makePreviewCard(roleId: AnimalRoleId, ownerId: PlayerId): CardInstance {
  return {
    id: `preview-${ownerId}-${roleId}`,
    ownerId,
    roleId,
    playedOnTurn: null,
  };
}

function ArtStatusBadge({ isFullArt }: { isFullArt: boolean }) {
  return (
    <span
      className={`mt-1.5 inline-block border px-1.5 py-0.5 text-[10px] leading-none font-bold uppercase tracking-wide ${
        isFullArt
          ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-300"
          : "border-stone-500/70 bg-stone-900/75 text-stone-300"
      }`}
    >
      {isFullArt ? "Full Art" : "Fallback"}
    </span>
  );
}

export function HandCardPreview() {
  const { theme, getCardArtUrl } = useTheme();
  const [viewMode, setViewMode] = useState<"four" | "all">("four");
  const [ownerId, setOwnerId] = useState<PlayerId>("p1");
  const [allSelected, setAllSelected] = useState(false);
  const [mobileFrame, setMobileFrame] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [artStatusMap, setArtStatusMap] = useState<Record<string, boolean>>({});
  const [inspected, setInspected] = useState<{
    roleId: AnimalRoleId;
    ownerId?: PlayerId;
  } | null>(null);

  const handleArtStatusChange = useCallback(
    (cardId: string, isFullArt: boolean) => {
      setArtStatusMap((prev) =>
        prev[cardId] === isFullArt ? prev : { ...prev, [cardId]: isFullArt },
      );
    },
    [],
  );

  if (!theme) return null;

  const roles = viewMode === "four" ? SAMPLE_FOUR_ROLES : ANIMAL_ROLE_IDS;

  return (
    <section
      style={{
        backgroundColor: theme.palette.panelBg,
        borderColor: theme.palette.boardBorder,
      }}
      className="mt-6 border-2 p-4 shadow-[4px_4px_0_0_#000]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            style={{ color: theme.palette.accent }}
            className="text-3xl leading-none"
          >
            Xem Trước HandCard (Ticket 8.3)
          </h2>
          <p
            style={{ color: theme.palette.textMuted }}
            className="mt-1 text-base"
          >
            Ưu tiên ảnh Full Card pre-baked theo phe (P1–P4) & loài; tự fallback
            về khung CSS skeleton nếu chưa có file ảnh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base">
          {/* Chế độ 4 lá / 12 lá */}
          <div className="flex border border-amber-400/50 bg-black/45 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("four")}
              className={`cursor-pointer px-2.5 py-0.5 font-bold ${
                viewMode === "four"
                  ? "bg-amber-400 text-black"
                  : "text-amber-100/80 hover:bg-white/10"
              }`}
            >
              4 lá mẫu
            </button>
            <button
              type="button"
              onClick={() => setViewMode("all")}
              className={`cursor-pointer px-2.5 py-0.5 font-bold ${
                viewMode === "all"
                  ? "bg-amber-400 text-black"
                  : "text-amber-100/80 hover:bg-white/10"
              }`}
            >
              Đủ 12 lá
            </button>
          </div>

          {/* Chuyển màu phe P1..P4 */}
          <div className="flex border border-white/25 bg-black/45 p-0.5">
            {ALL_PLAYER_IDS.map((pid) => {
              const pColor = getPlayerColor(pid);
              const active = ownerId === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setOwnerId(pid)}
                  style={
                    active
                      ? {
                          backgroundColor: pColor.badgeBg,
                          color: pColor.badgeText,
                        }
                      : undefined
                  }
                  className={`cursor-pointer px-2 py-0.5 font-bold ${
                    active ? "" : "text-amber-100/75 hover:bg-white/10"
                  }`}
                >
                  {pColor.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Bật/tắt trạng thái selected */}
          <button
            type="button"
            onClick={() => setAllSelected((v) => !v)}
            className={`cursor-pointer border px-2.5 py-0.5 font-bold ${
              allSelected
                ? "border-yellow-300 bg-yellow-400/25 text-yellow-200"
                : "border-white/30 bg-black/45 text-amber-100/80 hover:bg-white/10"
            }`}
          >
            Selected: <strong>{allSelected ? "BẬT" : "TẮT"}</strong>
          </button>

          {/* Bật/tắt khung mô phỏng Mobile 375px */}
          <button
            type="button"
            onClick={() => setMobileFrame((v) => !v)}
            className={`cursor-pointer border px-2.5 py-0.5 font-bold ${
              mobileFrame
                ? "border-cyan-300 bg-cyan-500/25 text-cyan-200"
                : "border-white/30 bg-black/45 text-amber-100/80 hover:bg-white/10"
            }`}
          >
            Mobile 375px: <strong>{mobileFrame ? "BẬT" : "TẮT"}</strong>
          </button>
        </div>
      </div>

      {/* Khu vực render thẻ bài */}
      <div className="mt-4 flex justify-center overflow-x-auto border border-white/15 bg-black/30 p-3 sm:p-5">
        {mobileFrame ? (
          <div className="w-[375px] shrink-0 border-4 border-stone-600 bg-[#290707] px-2 py-3 shadow-[0_0_0_2px_#000]">
            <div className="mb-2 text-center text-xs text-cyan-200">
              Mô phỏng iPhone SE (375px) — Chế độ Symbol Compact
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {roles.map((roleId) => {
                const card = makePreviewCard(roleId, ownerId);
                const isSelected = allSelected || selectedCardId === card.id;
                const isFullArt =
                  artStatusMap[card.id] ??
                  Boolean(getCardArtUrl(roleId, ownerId));
                return (
                  <div key={card.id} className="flex flex-col items-center">
                    <div className="flex h-[120px] w-full items-end justify-center">
                      <div className="aspect-[3/4] max-h-full w-full max-w-full">
                        <HandCard
                          card={card}
                          spriteSize={48}
                          compact
                          selected={isSelected}
                          onSelect={(c) =>
                            setSelectedCardId((prev) =>
                              prev === c.id ? null : c.id,
                            )
                          }
                          onInspect={(rid, oid) =>
                            setInspected({ roleId: rid, ownerId: oid })
                          }
                          onArtStatusChange={handleArtStatusChange}
                        />
                      </div>
                    </div>
                    <ArtStatusBadge isFullArt={isFullArt} />
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid w-full max-w-[760px] grid-cols-2 justify-items-center gap-3 pt-2 sm:grid-cols-4">
            {roles.map((roleId) => {
              const card = makePreviewCard(roleId, ownerId);
              const isSelected = allSelected || selectedCardId === card.id;
              const isFullArt =
                artStatusMap[card.id] ??
                Boolean(getCardArtUrl(roleId, ownerId));
              return (
                <div key={card.id} className="flex flex-col items-center">
                  <div className="aspect-[3/4] h-[234px] max-w-full">
                    <HandCard
                      card={card}
                      spriteSize={92}
                      compact={false}
                      selected={isSelected}
                      onSelect={(c) =>
                        setSelectedCardId((prev) =>
                          prev === c.id ? null : c.id,
                        )
                      }
                      onInspect={(rid, oid) =>
                        setInspected({ roleId: rid, ownerId: oid })
                      }
                      onArtStatusChange={handleArtStatusChange}
                    />
                  </div>
                  <ArtStatusBadge isFullArt={isFullArt} />
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CardDetailModal
        roleId={inspected?.roleId ?? null}
        ownerId={inspected?.ownerId}
        onClose={() => setInspected(null)}
      />
    </section>
  );
}
