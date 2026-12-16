import { useEffect, useState } from "react";
import { useTheme } from "../theme/ThemeContext";
import { AnimalSprite, NpcSprite, type SpriteState } from "./AnimalSprite";

function useAssetUrl(relPath?: string): string | null {
  const { theme } = useTheme();
  const [validUrl, setValidUrl] = useState<string | null>(null);

  const candidate =
    theme && theme.spriteMode === "spritesheet" && relPath
      ? `/themes/${theme.id}/${relPath}`
      : null;

  useEffect(() => {
    if (!candidate) {
      setValidUrl(null);
      return;
    }
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setValidUrl(candidate);
    };
    img.onerror = () => {
      if (active) setValidUrl(null);
    };
    img.src = candidate;
    return () => {
      active = false;
    };
  }, [candidate]);

  return validUrl;
}

export function BoardPreview({ state }: { state: SpriteState }) {
  const { theme, t } = useTheme();

  const gateUrl = useAssetUrl(theme?.boardAssets?.gate);
  const queuePathUrl = useAssetUrl(theme?.boardAssets?.queuePath);
  const banishedUrl = useAssetUrl(theme?.boardAssets?.banished);
  const cardBackUrl = useAssetUrl(theme?.boardAssets?.cardBack);

  if (!theme) return null;

  const gateTitle = t("zones.gateTitle");
  const queueTitle = t("zones.queueTitle");
  const banishedTitle = t("zones.banishedTitle");

  return (
    <section className="mt-8 pb-4">
      <h2 style={{ color: theme.palette.accent }} className="mb-3 text-3xl">
        Nền Bàn Chơi &amp; Lưng Lá Bài
      </h2>

      {/* 1. Ghép thử sân khấu thực tế: Khu Bị Loại + 5 ô Hàng Chờ + Cổng Ghi Điểm */}
      <div
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
        }}
        className="border-4 p-4 shadow-[6px_6px_0_0_#000]"
      >
        <div
          style={{ color: theme.palette.textMuted }}
          className="mb-3 flex flex-wrap items-center justify-between gap-2 text-lg"
        >
          <span>
            Xem trước sân khấu ghép thật (hướng chạy: Trái → Phải vào{" "}
            <strong>{gateTitle}</strong>)
          </span>
          <span className="text-base opacity-80">
            Kiểm tra độ nổi của nhân vật trên nền hàng chờ
          </span>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="mx-auto flex min-w-[740px] items-end justify-between gap-2 rounded border-2 border-black/60 bg-black/35 px-3 py-4">
            {/* Cuối hàng (Trái): Khu bị loại + NPC giữ cửa sau */}
            <div className="flex w-[160px] shrink-0 flex-col items-center">
              <div className="mb-1 text-base text-rose-300">
                {banishedTitle}
              </div>
              <div className="relative flex h-[120px] w-full items-end justify-center">
                {banishedUrl ? (
                  <img
                    src={banishedUrl}
                    alt={banishedTitle}
                    loading="lazy"
                    decoding="async"
                    className="pixelated h-[108px] w-[162px] object-contain"
                  />
                ) : (
                  <div className="flex h-[96px] w-[144px] items-center justify-center border-2 border-dashed border-rose-400/70 bg-black/40 text-center text-base">
                    {banishedTitle}
                  </div>
                )}
              </div>
              <div className="-mt-4 flex items-center justify-center">
                <NpcSprite roleId="npc_enforcer" state={state} size={48} />
              </div>
            </div>

            {/* Giữa sân: Hàng chờ 5 ô + đứng thử 3 nhân vật tiến về Cổng */}
            <div className="flex flex-1 flex-col items-center">
              <div className="mb-1 text-base text-amber-200">
                {queueTitle}
              </div>
              <div className="relative flex h-[132px] w-full max-w-[440px] items-end justify-center">
                {queuePathUrl ? (
                  <img
                    src={queuePathUrl}
                    alt={queueTitle}
                    loading="lazy"
                    decoding="async"
                    className="pixelated h-[118px] w-full object-fill"
                  />
                ) : (
                  <div className="grid h-[100px] w-full grid-cols-5 gap-1.5 border-2 border-dashed border-white/30 bg-black/30 p-2">
                    {[5, 4, 3, 2, 1].map((slot) => (
                      <div
                        key={slot}
                        className="flex items-end justify-center border border-white/25 bg-black/30 pb-1 text-sm"
                      >
                        Ô {slot}
                      </div>
                    ))}
                  </div>
                )}

                {/* Hàng 5 ô đặt nhân vật thử nghiệm đè lên nền hàng chờ */}
                <div className="pointer-events-none absolute inset-x-0 bottom-3 grid grid-cols-5 place-items-center px-1">
                  <div className="flex h-[52px] w-[52px] items-center justify-center border border-dashed border-amber-300/40 text-xs text-amber-200/70">
                    Ô 5
                  </div>
                  <div className="flex h-[52px] w-[52px] items-center justify-center border border-dashed border-amber-300/40 text-xs text-amber-200/70">
                    Ô 4
                  </div>
                  <AnimalSprite
                    roleId="05_mimic"
                    state={state}
                    ownerId="p1"
                    size={48}
                  />
                  <AnimalSprite
                    roleId="07_blocker"
                    state={state}
                    ownerId="p2"
                    size={48}
                  />
                  <AnimalSprite
                    roleId="12_apex"
                    state={state}
                    ownerId="p1"
                    size={48}
                  />
                </div>
              </div>
              <div className="mt-2 grid w-full max-w-[440px] grid-cols-5 text-center text-sm opacity-80">
                <span className="text-rose-400">
                  {t("zones.slotKickLabel", { pos: 5 })}
                </span>
                <span>{t("zones.slotNeutralLabel", { pos: 4 })}</span>
                <span>{t("zones.slotNeutralLabel", { pos: 3 })}</span>
                <span>{t("zones.slotEnterLabel", { pos: 2 })}</span>
                <span>{t("zones.slotEnterLabel", { pos: 1 })}</span>
              </div>
            </div>

            {/* Đầu hàng (Phải): Cổng Ghi Điểm + 2 NPC canh cổng */}
            <div className="flex w-[170px] shrink-0 flex-col items-center">
              <div className="mb-1 text-base text-amber-300">
                {gateTitle}
              </div>
              <div className="relative flex h-[120px] w-full items-end justify-center">
                {gateUrl ? (
                  <img
                    src={gateUrl}
                    alt={gateTitle}
                    loading="lazy"
                    decoding="async"
                    className="pixelated h-[108px] w-[162px] object-contain"
                  />
                ) : (
                  <div
                    style={{ borderColor: theme.palette.accent }}
                    className="flex h-[96px] w-[144px] items-center justify-center border-2 border-dashed bg-black/40 text-center text-base"
                  >
                    {gateTitle}
                  </div>
                )}
              </div>
              <div className="-mt-4 flex items-center gap-2">
                <NpcSprite roleId="npc_gate_left" state={state} size={48} />
                <NpcSprite roleId="npc_gate_right" state={state} size={48} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Soi lẻ từng Asset + Lưng Lá Bài */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: gateTitle,
            meta: theme.boardAssets?.gate ?? "gate asset",
            url: gateUrl,
            imgClass: "h-[96px] w-[144px]",
          },
          {
            title: queueTitle,
            meta: theme.boardAssets?.queuePath ?? "queue path asset",
            url: queuePathUrl,
            imgClass: "h-[72px] w-full object-contain",
          },
          {
            title: banishedTitle,
            meta: theme.boardAssets?.banished ?? "banished asset",
            url: banishedUrl,
            imgClass: "h-[96px] w-[144px]",
          },
          {
            title: "Lưng Lá Bài",
            meta: theme.boardAssets?.cardBack ?? "card back asset",
            url: cardBackUrl,
            imgClass: "h-[102px] w-[72px]",
          },
        ].map((item) => (
          <div
            key={item.title}
            style={{
              backgroundColor: theme.palette.panelBg,
              borderColor: theme.palette.boardBorder,
            }}
            className="flex flex-col items-center justify-between gap-2 border-2 p-3 text-center shadow-[4px_4px_0_0_#000]"
          >
            <div className="text-xl">{item.title}</div>
            <div className="flex min-h-[110px] w-full items-center justify-center border border-white/15 bg-black/40 p-2">
              {item.url ? (
                <img
                  src={item.url}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  className={`pixelated ${item.imgClass}`}
                />
              ) : (
                <span
                  style={{ color: theme.palette.textMuted }}
                  className="text-base"
                >
                  Placeholder Box
                </span>
              )}
            </div>
            <div className="text-sm opacity-75">{item.meta}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
