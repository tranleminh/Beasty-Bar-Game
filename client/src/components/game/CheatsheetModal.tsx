import { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  ANIMAL_ROLE_IDS,
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { AnimalSprite } from "../AnimalSprite";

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
  const { theme } = useTheme();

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

  const gateName = theme.zones.gate;
  const banishedName = theme.zones.banished;
  const isLight = Boolean(theme.palette.isLight);
  const paperBg = theme.palette.modalPaperBg ?? theme.palette.panelBg;
  const isPaperLight = Boolean(theme.palette.modalPaperBg || isLight);
  const inkPrimary = theme.palette.inkDark ?? theme.palette.textPrimary;
  const inkMuted = theme.palette.inkMuted ?? theme.palette.textMuted;
  const paperAccent = isPaperLight ? "#9E2A22" : theme.palette.accent;
  const headerBg = theme.palette.headerBg ?? theme.palette.boardBg;
  const headerText = theme.palette.headerText ?? theme.palette.textPrimary;
  const surfaceMuted = isPaperLight
    ? "#EFE5D1"
    : (theme.palette.surfaceMuted ?? "rgba(0,0,0,0.45)");
  const accentText = theme.palette.accentText ?? "#FFFDF8";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bí Kíp 12 Con Giáp"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-2 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: paperBg,
          borderColor: theme.palette.boardBorder,
          color: inkPrimary,
        }}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden border-4 shadow-[0_8px_0_rgba(43,24,16,0.28)]"
      >
        {/* HEADER CỐ ĐỊNH */}
        <div
          style={{
            backgroundColor: headerBg,
            borderColor: theme.palette.boardBorder,
            color: headerText,
          }}
          className="flex shrink-0 items-center justify-between gap-3 border-b-2 px-3 py-2.5 sm:px-4"
        >
          <div>
            <h2 className="text-2xl leading-none font-bold sm:text-3xl">
              Bí Kíp 12 Con Giáp
            </h2>
            <p className="mt-1 text-base font-medium opacity-90 sm:text-lg">
              Luật nhanh &amp; thứ tự sức mạnh từ 12 → 1
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Bí Kíp"
            className="cursor-pointer border-2 border-white/45 bg-black/20 px-2.5 py-0.5 text-lg leading-none font-bold text-[#FFF8EB] hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        {/* NỘI DUNG CUỘN */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {/* PHẦN 1: TÓM TẮT LUẬT 5 Ô (2 VÀO, 1 LOẠI) */}
          <section
            style={{
              backgroundColor: surfaceMuted,
              borderColor: isPaperLight ? "#D4C3A3" : theme.palette.boardBorder,
            }}
            className="border-2 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                style={{ color: paperAccent }}
                className="text-xl leading-none font-bold sm:text-2xl"
              >
                1. Luật Hàng Chờ 5 Ô (2 Vào — 1 Loại)
              </h3>
              <span
                className={`border px-2 py-0.5 text-xs font-bold sm:text-sm ${
                  isPaperLight
                    ? "border-[#C48A28] bg-[#FFFDF8] text-[#9E2A22]"
                    : "border-amber-300/50 bg-amber-500/15 text-amber-200"
                }`}
              >
                Mục tiêu: Đưa nhiều con vào {gateName} nhất
              </span>
            </div>

            {/* Sơ đồ 5 ô mini khớp chiều Trái -> Phải của bàn chơi */}
            <div className="mt-2.5 grid grid-cols-5 gap-1 text-center text-xs sm:gap-1.5 sm:text-sm">
              <div
                className={`border px-1 py-1.5 font-bold ${
                  isPaperLight
                    ? "border-red-400 bg-red-100 text-red-900"
                    : "border-rose-400/80 bg-rose-950/60 text-rose-300"
                }`}
              >
                #5 Loại
                <div className="mt-0.5 text-xs font-medium opacity-90">
                  → {banishedName}
                </div>
              </div>
              <div
                className={`border px-1 py-1.5 font-semibold ${
                  isPaperLight
                    ? "border-[#D4C3A3] bg-[#FFFDF8] text-[#2B1810]"
                    : "border-white/25 bg-black/45"
                }`}
              >
                #4
                <div className="mt-0.5 text-xs opacity-75">Ở lại</div>
              </div>
              <div
                className={`border px-1 py-1.5 font-semibold ${
                  isPaperLight
                    ? "border-[#D4C3A3] bg-[#FFFDF8] text-[#2B1810]"
                    : "border-white/25 bg-black/45"
                }`}
              >
                #3
                <div className="mt-0.5 text-xs opacity-75">Ở lại</div>
              </div>
              <div
                className={`border px-1 py-1.5 font-bold ${
                  isPaperLight
                    ? "border-emerald-600/50 bg-emerald-50 text-[#157347]"
                    : "border-emerald-400/80 bg-emerald-950/55 text-emerald-300"
                }`}
              >
                #2 Vào
                <div className="mt-0.5 text-xs font-medium opacity-90">
                  Ghi điểm
                </div>
              </div>
              <div
                className={`border px-1 py-1.5 font-bold ${
                  isPaperLight
                    ? "border-[#C48A28] bg-amber-50 text-[#9E2A22]"
                    : "border-amber-300 bg-amber-950/60 text-amber-300"
                }`}
              >
                #1 Vào
                <div className="mt-0.5 text-xs font-medium opacity-90">
                  Sát {gateName}
                </div>
              </div>
            </div>

            {/* 3 bước gọn trong mỗi lượt */}
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-base leading-relaxed font-medium sm:text-lg">
              <li>
                <strong>Đặt bài:</strong> Chọn 1 lá trên tay đặt vào cuối hàng
                chờ và kích hoạt chiêu của nó (nếu có).
              </li>
              <li>
                <strong>Chiêu lặp (↻):</strong> Từ đầu hàng (#1) về cuối, các
                con có nhãn{" "}
                <span
                  className={`rounded-sm px-1.5 py-0.5 text-xs font-bold ${
                    isPaperLight
                      ? "bg-amber-100 text-amber-900"
                      : "text-amber-300"
                  }`}
                >
                  ↻ Lặp
                </span>{" "}
                lần lượt ra chiêu.
              </li>
              <li>
                <strong>Đủ 5 ô:</strong> <strong>2 con đầu (#1, #2)</strong>{" "}
                tiến vào <strong>{gateName}</strong> ghi điểm;{" "}
                <strong>con cuối (#5)</strong> bị đuổi xuống{" "}
                <strong>{banishedName}</strong>; 2 con giữa ở lại. Sau đó rút 1
                lá (tối đa 4 lá trên tay).
              </li>
            </ol>

            <p
              style={{
                borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
                color: inkMuted,
              }}
              className="mt-2.5 border-t pt-2 text-base leading-relaxed font-medium sm:text-lg"
            >
              <strong style={{ color: inkPrimary }}>
                Tính thắng thua:
              </strong>{" "}
              Hết 12 lá mỗi bên, ai có nhiều con vào {gateName} hơn sẽ thắng. Nếu
              bằng số con, cộng tổng điểm phụ{" "}
              <strong style={{ color: paperAccent }}>★</strong> của các
              con đã vào cổng để phân định.
            </p>
          </section>

          {/* PHẦN 2: BẢNG SỨC MẠNH 12 -> 1 */}
          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3
                style={{ color: paperAccent }}
                className="text-xl leading-none font-bold sm:text-2xl"
              >
                2. Bảng Sức Mạnh 12 → 1
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:text-sm">
                <span
                  className={`rounded-sm px-1.5 py-0.5 ${
                    isPaperLight
                      ? "bg-amber-100 text-amber-900"
                      : "text-amber-300"
                  }`}
                >
                  ↻ Lặp mỗi lượt
                </span>
                <span
                  className={`rounded-sm px-1.5 py-0.5 ${
                    isPaperLight ? "bg-sky-100 text-sky-900" : "text-cyan-300"
                  }`}
                >
                  ◎ Chọn mục tiêu
                </span>
                <span style={{ color: inkMuted }}>
                  ★ Điểm phụ
                </span>
              </div>
            </div>

            <div
              style={{
                backgroundColor: isPaperLight ? "#FFFDF8" : "rgba(0,0,0,0.35)",
                borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.2)",
              }}
              className="divide-y divide-[#D4C3A3]/60 border-2"
            >
              {sortedRoles.map((roleId) => {
                const spec = ANIMAL_ROLE_SPECS[roleId];
                const meta = theme.animals[roleId];
                return (
                  <div
                    key={roleId}
                    className="flex items-center gap-2.5 px-2.5 py-2 sm:gap-3 sm:px-3"
                  >
                    {/* Huy hiệu sức mạnh 12 -> 1 thống nhất màu mực nâu */}
                    <span className="font-num inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[#FFFDF8] bg-[#2B1810] text-xl leading-none font-bold text-[#FDE68A] shadow-[0_1px_0_rgba(43,24,16,0.22)] sm:h-9 sm:w-9 sm:text-2xl">
                      {spec.rank}
                    </span>

                    {/* Sprite 32x32 sắc nét */}
                    <div className="shrink-0">
                      <AnimalSprite roleId={roleId} size={32} />
                    </div>

                    {/* Tên + Nhãn + Mô tả chiêu rõ nét */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
                        <strong className="text-lg font-bold sm:text-xl">
                          {meta.name}
                        </strong>
                        <span
                          style={{ color: paperAccent }}
                          className="font-num text-sm font-bold sm:text-base"
                        >
                          ★{spec.points}
                        </span>
                        {spec.isRecurring && (
                          <span
                            className={`rounded-sm px-1.5 py-0.5 text-sm leading-tight font-semibold ${
                              isPaperLight
                                ? "bg-amber-100 text-amber-900"
                                : "border border-amber-400/60 bg-amber-500/15 text-amber-200"
                            }`}
                          >
                            ↻ Lặp
                          </span>
                        )}
                        {spec.requiresTarget && (
                          <span
                            className={`rounded-sm px-1.5 py-0.5 text-sm leading-tight font-semibold ${
                              isPaperLight
                                ? "bg-sky-100 text-sky-900"
                                : "border border-cyan-400/60 bg-cyan-500/15 text-cyan-200"
                            }`}
                          >
                            ◎ Chọn
                          </span>
                        )}
                      </div>
                      <p
                        style={{ color: inkMuted }}
                        className="mt-1 text-base leading-relaxed font-medium sm:text-lg"
                      >
                        {meta.abilitySummary}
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
          style={{
            backgroundColor: surfaceMuted,
            borderColor: theme.palette.boardBorder,
          }}
          className="flex shrink-0 items-center justify-between gap-2 border-t-2 px-3 py-2 sm:px-4"
        >
          <span
            style={{ color: inkMuted }}
            className="text-xs font-medium sm:text-sm"
          >
            Mẹo: Chạm giữ bất kỳ lá bài nào để xem nhanh chiêu của riêng lá đó.
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: theme.palette.accent,
              color: accentText,
            }}
            className="shrink-0 cursor-pointer border-2 border-[#2B1810] px-4 py-1 text-base font-bold shadow-[0_2px_0_rgba(43,24,16,0.25)] hover:brightness-110 active:translate-y-0.5 sm:text-lg"
          >
            {inMatch ? "Tiếp tục trận" : "Đóng"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
