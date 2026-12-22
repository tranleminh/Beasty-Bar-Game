import { useState } from "react";
import {
  ALL_PLAYER_IDS,
  ANIMAL_ROLE_IDS,
  ANIMAL_ROLE_SPECS,
  NPC_ROLE_IDS,
  type AnimalRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { getPlayerColor } from "../utils/playerColors";
import {
  AnimalSprite,
  NpcSprite,
  type SpriteState,
} from "../components/AnimalSprite";
import { VFX_IDS } from "../theme/types";
import { VfxSprite } from "../components/VfxSprite";
import { BoardPreview } from "../components/BoardPreview";
import { HandCardPreview } from "../components/HandCardPreview";
import { SpriteLineupPreview } from "../components/SpriteLineupPreview";
import { useSound } from "../audio/SoundContext";
import { SoundBoardPreview } from "../components/SoundBoardPreview";
import { AbilityDescription } from "../components/game/AbilityDescription";
import { HandCard } from "../components/game/HandCard";
import { CardDetailModal } from "../components/game/CardDetailModal";

const CARD_COMPARE_ROLES: readonly AnimalRoleId[] = [
  "12_apex",
  "11_charger",
  "10_predator",
  "02_banisher",
];

export function ThemeGalleryPage({ onBack }: { onBack?: () => void }) {
  const {
    themeId,
    setThemeId,
    availableThemes,
    theme,
    isLoading,
    error,
    t,
    getRoleText,
  } = useTheme();
  const [globalState, setGlobalState] = useState<SpriteState>("idle");
  const [previewOwner, setPreviewOwner] = useState<PlayerId>("p1");
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState<1 | 2 | 3>(2);
  const [showGrid, setShowGrid] = useState(false);
  const [inspectedCard, setInspectedCard] = useState<{
    roleId: AnimalRoleId;
    ownerId?: PlayerId;
  } | null>(null);
  const spriteDisplaySize = (theme?.frameSize ?? 48) * zoomScale;
  const triggerSingleAction = (id: string) => {
    setActiveCardId(id);
    window.setTimeout(() => {
      setActiveCardId((prev) => (prev === id ? null : prev));
    }, 900);
  };
  const { muted, toggleMute } = useSound();

  if (error) {
    return (
      <div className="p-6 text-center text-2xl text-red-400">
        Lỗi tải Theme: {error}
      </div>
    );
  }

  if (isLoading || !theme) {
    return (
      <div className="p-6 text-center text-2xl text-amber-200">
        Đang tải cấu hình theme...
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: theme.palette.boardBg,
        color: theme.palette.textPrimary,
      }}
      className="min-h-dvh p-4 md:p-6 transition-colors duration-200"
    >
      <div className="mx-auto max-w-6xl">
        {/* Thanh điều khiển Theme */}
        <header
          style={{
            backgroundColor: theme.palette.panelBg,
            borderColor: theme.palette.boardBorder,
          }}
          className="flex flex-wrap items-center justify-between gap-4 border-4 p-4 shadow-[6px_6px_0_0_#000]"
        >
          <div>
            <h1
              style={{ color: theme.palette.accent }}
              className="text-4xl leading-none"
            >
              {theme.name}
            </h1>
            <p
              style={{ color: theme.palette.textMuted }}
              className="mt-1 text-xl"
            >
              {theme.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-lg">
            {/* Đổi Theme tức thì */}
            <div className="flex border-2 border-black bg-black/40 p-1">
              {availableThemes.map((id) => (
                <button
                  key={id}
                  onClick={() => setThemeId(id)}
                  style={
                    themeId === id
                      ? {
                          backgroundColor: theme.palette.accent,
                          color: "#000",
                        }
                      : undefined
                  }
                  className="cursor-pointer px-3 py-1 transition-colors"
                >
                  {id}
                </button>
              ))}
            </div>

            {/* Đổi trạng thái idle / action */}
            <button
              onClick={() =>
                setGlobalState((s) => (s === "idle" ? "action" : "idle"))
              }
              style={{ borderColor: theme.palette.boardBorder }}
              className="cursor-pointer border-2 bg-black/40 px-3 py-1"
            >
              State: <strong>{globalState}</strong>
            </button>

            {/* Đổi màu phe P1 / P2 */}
            <button
              onClick={() => setPreviewOwner((o) => (o === "p1" ? "p2" : "p1"))}
              style={{
                borderColor:
                  previewOwner === "p1"
                    ? theme.palette.p1Color
                    : theme.palette.p2Color,
              }}
              className="cursor-pointer border-2 bg-black/40 px-3 py-1"
            >
              Phe: <strong>{previewOwner.toUpperCase()}</strong>
            </button>

            {/* Zoom chuẩn bội số nguyên 48px / 96px / 144px */}
            <button
              onClick={() =>
                setZoomScale((z) => (z === 3 ? 1 : ((z + 1) as 1 | 2 | 3)))
              }
              style={{ borderColor: theme.palette.boardBorder }}
              className="cursor-pointer border-2 bg-black/40 px-3 py-1"
            >
              Zoom:{" "}
              <strong>
                {zoomScale}x ({spriteDisplaySize}px)
              </strong>
            </button>

            {/* Bật/tắt lưới kiểm tra lệch tâm */}
            <button
              onClick={() => setShowGrid((g) => !g)}
              style={{
                borderColor: showGrid ? "#22d3ee" : theme.palette.boardBorder,
              }}
              className="cursor-pointer border-2 bg-black/40 px-3 py-1"
            >
              Lưới tâm: <strong>{showGrid ? "BẬT" : "TẮT"}</strong>
            </button>

            {/*Bật/tắt âm thanh*/}
            <button
              onClick={toggleMute}
              style={{ borderColor: muted ? "#f43f5e" : theme.palette.accent }}
              className="cursor-pointer border-2 bg-black/40 px-3 py-1"
            >
              Âm thanh: <strong>{muted ? "TẮT" : "BẬT"}</strong>
            </button>

            {onBack && (
              <button
                onClick={onBack}
                className="cursor-pointer border-2 border-white/40 bg-black/40 px-3 py-1"
              >
                ← Quay lại
              </button>
            )}
            {/* Danh sách 4 Hiệu Ứng Pixel (VFX) */}
            {theme.vfx && (
              <section className="mt-8 pb-8">
                <h2
                  style={{ color: theme.palette.accent }}
                  className="mb-3 text-3xl"
                >
                  4 Hiệu Ứng Pixel — VFX ({VFX_IDS.length})
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {VFX_IDS.map((vfxId) => {
                    const meta = theme.vfx?.[vfxId];
                    if (!meta) return null;
                    return (
                      <div
                        key={vfxId}
                        style={{
                          backgroundColor: theme.palette.panelBg,
                          borderColor: theme.palette.boardBorder,
                        }}
                        className="flex items-center gap-3 border-2 p-3 shadow-[4px_4px_0_0_#000]"
                      >
                        <VfxSprite
                          vfxId={vfxId}
                          size={Math.min(spriteDisplaySize, 96)}
                        />
                        <div className="flex-1 text-left">
                          <h3 className="text-xl leading-tight">{meta.name}</h3>
                          <span className="inline-block border border-white/25 bg-black/40 px-1.5 text-xs">
                            {vfxId}
                          </span>
                          <p
                            style={{ color: theme.palette.textMuted }}
                            className="mt-1 text-base leading-snug"
                          >
                            {meta.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        </header>

        {/* Kiểm tra tên 3 khu vực từ theme.json */}
        <section className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              ["Đầu hàng (Gate)", theme.zones.gate],
              ["Sân khấu (Queue)", theme.zones.queue],
              ["Bị loại (Banished)", theme.zones.banished],
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              style={{
                backgroundColor: theme.palette.panelBg,
                borderColor: theme.palette.boardBorder,
              }}
              className="border-2 px-4 py-2 text-center shadow-[4px_4px_0_0_#000]"
            >
              <div
                style={{ color: theme.palette.textMuted }}
                className="text-base"
              >
                {label}
              </div>
              <div className="text-2xl">{value}</div>
            </div>
          ))}
        </section>

        {/* Sân khấu bàn chơi (BoardPreview) */}
        <BoardPreview state={globalState} />

        {/* Xem trước HandCard mới (Ticket 8.3) */}
        <HandCardPreview />

        {/* Lưới đối chiếu 4×4 lá bài Pre-baked (Thìn, Sửu, Dần, Dậu × P1–P4) */}
        <section
          style={{
            backgroundColor: theme.palette.panelBg,
            borderColor: theme.palette.boardBorder,
          }}
          className="mt-6 border-2 p-4 shadow-[4px_4px_0_0_#000]"
        >
          <div className="mb-3">
            <h2
              style={{ color: theme.palette.accent }}
              className="text-3xl leading-none"
            >
              Lưới Đối Chiếu 4×4 — Lá Bài Pre-baked (Thìn · Sửu · Dần · Dậu × P1–P4)
            </h2>
            <p
              style={{ color: theme.palette.textMuted }}
              className="mt-1 text-base"
            >
              So trực tiếp độ đồng đều màu nền, độ bo góc, khung vàng và chữ/icon
              giữa 4 loài (mode: <strong>{theme.cardArtMode ?? "full-baked"}</strong>
              ). Bấm nút <strong>?</strong> trên từng lá để kiểm tra popup & vùng chạm.
            </p>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[680px]">
              {/* Tiêu đề 4 cột phe P1..P4 */}
              <div className="mb-2 grid grid-cols-[128px_repeat(4,minmax(0,1fr))] items-center gap-3">
                <div className="text-sm text-amber-200/70">Loài \ Phe</div>
                {ALL_PLAYER_IDS.map((pid) => {
                  const pColor = getPlayerColor(pid);
                  return (
                    <div key={pid} className="flex justify-center">
                      <span
                        style={{
                          backgroundColor: pColor.badgeBg,
                          color: pColor.badgeText,
                        }}
                        className="border border-black px-3 py-0.5 text-sm font-bold"
                      >
                        {pColor.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* 4 hàng loài × 4 cột phe (cùng kích thước tuyệt đối) */}
              <div className="flex flex-col gap-3">
                {CARD_COMPARE_ROLES.map((roleId) => {
                  const spec = ANIMAL_ROLE_SPECS[roleId];
                  const roleText = getRoleText(roleId);
                  return (
                    <div
                      key={roleId}
                      className="grid grid-cols-[128px_repeat(4,minmax(0,1fr))] items-center gap-3 border border-white/10 bg-black/25 p-2"
                    >
                      <div className="px-1 leading-tight">
                        <div className="text-xl font-bold text-amber-200">
                          {roleText.shortName}
                        </div>
                        <div className="text-sm opacity-75">
                          #{spec.rank} · ★{spec.points}
                        </div>
                        <div className="mt-0.5 text-xs opacity-55">
                          {roleId}
                        </div>
                      </div>

                      {ALL_PLAYER_IDS.map((pid) => (
                        <div key={pid} className="flex justify-center">
                          <div className="aspect-[3/4] h-[216px] w-auto">
                            <HandCard
                              card={{
                                id: `grid-4x4-${pid}-${roleId}`,
                                ownerId: pid,
                                roleId,
                                playedOnTurn: null,
                              }}
                              spriteSize={92}
                              compact={false}
                              onInspect={(rid, oid) =>
                                setInspectedCard({ roleId: rid, ownerId: oid })
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Hàng phụ đối chiếu màu phe Thìn: sprite idle 32-bit P1–P4 */}
          <div className="mt-4 border-t border-white/15 pt-3">
            <div className="mb-2 text-lg text-amber-200">
              Đối chiếu nhanh Sprite <code>idle</code> 32-bit của Thìn (180×240, P1–P4)
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {ALL_PLAYER_IDS.map((pid) => {
                const pColor = getPlayerColor(pid);
                return (
                  <div
                    key={pid}
                    style={{ borderColor: `${pColor.border}aa` }}
                    className="flex flex-col items-center gap-1 border bg-black/30 p-2"
                  >
                    <span
                      style={{
                        backgroundColor: pColor.badgeBg,
                        color: pColor.badgeText,
                      }}
                      className="border border-black px-2 py-0.5 text-xs font-bold"
                    >
                      {pColor.shortLabel}
                    </span>
                    <div className="flex h-[180px] items-end justify-center">
                      <AnimalSprite
                        roleId="12_apex"
                        ownerId={pid}
                        clip="idle"
                        size={135}
                        showGrid={showGrid}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <CardDetailModal
          roleId={inspectedCard?.roleId ?? null}
          ownerId={inspectedCard?.ownerId}
          onClose={() => setInspectedCard(null)}
        />

        {/* Xem trước đội hình Sprite 32-bit (Epic 9) */}
        <SpriteLineupPreview />

        {/* Preview âm thanh */}
        <SoundBoardPreview />

        {/* Danh sách 12 Thẻ Nhân Vật (duyệt theo ANIMAL_ROLE_IDS) */}
        <section className="mt-6">
          <h2 style={{ color: theme.palette.accent }} className="mb-3 text-3xl">
            12 Thẻ Nhân Vật ({ANIMAL_ROLE_IDS.length})
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ANIMAL_ROLE_IDS.map((roleId) => {
              const spec = ANIMAL_ROLE_SPECS[roleId];
              const roleText = getRoleText(roleId);
              const cardState: SpriteState =
                activeCardId === roleId ? "action" : globalState;

              return (
                <div
                  key={roleId}
                  style={{
                    backgroundColor: theme.palette.panelBg,
                    borderColor: theme.palette.boardBorder,
                  }}
                  className="flex gap-4 border-2 p-3 shadow-[4px_4px_0_0_#000]"
                >
                  <div className="flex flex-col items-center gap-2">
                    <AnimalSprite
                      roleId={roleId}
                      state={cardState}
                      ownerId={previewOwner}
                      size={spriteDisplaySize}
                      showGrid={showGrid}
                    />
                    <button
                      onClick={() => triggerSingleAction(roleId)}
                      className="cursor-pointer border border-white/30 bg-black/50 px-2 py-0.5 text-sm hover:bg-white/10"
                    >
                      Test chiêu
                    </button>
                  </div>

                  <div className="flex-1 text-left">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-2xl leading-tight">{roleText.name}</h3>
                      <span
                        style={{ color: theme.palette.accent }}
                        className="text-lg"
                      >
                        ★ {spec.points}đ
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap gap-1 text-sm">
                      <span className="border border-white/25 bg-black/40 px-1.5">
                        {roleId}
                      </span>
                      {spec.isRecurring && (
                        <span className="border border-amber-400/60 bg-amber-500/20 px-1.5 text-amber-200">
                          {t("ui.timingRecurring")}
                        </span>
                      )}
                      {spec.requiresTarget && (
                        <span className="border border-cyan-400/60 bg-cyan-500/20 px-1.5 text-cyan-200">
                          {t("ui.requiresTargetTag")}
                        </span>
                      )}
                    </div>

                    <p
                      style={{ color: theme.palette.textMuted }}
                      className="mt-2 text-lg leading-snug"
                    >
                      <AbilityDescription
                        abilityName={roleText.abilityName}
                        description={roleText.shortDesc}
                      />
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Danh sách 3 NPC (duyệt theo NPC_ROLE_IDS) */}
        <section className="mt-8 pb-6">
          <h2 style={{ color: theme.palette.accent }} className="mb-3 text-3xl">
            3 NPC Sân Khấu ({NPC_ROLE_IDS.length})
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {NPC_ROLE_IDS.map((npcId) => {
              const meta = theme.npcs[npcId];
              const npcState: SpriteState =
                activeCardId === npcId ? "action" : globalState;

              return (
                <div
                  key={npcId}
                  style={{
                    backgroundColor: theme.palette.panelBg,
                    borderColor: theme.palette.boardBorder,
                  }}
                  className="flex items-center gap-4 border-2 p-3 shadow-[4px_4px_0_0_#000]"
                >
                  <div className="flex flex-col items-center gap-2">
                    <NpcSprite
                      roleId={npcId}
                      state={npcState}
                      size={spriteDisplaySize}
                      showGrid={showGrid}
                    />
                    <button
                      onClick={() => triggerSingleAction(npcId)}
                      className="cursor-pointer border border-white/30 bg-black/50 px-2 py-0.5 text-sm hover:bg-white/10"
                    >
                      Test NPC
                    </button>
                  </div>

                  <div className="flex-1 text-left">
                    <h3 className="text-2xl leading-tight">{meta.name}</h3>
                    <span className="inline-block border border-white/25 bg-black/40 px-1.5 text-sm">
                      {npcId}
                    </span>
                    <p
                      style={{ color: theme.palette.textMuted }}
                      className="mt-1 text-lg leading-snug"
                    >
                      {meta.roleDescription}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
