import { useState } from "react";
import {
  ALL_PLAYER_IDS,
  ANIMAL_ROLE_IDS,
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import type { SpriteAnimClip } from "../theme/types";
import { getPlayerColor } from "../utils/playerColors";
import { AnimalSprite } from "./AnimalSprite";

const DEFAULT_LINEUP: AnimalRoleId[] = [
  "12_apex",
  "02_banisher",
  "11_charger",
  "04_swarm",
  "01_disruptor",
];

const PREVIEW_CLIP_OPTIONS: Array<{
  id: SpriteAnimClip;
  label: string;
  dashVfx?: boolean;
}> = [
  { id: "idle", label: "idle" },
  { id: "move", label: "move" },
  { id: "dash", label: "dash + VFX hoa đào", dashVfx: true },
  { id: "flee", label: "flee" },
  { id: "roar_front", label: "roar_front" },
  { id: "roar_rear", label: "roar_rear" },
  { id: "blocked", label: "blocked" },
  { id: "block", label: "block" },
  { id: "jump", label: "jump" },
  { id: "copy", label: "copy" },
  { id: "crow", label: "crow" },
];

export function SpriteLineupPreview() {
  const { theme, t, getRoleText, resolveSpriteClip } = useTheme();
  const [lineup, setLineup] = useState<AnimalRoleId[]>(DEFAULT_LINEUP);
  const [activeClip, setActiveClip] = useState<SpriteAnimClip>("idle");
  const [replayNonce, setReplayNonce] = useState(0);
  const [ownerId, setOwnerId] = useState<PlayerId>("p1");
  const [targetHighlight, setTargetHighlight] = useState(false);
  const [showRuler, setShowRuler] = useState(true);
  const [mobileFrame, setMobileFrame] = useState(false);
  const [stageReversed, setStageReversed] = useState(false);

  if (!theme) return null;

  const spriteWidth = mobileFrame ? 62 : 180;
  const slotHeight = Math.round((spriteWidth * 4) / 3);
  const playerColor = getPlayerColor(ownerId);
  const clipOption = PREVIEW_CLIP_OPTIONS.find((c) => c.id === activeClip);
  const slotNumbers = stageReversed ? [1, 2, 3, 4, 5] : [5, 4, 3, 2, 1];

  const updateSlot = (idx: number, nextRole: AnimalRoleId) => {
    setLineup((prev) => prev.map((r, i) => (i === idx ? nextRole : r)));
  };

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
            Xem Trước Đội Hình Sprite 32-bit (Epic 9)
          </h2>
          <p
            style={{ color: theme.palette.textMuted }}
            className="mt-1 text-base"
          >
            Kiểm tra đa animation clip, VFX dash hoa đào, tỷ lệ 5 ô trên cùng 1
            đường sàn và chế độ Đảo Cổng (Hợi).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base">
          {/* P1..P4 */}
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

          {/* Đảo Cổng (Hợi) */}
          <button
            type="button"
            onClick={() => setStageReversed((v) => !v)}
            className={`cursor-pointer border px-2.5 py-0.5 font-bold ${
              stageReversed
                ? "border-pink-300 bg-pink-500/25 text-pink-200"
                : "border-white/30 bg-black/45 text-amber-100/80 hover:bg-white/10"
            }`}
          >
            Đảo Cổng (Hợi): <strong>{stageReversed ? "BẬT" : "TẮT"}</strong>
          </button>

          {/* Target Highlight */}
          <button
            type="button"
            onClick={() => setTargetHighlight((v) => !v)}
            className={`cursor-pointer border px-2.5 py-0.5 font-bold ${
              targetHighlight
                ? "border-cyan-300 bg-cyan-500/25 text-cyan-200"
                : "border-white/30 bg-black/45 text-amber-100/80 hover:bg-white/10"
            }`}
          >
            Mục tiêu: <strong>{targetHighlight ? "BẬT" : "TẮT"}</strong>
          </button>

          {/* Scale Ruler */}
          <button
            type="button"
            onClick={() => setShowRuler((v) => !v)}
            className={`cursor-pointer border px-2.5 py-0.5 font-bold ${
              showRuler
                ? "border-amber-300 bg-amber-500/25 text-amber-200"
                : "border-white/30 bg-black/45 text-amber-100/80 hover:bg-white/10"
            }`}
          >
            Thước: <strong>{showRuler ? "BẬT" : "TẮT"}</strong>
          </button>

          {/* Mobile 375px */}
          <button
            type="button"
            onClick={() => setMobileFrame((v) => !v)}
            className={`cursor-pointer border px-2.5 py-0.5 font-bold ${
              mobileFrame
                ? "border-emerald-300 bg-emerald-500/25 text-emerald-200"
                : "border-white/30 bg-black/45 text-amber-100/80 hover:bg-white/10"
            }`}
          >
            Mobile 375px: <strong>{mobileFrame ? "BẬT" : "TẮT"}</strong>
          </button>
        </div>
      </div>

      {/* Bộ chọn Clip trực tiếp + nút Phát lại (Replay) */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border border-white/15 bg-black/35 p-2">
        <span className="mr-1 text-xs font-bold text-amber-200/80 uppercase">
          Clip:
        </span>
        {PREVIEW_CLIP_OPTIONS.map((opt) => {
          const active = activeClip === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setActiveClip(opt.id);
                setReplayNonce((n) => n + 1);
              }}
              className={`cursor-pointer border px-2 py-0.5 text-xs font-bold transition-colors sm:text-sm ${
                active
                  ? "border-amber-300 bg-amber-400 text-black"
                  : "border-white/25 bg-black/50 text-amber-100/85 hover:bg-white/10"
              }`}
            >
              {opt.label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setReplayNonce((n) => n + 1)}
          className="ml-auto cursor-pointer border border-cyan-300/70 bg-cyan-950/60 px-2.5 py-0.5 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 sm:text-sm"
        >
          ↻ Phát lại
        </button>
      </div>

      {/* Sân khấu đội hình 5 ô chung đường sàn */}
      <div className="mt-4 flex justify-center overflow-x-auto border border-white/15 bg-black/35 p-3 sm:p-5">
        <div
          className={`shrink-0 ${
            mobileFrame
              ? "w-[375px] border-4 border-stone-600 bg-[#290707] px-1.5 py-4 shadow-[0_0_0_2px_#000]"
              : "w-full max-w-[1080px] px-2 py-4"
          }`}
        >
          {/* Thanh hướng Cổng ↔ Hạ Giới (đảo trực tiếp khi bật Đảo Cổng Hợi) */}
          <div className="mb-2 flex items-center justify-between text-xs font-bold sm:text-sm">
            {stageReversed ? (
              <>
                <span className="border border-amber-300/60 bg-amber-950/50 px-2 py-0.5 text-amber-300">
                  ← {t("zones.gateTitle")} (#1)
                </span>
                <span className="text-amber-200/80">← ← ← ←</span>
                <span className="border border-rose-400/60 bg-rose-950/50 px-2 py-0.5 text-rose-300">
                  {t("zones.banishedTitle")} (#5) →
                </span>
              </>
            ) : (
              <>
                <span className="border border-rose-400/60 bg-rose-950/50 px-2 py-0.5 text-rose-300">
                  ← {t("zones.banishedTitle")} (#5)
                </span>
                <span className="text-amber-200/80">→ → → →</span>
                <span className="border border-amber-300/60 bg-amber-950/50 px-2 py-0.5 text-amber-300">
                  {t("zones.gateTitle")} (#1) →
                </span>
              </>
            )}
          </div>

          {mobileFrame && (
            <div className="mb-2 text-center text-xs text-emerald-200">
              Mô phỏng iPhone SE (375px) — Ô 62×83 (tỷ lệ 3:4)
            </div>
          )}

          <div
            style={{ height: slotHeight + 18 }}
            className="relative grid grid-cols-5 items-end justify-items-center gap-0.5 sm:gap-3"
          >
            {/* Thước đo tỷ lệ chiều cao (100% / 66% / 33%) */}
            {showRuler && (
              <div
                aria-hidden="true"
                style={{ height: slotHeight }}
                className="pointer-events-none absolute inset-x-0 bottom-0 z-0"
              >
                {[
                  { label: `100% (${slotHeight}px)`, bottom: "100%" },
                  { label: `66% (${Math.round(slotHeight * 0.6667)}px)`, bottom: "66.67%" },
                  { label: `33% (${Math.round(slotHeight * 0.3333)}px)`, bottom: "33.33%" },
                ].map((mark) => (
                  <div
                    key={mark.label}
                    style={{ bottom: mark.bottom }}
                    className="absolute inset-x-0 flex items-center border-t border-dashed border-cyan-300/45"
                  >
                    <span className="-mt-4 bg-black/75 px-1 text-[10px] leading-none font-bold text-cyan-200">
                      {mark.label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Đường sàn chung */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-0.5 bg-amber-400/80"
            />

            {lineup.map((roleId, idx) => {
              const spec = ANIMAL_ROLE_SPECS[roleId];
              const resolved = resolveSpriteClip(roleId, ownerId, activeClip);
              const isFrameless =
                resolved.variant === "portrait-32bit" &&
                resolved.isPlayerColored;
              const isFleeFlip = activeClip === "flee";

              return (
                <div
                  key={idx}
                  style={{ width: spriteWidth + 4, height: slotHeight }}
                  className={`relative z-10 flex aspect-[3/4] items-end justify-center ${
                    targetHighlight ? "ring-2 ring-cyan-300" : ""
                  }`}
                >
                  {targetHighlight && (
                    <span className="pointer-events-none absolute -top-5 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap border border-black bg-cyan-300 px-1 text-[10px] leading-tight font-bold text-black">
                      CHỌN
                    </span>
                  )}

                  {isFrameless && (
                    <>
                      <span
                        style={{
                          backgroundColor: playerColor.badgeBg,
                          borderColor: "#F5C451",
                          color: playerColor.badgeText,
                        }}
                        className="pointer-events-none absolute top-0 left-0 z-20 border px-1 text-[11px] leading-none font-bold"
                      >
                        {spec.rank}
                      </span>
                      {spec.timing === "recurring" && (
                        <span className="pointer-events-none absolute top-0 right-0 z-20 inline-flex h-4 min-w-[16px] items-center justify-center border border-black bg-amber-300 text-[10px] leading-none font-bold text-black">
                          ↻
                        </span>
                      )}
                    </>
                  )}

                  <AnimalSprite
                    roleId={roleId}
                    ownerId={ownerId}
                    clip={activeClip}
                    replayNonce={replayNonce}
                    dashVfx={Boolean(clipOption?.dashVfx)}
                    flipX={stageReversed !== isFleeFlip}
                    size={spriteWidth}
                    showGrid={showRuler}
                  />
                </div>
              );
            })}
          </div>

          {/* Nhãn ô #5..#1 (hoặc #1..#5 khi đảo cổng) + bộ chọn đổi từng ô + nhãn clip */}
          <div className="mt-2 grid grid-cols-5 gap-1.5 sm:gap-3">
            {lineup.map((roleId, idx) => {
              const resolved = resolveSpriteClip(roleId, ownerId, activeClip);
              const badgeLabel =
                resolved.resolvedClip !== null
                  ? `32b·${resolved.resolvedClip}`
                  : resolved.url
                    ? "Legacy"
                    : "Temp";
              const slotNum = slotNumbers[idx];

              return (
                <div key={idx} className="flex flex-col items-center gap-1">
                  <span
                    className={`border px-1.5 py-0.5 text-[10px] leading-none font-bold ${
                      slotNum === 5
                        ? "border-rose-400/70 bg-rose-950/60 text-rose-300"
                        : slotNum <= 2
                          ? "border-amber-300/70 bg-amber-950/60 text-amber-300"
                          : "border-white/25 bg-black/50 text-amber-100"
                    }`}
                  >
                    #{slotNum}
                  </span>
                  <select
                    aria-label={`Chọn linh thú ô ${idx + 1}`}
                    value={roleId}
                    onChange={(e) =>
                      updateSlot(idx, e.target.value as AnimalRoleId)
                    }
                    className="w-full cursor-pointer border border-amber-400/45 bg-black/70 px-1 py-0.5 text-[11px] text-amber-100 sm:text-xs"
                  >
                    {ANIMAL_ROLE_IDS.map((rid) => (
                      <option key={rid} value={rid}>
                        {ANIMAL_ROLE_SPECS[rid].rank} ·{" "}
                        {getRoleText(rid).shortName}
                      </option>
                    ))}
                  </select>
                  <span
                    className={`max-w-full truncate border px-1.5 py-0.5 text-[10px] leading-none font-bold ${
                      resolved.resolvedClip !== null
                        ? "border-emerald-400/70 bg-emerald-950/75 text-emerald-300"
                        : "border-stone-500/70 bg-stone-900/75 text-stone-300"
                    }`}
                  >
                    {badgeLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
