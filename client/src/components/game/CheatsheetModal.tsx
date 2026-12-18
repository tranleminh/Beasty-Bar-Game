import { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  ANIMAL_ROLE_IDS,
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { AnimalSprite } from "../AnimalSprite";
import { AbilityDescription } from "./AbilityDescription";

interface CheatsheetModalProps {
  open: boolean;
  onClose: () => void;
  inMatch?: boolean;
}

export function CheatsheetModal({
  open,
  onClose,
  inMatch = true,
}: CheatsheetModalProps) {
  const { theme, t, getRoleText } = useTheme();

  // Sắp xếp cố định theo thứ tự sức mạnh từ 12 -> 1
  const sortedRoles = useMemo<AnimalRoleId[]>(() => {
    return [...ANIMAL_ROLE_IDS].sort(
      (a, b) => ANIMAL_ROLE_SPECS[b].rank - ANIMAL_ROLE_SPECS[a].rank,
    );
  }, []);

  // Hỗ trợ bấm phím Esc để đóng nhanh trên PC mà không ảnh hưởng trạng thái bàn chơi
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !theme) return null;

  const gateName = t("zones.gateTitle");
  const banishedName = t("zones.banishedTitle");
  const cheatsheetTitle = t("ui.cheatsheetTitle");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={cheatsheetTitle}
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-2 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.accent,
          color: theme.palette.textPrimary,
        }}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden border-4 shadow-[8px_8px_0_0_#000]"
      >
        {/* HEADER CỐ ĐỊNH */}
        <div
          style={{
            backgroundColor: theme.palette.boardBg,
            borderColor: theme.palette.boardBorder,
          }}
          className="flex shrink-0 items-center justify-between gap-3 border-b-2 px-3 py-2.5 sm:px-4"
        >
          <div>
            <h2
              style={{ color: theme.palette.accent }}
              className="text-2xl leading-none font-bold sm:text-3xl"
            >
              {cheatsheetTitle}
            </h2>
            <p
              style={{ color: theme.palette.textMuted }}
              className="mt-0.5 text-sm opacity-85 sm:text-base"
            >
              Luật nhanh &amp; thứ tự sức mạnh từ 12 → 1
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer border-2 border-white/40 bg-black/50 px-2.5 py-0.5 text-xl leading-none hover:bg-white/15"
          >
            ✕
          </button>
        </div>

        {/* NỘI DUNG CUỘN */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {/* PHẦN 1: TÓM TẮT LUẬT 5 Ô (2 VÀO, 1 LOẠI) */}
          <section className="border-2 border-amber-400/55 bg-black/45 p-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3
                style={{ color: theme.palette.accent }}
                className="text-xl leading-none font-bold sm:text-2xl"
              >
                1. Luật Hàng Chờ 5 Ô (2 Vào — 1 Loại)
              </h3>
              <span className="border border-amber-300/50 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200 sm:text-sm">
                Mục tiêu: Đưa nhiều thẻ vào {gateName} nhất
              </span>
            </div>

            {/* Sơ đồ 5 ô mini khớp chiều Trái -> Phải của bàn chơi */}
            <div className="mt-2.5 grid grid-cols-5 gap-1 text-center text-xs sm:gap-1.5 sm:text-sm">
              <div className="border border-rose-400/80 bg-rose-950/60 px-1 py-1.5 font-bold text-rose-300">
                {t("zones.slotKickLabel")}
                <div className="text-[11px] font-normal opacity-85">
                  → {banishedName}
                </div>
              </div>
              <div className="border border-white/25 bg-black/45 px-1 py-1.5 opacity-85">
                {t("zones.slotNeutralLabel", { pos: 4 })}
                <div className="text-[11px] opacity-70">Ở lại</div>
              </div>
              <div className="border border-white/25 bg-black/45 px-1 py-1.5 opacity-85">
                {t("zones.slotNeutralLabel", { pos: 3 })}
                <div className="text-[11px] opacity-70">Ở lại</div>
              </div>
              <div className="border border-emerald-400/80 bg-emerald-950/55 px-1 py-1.5 font-bold text-emerald-300">
                {t("zones.slotEnterLabel", { pos: 2 })}
                <div className="text-[11px] font-normal opacity-85">
                  Ghi điểm
                </div>
              </div>
              <div className="border border-amber-300 bg-amber-950/60 px-1 py-1.5 font-bold text-amber-300">
                {t("zones.slotEnterLabel", { pos: 1 })}
                <div className="text-[11px] font-normal opacity-85">
                  Sát {gateName}
                </div>
              </div>
            </div>

            {/* 3 bước gọn trong mỗi lượt */}
            <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-base leading-snug sm:text-lg">
              <li>
                <strong>Đặt bài:</strong> Chọn 1 lá trên tay đặt vào cuối hàng
                chờ và kích hoạt chiêu của nó (nếu có).
              </li>
              <li>
                <strong>Chiêu lặp (↻):</strong> Từ đầu hàng (#1) về cuối, các
                con có nhãn <span className="text-amber-300">↻ Lặp</span> lần
                lượt ra chiêu.
              </li>
              <li>
                <strong>Đủ 5 ô:</strong> <strong>2 con đầu (#1, #2)</strong>{" "}
                tiến vào <strong>{gateName}</strong> ghi điểm;{" "}
                <strong>con cuối (#5)</strong> bị đuổi xuống{" "}
                <strong>{banishedName}</strong>; 2 con giữa ở lại. Sau đó rút 1
                lá (tối đa 4 lá trên tay).
              </li>
            </ol>

            <p className="mt-2 border-t border-white/15 pt-1.5 text-sm text-amber-200/85 sm:text-base">
              <strong>Tính thắng thua:</strong> Hết 12 lá mỗi bên, ai có nhiều
              con vào {gateName} hơn sẽ thắng. Nếu bằng số con, cộng tổng điểm
              phụ <strong className="text-amber-300">★</strong> của các con đã
              vào cổng để phân định.
            </p>
          </section>

          {/* PHẦN 2: BẢNG SỨC MẠNH 12 -> 1 */}
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3
                style={{ color: theme.palette.accent }}
                className="text-xl leading-none font-bold sm:text-2xl"
              >
                2. Bảng Sức Mạnh 12 → 1
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs opacity-85 sm:text-sm">
                <span className="text-amber-300">
                  ↻ {t("ui.timingRecurring")}
                </span>
                <span className="text-cyan-300">
                  ◎ {t("ui.requiresTargetTag")}
                </span>
                <span>★ Điểm phụ</span>
              </div>
            </div>

            <div className="divide-y divide-white/10 border-2 border-white/20 bg-black/35">
              {sortedRoles.map((roleId) => {
                const spec = ANIMAL_ROLE_SPECS[roleId];
                const roleText = getRoleText(roleId);
                return (
                  <div
                    key={roleId}
                    className="flex items-center gap-2 px-2 py-1.5 sm:gap-3 sm:px-3"
                  >
                    {/* Huy hiệu sức mạnh 12 -> 1 đồng nhất theo bảng màu theme */}
                    <span
                      style={{
                        backgroundColor: theme.palette.boardBg,
                        borderColor: theme.palette.accent,
                        color: theme.palette.accent,
                        boxShadow: "1px 1px 0 #000",
                      }}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center border-2 text-lg leading-none font-bold sm:h-8 sm:w-8 sm:text-xl"
                    >
                      {spec.rank}
                    </span>

                    {/* Sprite 32x32 tĩnh (không kích hoạt 12 CSS animation cùng lúc) */}
                    <div className="shrink-0">
                      <AnimalSprite roleId={roleId} size={32} animated={false} />
                    </div>

                    {/* Tên + Nhãn + Mô tả chiêu */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
                        <strong className="text-base sm:text-lg">
                          {roleText.name}
                        </strong>
                        <span className="text-xs text-amber-300 sm:text-sm">
                          ★{spec.points}
                        </span>
                        {spec.isRecurring && (
                          <span className="border border-amber-400/60 bg-amber-500/15 px-1 text-[11px] leading-tight text-amber-200">
                            ↻ {t("ui.timingRecurring")}
                          </span>
                        )}
                        {spec.requiresTarget && (
                          <span className="border border-cyan-400/60 bg-cyan-500/15 px-1 text-[11px] leading-tight text-cyan-200">
                            ◎ {t("ui.requiresTargetTag")}
                          </span>
                        )}
                      </div>
                      <p
                        style={{ color: theme.palette.textMuted }}
                        className="mt-0.5 text-sm leading-snug opacity-90 sm:text-base"
                      >
                        <AbilityDescription
                          abilityName={roleText.abilityName}
                          description={roleText.detailDesc}
                        />
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* FOOTER CỐ ĐỊNH */}
        <div
          style={{ borderColor: theme.palette.boardBorder }}
          className="flex shrink-0 items-center justify-between gap-2 border-t-2 bg-black/55 px-3 py-2 sm:px-4"
        >
          <span className="text-xs opacity-75 sm:text-sm">
            Mẹo: Chạm giữ bất kỳ lá bài nào để xem nhanh chiêu của riêng lá đó.
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: theme.palette.accent,
              color: "#000",
            }}
            className="shrink-0 cursor-pointer border-2 border-black px-4 py-1 text-lg font-bold shadow-[3px_3px_0_0_#000] hover:brightness-110 active:translate-y-0.5 sm:text-xl"
          >
            {inMatch ? "Tiếp tục trận" : "Đóng"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
