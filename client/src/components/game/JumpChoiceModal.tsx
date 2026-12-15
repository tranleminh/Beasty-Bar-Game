import { useTheme } from "../../theme/ThemeContext";
import { AnimalSprite } from "../AnimalSprite";
import type { SelectionStep } from "./interaction";

interface JumpChoiceModalProps {
  step: Extract<SelectionStep, { phase: "choose_jump" }> | null;
  onSelectSteps: (steps: 1 | 2) => void;
  onConfirm: () => void;
  onBackToMimic?: () => void;
  onCancel: () => void;
}

export function JumpChoiceModal({
  step,
  onSelectSteps,
  onConfirm,
  onBackToMimic,
  onCancel,
}: JumpChoiceModalProps) {
  const { theme } = useTheme();

  if (!step || !theme) return null;

  const actorMeta = theme.animals[step.card.roleId];
  const mimicMeta = step.mimicTarget
    ? theme.animals[step.mimicTarget.roleId]
    : null;
  const canJump2 = step.allowedSteps.includes(2);
  const isLight = Boolean(theme.palette.isLight);
  const paperBg = theme.palette.modalPaperBg ?? theme.palette.panelBg;
  const isPaperLight = Boolean(theme.palette.modalPaperBg || isLight);
  const inkPrimary = theme.palette.inkDark ?? theme.palette.textPrimary;
  const inkMuted = theme.palette.inkMuted ?? theme.palette.textMuted;
  const paperAccent = isPaperLight ? "#9E2A22" : theme.palette.accent;
  const accentText = theme.palette.accentText ?? "#FFFDF8";
  const surfaceMuted = isPaperLight
    ? "#EFE5D1"
    : (theme.palette.surfaceMuted ?? "rgba(0,0,0,0.45)");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chọn số bước nhảy"
      onClick={onCancel}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: paperBg,
          borderColor: theme.palette.boardBorder,
          color: inkPrimary,
        }}
        className="w-full max-w-sm border-4 p-4 text-center shadow-[0_6px_0_rgba(43,24,16,0.28)]"
      >
        <div className="flex items-center justify-center gap-3">
          <AnimalSprite
            roleId={step.card.roleId}
            ownerId={step.card.ownerId}
            state="action"
            size={64}
          />
          <div className="text-left">
            <h2
              style={{ color: paperAccent }}
              className="text-xl leading-tight font-bold sm:text-2xl"
            >
              {mimicMeta
                ? `${actorMeta.shortLabel} nhại ${mimicMeta.shortLabel}`
                : actorMeta.name}
            </h2>
            <p
              style={{ color: inkMuted }}
              className="mt-0.5 text-sm leading-snug font-medium sm:text-base"
            >
              Chọn số ô muốn nhảy vượt lên trước
            </p>
          </div>
        </div>

        {/* 2 nút [Nhảy 1 ô] / [Nhảy 2 ô] */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {([1, 2] as const).map((steps) => {
            const allowed = step.allowedSteps.includes(steps);
            const selected = step.selectedSteps === steps;
            return (
              <button
                key={steps}
                type="button"
                disabled={!allowed}
                onClick={() => onSelectSteps(steps)}
                style={{
                  borderColor: selected
                    ? theme.palette.accent
                    : allowed
                      ? theme.palette.boardBorder
                      : "#A8A29E",
                  backgroundColor: selected
                    ? theme.palette.accent
                    : surfaceMuted,
                  color: selected ? accentText : inkPrimary,
                }}
                className="flex cursor-pointer flex-col items-center justify-center border-2 px-3 py-3 text-lg font-bold shadow-[0_3px_0_rgba(43,24,16,0.2)] transition-transform active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 sm:text-xl"
              >
                <span>Nhảy {steps} ô</span>
                <span className="mt-0.5 text-xs font-semibold opacity-90 sm:text-sm">
                  {allowed ? `Vượt ${steps} con trước mặt` : "Cần ≥ 2 con"}
                </span>
              </button>
            );
          })}
        </div>

        {!canJump2 && (
          <p
            style={{ color: inkMuted }}
            className="mt-2 text-sm font-medium"
          >
            Hàng chờ chỉ có 1 con nên chỉ có thể nhảy 1 ô.
          </p>
        )}

        {/* Hàng nút hành động: [Hủy] / [Chọn lại] / [Đánh lá này] */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className={`cursor-pointer border-2 px-3 py-1.5 text-base font-semibold ${
              isPaperLight
                ? "border-[#C48A28] bg-[#EFE5D1] text-[#2B1810] hover:bg-[#F6EFE0]"
                : "border-white/40 bg-black/50 text-white hover:bg-white/10"
            }`}
          >
            Hủy
          </button>

          {step.mimicTarget && onBackToMimic && (
            <button
              type="button"
              onClick={onBackToMimic}
              className={`cursor-pointer border-2 px-3 py-1.5 text-base font-semibold ${
                isPaperLight
                  ? "border-[#1D4ED8] bg-sky-50 text-[#1E3A8A] hover:bg-sky-100"
                  : "border-cyan-400/70 bg-black/50 text-cyan-200 hover:bg-cyan-500/20"
              }`}
            >
              Chọn lại
            </button>
          )}

          <button
            type="button"
            disabled={!step.selectedSteps}
            onClick={onConfirm}
            className="flex-1 cursor-pointer border-2 border-[#14532D] bg-[#157347] px-3 py-1.5 text-base font-bold text-white shadow-[0_3px_0_rgba(43,24,16,0.22)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 sm:text-lg"
          >
            Đánh lá này
          </button>
        </div>
      </div>
    </div>
  );
}
