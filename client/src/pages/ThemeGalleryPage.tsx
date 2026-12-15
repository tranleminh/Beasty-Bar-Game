import { useState } from "react";
import {
  ANIMAL_ROLE_IDS,
  ANIMAL_ROLE_SPECS,
  NPC_ROLE_IDS,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import {
  AnimalSprite,
  NpcSprite,
  type SpriteState,
} from "../components/AnimalSprite";

export function ThemeGalleryPage({ onBack }: { onBack?: () => void }) {
  const { themeId, setThemeId, availableThemes, theme, isLoading, error } =
    useTheme();
  const [globalState, setGlobalState] = useState<SpriteState>("idle");
  const [previewOwner, setPreviewOwner] = useState<PlayerId>("p1");
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  const triggerSingleAction = (id: string) => {
    setActiveCardId(id);
    window.setTimeout(() => {
      setActiveCardId((prev) => (prev === id ? null : prev));
    }, 900);
  };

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

            {onBack && (
              <button
                onClick={onBack}
                className="cursor-pointer border-2 border-white/40 bg-black/40 px-3 py-1"
              >
                ← Quay lại
              </button>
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

        {/* Danh sách 12 Con Giáp / Thẻ Bài (duyệt theo ANIMAL_ROLE_IDS) */}
        <section className="mt-6">
          <h2 style={{ color: theme.palette.accent }} className="mb-3 text-3xl">
            12 Thẻ Nhân Vật ({ANIMAL_ROLE_IDS.length})
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ANIMAL_ROLE_IDS.map((roleId) => {
              const spec = ANIMAL_ROLE_SPECS[roleId];
              const meta = theme.animals[roleId];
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
                      size={72}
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
                      <h3 className="text-2xl leading-tight">{meta.name}</h3>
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
                          Lặp mỗi lượt
                        </span>
                      )}
                      {spec.requiresTarget && (
                        <span className="border border-cyan-400/60 bg-cyan-500/20 px-1.5 text-cyan-200">
                          Chọn mục tiêu
                        </span>
                      )}
                    </div>

                    <p
                      style={{ color: theme.palette.textMuted }}
                      className="mt-2 text-lg leading-snug"
                    >
                      {meta.abilitySummary}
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
                    <NpcSprite roleId={npcId} state={npcState} size={68} />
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
