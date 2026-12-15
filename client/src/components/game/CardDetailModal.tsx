import { useState } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { AnimalSprite, type SpriteState } from "../AnimalSprite";

interface CardDetailModalProps {
  roleId: AnimalRoleId | null;
  ownerId?: PlayerId;
  onClose: () => void;
}

export function CardDetailModal({
  roleId,
  ownerId,
  onClose,
}: CardDetailModalProps) {
  const { theme } = useTheme();
  const [previewState, setPreviewState] = useState<SpriteState>("idle");

  if (!roleId || !theme) return null;

  const spec = ANIMAL_ROLE_SPECS[roleId];
  const meta = theme.animals[roleId];
  const isLight = Boolean(theme.palette.isLight);
  const paperBg = theme.palette.modalPaperBg ?? theme.palette.panelBg;
  const isPaperLight = Boolean(theme.palette.modalPaperBg || isLight);
  const inkPrimary = theme.palette.inkDark ?? theme.palette.textPrimary;
  const headerBg = theme.palette.headerBg ?? theme.palette.boardBg;
  const headerText = theme.palette.headerText ?? theme.palette.textPrimary;
  const surfaceMuted = isPaperLight
    ? "#EFE5D1"
    : (theme.palette.surfaceMuted ?? "rgba(0,0,0,0.35)");
  const accentText = theme.palette.accentText ?? "#FFFDF8";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.name}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: paperBg,
          borderColor: theme.palette.boardBorder,
          color: inkPrimary,
        }}
        className="w-full max-w-sm overflow-hidden border-4 shadow-[0_8px_0_rgba(43,24,16,0.28)]"
      >
        {/* Tiêu đề đỏ son + Nút đóng */}
        <div
          style={{
            backgroundColor: headerBg,
            borderColor: theme.palette.boardBorder,
            color: headerText,
          }}
          className="flex items-start justify-between gap-3 border-b-2 px-4 py-3"
        >
          <div>
            <h2 className="text-2xl leading-none font-bold sm:text-3xl">
              {meta.name}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-base font-semibold">
              <span className="font-num border border-[#FFFDF8] bg-[#2B1810] px-2 py-0.5 text-xl leading-none font-bold text-[#FDE68A]">
                Sức mạnh: {spec.rank}
              </span>
              <span className="font-num border border-white/35 bg-black/20 px-2 py-0.5 text-base leading-none text-[#FFF8EB]">
                Điểm phụ: ★{spec.points}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            className="cursor-pointer border-2 border-white/45 bg-black/20 px-2.5 py-0.5 text-lg leading-none font-bold text-[#FFF8EB] hover:bg-white/20"
          >
            ✕
          </button>
        </div>

        <div className="p-4">
          {/* Hình sprite phóng to 2x + nút xem thử động tác */}
          <div
            style={{
              backgroundColor: surfaceMuted,
              borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
            }}
            className="flex flex-col items-center gap-2.5 border-2 py-3"
          >
            <AnimalSprite
              roleId={roleId}
              ownerId={ownerId}
              state={previewState}
              size={96}
            />
            <button
              type="button"
              onClick={() =>
                setPreviewState((s) => (s === "idle" ? "action" : "idle"))
              }
              className={`cursor-pointer border px-3 py-1 text-sm font-semibold ${
                isPaperLight
                  ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                  : "border-white/35 bg-black/50 text-white hover:bg-white/10"
              }`}
            >
              Trạng thái:{" "}
              <strong>
                {previewState === "idle" ? "Đứng nghỉ" : "Ra chiêu"}
              </strong>
            </button>
          </div>

          {/* Nhãn phân loại kỹ năng */}
          <div className="mt-3 flex flex-wrap gap-1.5 text-sm font-semibold">
            {spec.isRecurring ? (
              <span
                className={`rounded-sm px-2 py-0.5 ${
                  isPaperLight
                    ? "bg-amber-100 text-amber-900"
                    : "border border-amber-400/70 bg-amber-500/20 text-amber-200"
                }`}
              >
                ↻ Lặp lại mỗi lượt
              </span>
            ) : (
              <span
                className={`rounded-sm px-2 py-0.5 ${
                  isPaperLight
                    ? "bg-[#EFE5D1] text-[#5C4033]"
                    : "border border-white/25 bg-black/40"
                }`}
              >
                ⚡ Kích hoạt 1 lần khi ra sân
              </span>
            )}
            {spec.requiresTarget && (
              <span
                className={`rounded-sm px-2 py-0.5 ${
                  isPaperLight
                    ? "bg-sky-100 text-sky-900"
                    : "border border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                }`}
              >
                ◎ Cần chọn mục tiêu
              </span>
            )}
            {!spec.triggersOnPlayTurn && spec.isRecurring && (
              <span
                className={`rounded-sm px-2 py-0.5 ${
                  isPaperLight
                    ? "bg-orange-100 text-orange-900"
                    : "border border-orange-400/70 bg-orange-500/20 text-orange-200"
                }`}
              >
                Không nhảy ở lượt vừa đánh
              </span>
            )}
          </div>

          {/* Mô tả chiêu thức từ theme.json */}
          <p
            style={{
              borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
              color: inkPrimary,
            }}
            className="mt-3 border-t pt-2.5 text-base leading-relaxed font-medium sm:text-lg"
          >
            {meta.abilitySummary}
          </p>

          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: theme.palette.accent,
              color: accentText,
            }}
            className="mt-4 w-full cursor-pointer border-2 border-[#2B1810] py-1.5 text-base font-bold shadow-[0_3px_0_rgba(43,24,16,0.25)] hover:brightness-110 sm:text-lg"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
