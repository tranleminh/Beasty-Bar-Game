import { useRef } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type CardInstance,
  type GameState,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { useThemeAsset } from "../../theme/useThemeAsset";
import { AnimalSprite, NpcSprite } from "../AnimalSprite";

interface QueueStageProps {
  state: GameState;
  spriteSize: number;
  hoveredRoleId: AnimalRoleId | null;
  onInspect: (roleId: AnimalRoleId) => void;
  onHoverRole: (roleId: AnimalRoleId | null) => void;
}

// Ánh xạ trực quan từ Trái -> Phải: Ô trái cùng là #5 (queue[4]), ô phải cùng sát Cổng là #1 (queue[0])
const VISUAL_SLOTS = [
  { queueIndex: 4, label: "#5 Loại", isDanger: true, isGate: false },
  { queueIndex: 3, label: "#4", isDanger: false, isGate: false },
  { queueIndex: 2, label: "#3", isDanger: false, isGate: false },
  { queueIndex: 1, label: "#2 Vào", isDanger: false, isGate: true },
  { queueIndex: 0, label: "#1 Vào", isDanger: false, isGate: true },
] as const;

const LONG_PRESS_MS = 400;

function QueueSlotCard({
  card,
  spriteSize,
  onInspect,
  onHoverRole,
}: {
  card: CardInstance;
  spriteSize: number;
  onInspect: (roleId: AnimalRoleId) => void;
  onHoverRole: (roleId: AnimalRoleId | null) => void;
}) {
  const { theme } = useTheme();
  const holdTimerRef = useRef<number | null>(null);

  if (!theme) return null;

  const spec = ANIMAL_ROLE_SPECS[card.roleId];
  const meta = theme.animals[card.roleId];

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onInspect(card.roleId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onInspect(card.roleId);
        }
      }}
      onPointerDown={() => {
        clearHold();
        holdTimerRef.current = window.setTimeout(() => {
          onInspect(card.roleId);
        }, LONG_PRESS_MS);
      }}
      onPointerUp={clearHold}
      onPointerLeave={() => {
        clearHold();
        onHoverRole(null);
      }}
      onPointerCancel={clearHold}
      onMouseEnter={() => onHoverRole(card.roleId)}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex cursor-pointer flex-col items-center select-none"
      title={`${meta.name} (Sức mạnh ${spec.rank}) — Bấm để xem chiêu`}
    >
      {/* Huy hiệu số sức mạnh 1-12 nổi bật ngay trên đầu con thú */}
      <span
        style={{
          backgroundColor: meta.color,
          boxShadow: "1px 1px 0 #000",
        }}
        className="z-20 -mb-1.5 border border-black px-1.5 text-sm leading-none font-bold text-white sm:text-base"
      >
        {spec.rank}
      </span>

      <AnimalSprite
        roleId={card.roleId}
        ownerId={card.ownerId}
        size={spriteSize}
      />

      {/* Tên ngắn dưới chân trên màn hình vừa/lớn */}
      <span className="mt-1 hidden max-w-[76px] truncate bg-black/65 px-1 text-xs leading-tight sm:inline-block lg:max-w-[96px] lg:text-sm">
        {meta.shortLabel}
      </span>
    </div>
  );
}

export function QueueStage({
  state,
  spriteSize,
  hoveredRoleId,
  onInspect,
  onHoverRole,
}: QueueStageProps) {
  const { theme } = useTheme();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);
  const queuePathUrl = useThemeAsset(theme?.boardAssets?.queuePath);
  const banishedUrl = useThemeAsset(theme?.boardAssets?.banished);

  if (!theme) return null;

  const hoveredMeta = hoveredRoleId ? theme.animals[hoveredRoleId] : null;
  const hoveredSpec = hoveredRoleId ? ANIMAL_ROLE_SPECS[hoveredRoleId] : null;

  return (
    <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-2 py-1 sm:px-4 md:gap-3">
      {/* === Dải Cổng & Vực gọn phía trên dành riêng cho MOBILE (< 768px) === */}
      <div className="flex w-full max-w-md items-center justify-between gap-2 md:hidden">
        {/* Trái: Vực Hạ Giới + Thiên Lôi */}
        <div
          style={{ backgroundColor: theme.palette.panelBg }}
          className="flex items-center gap-1.5 border-2 border-rose-500/70 px-2 py-1"
        >
          <NpcSprite roleId="npc_enforcer" size={36} />
          <div className="text-left leading-tight">
            <div className="text-sm text-rose-300">{theme.zones.banished}</div>
            <div className="text-xs opacity-80">
              Đã loại: <strong>{state.banishedZone.length}</strong>
            </div>
          </div>
        </div>

        <div className="text-center text-xs tracking-wider text-amber-300/90">
          TIẾN →
        </div>

        {/* Phải: Cổng Nam Thiên Môn + Nam Tào/Bắc Đẩu */}
        <div
          style={{ backgroundColor: theme.palette.panelBg }}
          className="flex items-center gap-1.5 border-2 border-amber-400/80 px-2 py-1"
        >
          <div className="text-right leading-tight">
            <div className="text-sm text-amber-300">{theme.zones.gate}</div>
            <div className="text-xs opacity-80">
              Đã vào: <strong>{state.gateZone.length}</strong>
            </div>
          </div>
          <div className="flex -space-x-2">
            <NpcSprite roleId="npc_gate_left" size={36} />
            <NpcSprite roleId="npc_gate_right" size={36} />
          </div>
        </div>
      </div>

      {/* === SÂN KHẤU CHÍNH (Mobile: 5 ô full-width | Desktop: 3 cột Vực -> 5 Ô -> Cổng) === */}
      <div
        style={{
          backgroundColor: `${theme.palette.panelBg}cc`,
          borderColor: theme.palette.boardBorder,
        }}
        className="flex w-full max-w-6xl items-end justify-between gap-2 border-2 p-2 shadow-[4px_4px_0_0_#000] sm:p-3 md:gap-4 md:border-4 md:p-4"
      >
        {/* Cột Trái (chỉ hiện trên Desktop >= 768px): Vực Hạ Giới + Thiên Lôi */}
        <div className="hidden w-[140px] shrink-0 flex-col items-center md:flex lg:w-[175px]">
          <div className="mb-1 text-center text-lg leading-none text-rose-300">
            {theme.zones.banished} ({state.banishedZone.length})
          </div>
          <div className="relative flex h-[96px] w-full items-end justify-center lg:h-[112px]">
            {banishedUrl ? (
              <img
                src={banishedUrl}
                alt={theme.zones.banished}
                className="pixelated h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-[84px] w-[124px] items-center justify-center border-2 border-dashed border-rose-400/70 bg-black/40 text-sm">
                {theme.zones.banished}
              </div>
            )}
          </div>
          <div className="-mt-4">
            <NpcSprite roleId="npc_enforcer" size={48} />
          </div>
        </div>

        {/* Cột Giữa: Con Đường Mây & Đèn Lồng (5 Ô Hàng Chờ) */}
        <div className="flex min-w-0 flex-1 flex-col items-center">
          <div className="mb-1 hidden w-full items-center justify-between text-base opacity-85 md:flex">
            <span className="text-rose-300">← #5 Bị loại</span>
            <span style={{ color: theme.palette.accent }}>
              {theme.zones.queue} ({state.queue.length}/5)
            </span>
            <span className="text-emerald-300">#1–#2 Vào Cổng →</span>
          </div>

          <div className="relative flex h-[126px] w-full items-end justify-center sm:h-[148px] lg:h-[184px]">
            {/* Ảnh nền Con Đường Mây 5 Ô */}
            {queuePathUrl ? (
              <img
                src={queuePathUrl}
                alt={theme.zones.queue}
                className="pixelated pointer-events-none absolute inset-x-0 bottom-0 h-[108px] w-full object-fill sm:h-[126px] lg:h-[154px]"
              />
            ) : (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 grid h-[96px] w-full grid-cols-5 gap-1 border-2 border-dashed border-white/25 bg-black/30 p-1.5 sm:h-[114px]" />
            )}

            {/* 5 Ô đặt linh thú (Trái -> Phải: queue[4] .. queue[0]) */}
            <div className="relative z-10 grid w-full grid-cols-5 items-end gap-1 px-0.5 pb-2 sm:gap-2 sm:px-2 sm:pb-3">
              {VISUAL_SLOTS.map(({ queueIndex, label, isDanger, isGate }) => {
                const card = state.queue[queueIndex];
                return (
                  <div
                    key={queueIndex}
                    className="flex flex-col items-center justify-end"
                  >
                    {card ? (
                      <QueueSlotCard
                        card={card}
                        spriteSize={spriteSize}
                        onInspect={onInspect}
                        onHoverRole={onHoverRole}
                      />
                    ) : (
                      <div
                        style={{
                          width: spriteSize + 4,
                          height: spriteSize + 4,
                        }}
                        className={`flex items-center justify-center border-2 border-dashed text-xs sm:text-sm ${
                          isDanger
                            ? "border-rose-400/60 bg-rose-950/35 text-rose-200/80"
                            : isGate
                              ? "border-amber-300/60 bg-amber-950/30 text-amber-200/80"
                              : "border-white/30 bg-black/30 text-white/55"
                        }`}
                      >
                        Trống
                      </div>
                    )}

                    <span
                      className={`mt-1 text-center text-xs leading-none sm:text-sm ${
                        isDanger
                          ? "font-bold text-rose-400"
                          : isGate
                            ? "font-bold text-amber-300"
                            : "opacity-80"
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Cột Phải (chỉ hiện trên Desktop >= 768px): Cổng Nam Thiên Môn + Nam Tào & Bắc Đẩu */}
        <div className="hidden w-[140px] shrink-0 flex-col items-center md:flex lg:w-[175px]">
          <div className="mb-1 text-center text-lg leading-none text-amber-300">
            {theme.zones.gate} ({state.gateZone.length})
          </div>
          <div className="relative flex h-[96px] w-full items-end justify-center lg:h-[112px]">
            {gateUrl ? (
              <img
                src={gateUrl}
                alt={theme.zones.gate}
                className="pixelated h-full w-full object-contain"
              />
            ) : (
              <div
                style={{ borderColor: theme.palette.accent }}
                className="flex h-[84px] w-[124px] items-center justify-center border-2 border-dashed bg-black/40 text-sm"
              >
                {theme.zones.gate}
              </div>
            )}
          </div>
          <div className="-mt-4 flex items-center gap-1.5">
            <NpcSprite roleId="npc_gate_left" size={48} />
            <NpcSprite roleId="npc_gate_right" size={48} />
          </div>
        </div>
      </div>

      {/* Thanh xem nhanh mô tả chiêu khi di chuột trên PC (ẩn trên Mobile để tiết kiệm chiều cao) */}
      <div
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: hoveredMeta
            ? theme.palette.accent
            : `${theme.palette.boardBorder}66`,
        }}
        className="hidden h-9 w-full max-w-3xl items-center justify-center border px-3 text-center text-lg md:flex"
      >
        {hoveredMeta && hoveredSpec ? (
          <span className="truncate">
            <strong style={{ color: theme.palette.accent }}>
              [{hoveredSpec.rank}] {hoveredMeta.name}:
            </strong>{" "}
            {hoveredMeta.abilitySummary}
          </span>
        ) : (
          <span className="opacity-70">
            Di chuột lên thẻ bài để xem nhanh chiêu · Bấm nút &ldquo;?&rdquo;
            hoặc chạm vào linh thú để mở bảng chi tiết
          </span>
        )}
      </div>
    </section>
  );
}
