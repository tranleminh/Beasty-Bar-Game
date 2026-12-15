import type { GameState } from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import type { SelectionStep } from "./interaction";

interface ActionBarProps {
  state: GameState;
  step: SelectionStep;
  onConfirm: () => void;
  onBackStep: () => void;
  onCancel: () => void;
}

export function ActionBar({
  state,
  step,
  onConfirm,
  onBackStep,
  onCancel,
}: ActionBarProps) {
  const { theme } = useTheme();
  if (!theme || step.phase === "idle" || step.phase === "choose_jump") {
    return null;
  }

  const cardMeta = theme.animals[step.card.roleId];
  const isLight = Boolean(theme.palette.isLight);
  const surfaceBg = theme.palette.surfaceMuted ?? "rgba(0,0,0,0.65)";

  // 1. Đánh trực tiếp (9 lá thường hoặc Chó/Gà/Mèo khi không có mục tiêu)
  if (step.phase === "confirm_direct") {
    return (
      <div
        style={{
          backgroundColor: isLight ? "#EFE5D1" : "rgba(0,0,0,0.7)",
          borderColor: theme.palette.boardBorder,
          color: theme.palette.textPrimary,
        }}
        className="flex h-full w-full items-center justify-between gap-2 border-2 px-2 shadow-[0_2px_0_rgba(43,24,16,0.16)] sm:px-3"
      >
        <div className="min-w-0 truncate text-sm font-semibold sm:text-base">
          <strong style={{ color: theme.palette.accent }}>
            {cardMeta.name}
          </strong>
          {step.noTargetReason && (
            <span
              style={{ color: theme.palette.textMuted }}
              className="ml-1.5 hidden text-xs sm:inline sm:text-sm"
            >
              ({step.noTargetReason})
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className={`cursor-pointer border px-2.5 py-0.5 text-sm font-semibold sm:px-3 sm:text-base ${
              isLight
                ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                : "border-white/40 bg-black/50 text-white hover:bg-white/10"
            }`}
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer border-2 border-[#14532D] bg-[#157347] px-3 py-0.5 text-sm font-bold text-white shadow-[0_2px_0_rgba(43,24,16,0.22)] hover:brightness-110 sm:px-4 sm:text-base"
          >
            Đánh lá này
          </button>
        </div>
      </div>
    );
  }

  // 2. Đang chờ bấm chọn 1 con phát sáng trong hàng chờ
  if (step.phase === "choose_queue_target") {
    const mimicMeta = step.mimicTarget
      ? theme.animals[step.mimicTarget.roleId]
      : null;

    const promptText =
      step.mode === "mimic_banish" && mimicMeta
        ? `${cardMeta.shortLabel} nhại ${mimicMeta.shortLabel} — Chọn 1 con để đuổi`
        : "Chọn 1 con giáp mục tiêu";

    return (
      <div
        className={`flex h-full w-full items-center justify-between gap-2 border-2 px-2 sm:px-3 ${
          isLight
            ? "border-[#1D4ED8] bg-sky-100 text-[#1E3A8A]"
            : "border-cyan-300 bg-cyan-950/80 text-cyan-100"
        }`}
      >
        <div className="min-w-0 truncate text-sm font-bold sm:text-base">
          <span className="mr-1.5 inline-block animate-pulse">◎</span>
          <strong>{promptText}</strong>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {step.mode === "mimic_banish" && (
            <button
              type="button"
              onClick={onBackStep}
              className={`cursor-pointer border px-2 py-0.5 text-sm font-semibold sm:px-3 sm:text-base ${
                isLight
                  ? "border-[#1D4ED8] bg-white text-[#1E3A8A] hover:bg-sky-50"
                  : "border-cyan-300/70 bg-black/50 text-cyan-200 hover:bg-cyan-500/20"
              }`}
            >
              Chọn lại
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className={`cursor-pointer border px-2.5 py-0.5 text-sm font-semibold sm:px-3 sm:text-base ${
              isLight
                ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                : "border-white/40 bg-black/50 text-white hover:bg-white/10"
            }`}
          >
            Hủy
          </button>
        </div>
      </div>
    );
  }

  // 3. Đã chọn xong mục tiêu -> xác nhận cuối cùng
  if (step.phase === "confirm_action") {
    const targetCard = state.queue.find((c) => c.id === step.targetCardId);
    const targetName = targetCard
      ? theme.animals[targetCard.roleId].name
      : "mục tiêu";
    const mimicName = step.mimicTarget
      ? theme.animals[step.mimicTarget.roleId].shortLabel
      : "";

    const summary =
      step.mode === "banish"
        ? `${cardMeta.shortLabel} đuổi ${targetName}`
        : step.mode === "mimic_banish"
          ? `${cardMeta.shortLabel} nhại ${mimicName} → đuổi ${targetName}`
          : `${cardMeta.shortLabel} mượn chiêu ${targetName}`;

    return (
      <div
        style={{
          backgroundColor: surfaceBg,
          borderColor: theme.palette.accent,
          color: theme.palette.textPrimary,
        }}
        className="flex h-full w-full items-center justify-between gap-2 border-2 px-2 shadow-[0_2px_0_rgba(43,24,16,0.18)] sm:px-3"
      >
        <div className="min-w-0 truncate text-sm font-bold sm:text-base">
          <strong style={{ color: theme.palette.accent }}>{summary}</strong>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onBackStep}
            className={`cursor-pointer border px-2 py-0.5 text-sm font-semibold sm:text-base ${
              isLight
                ? "border-[#1D4ED8] bg-sky-50 text-[#1E3A8A] hover:bg-sky-100"
                : "border-cyan-300/70 bg-black/50 text-cyan-200 hover:bg-cyan-500/20"
            }`}
          >
            Đổi
          </button>
          <button
            type="button"
            onClick={onCancel}
            className={`cursor-pointer border px-2 py-0.5 text-sm font-semibold sm:text-base ${
              isLight
                ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                : "border-white/40 bg-black/50 text-white hover:bg-white/10"
            }`}
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer border-2 border-[#14532D] bg-[#157347] px-2.5 py-0.5 text-sm font-bold text-white shadow-[0_2px_0_rgba(43,24,16,0.22)] hover:brightness-110 sm:px-4 sm:text-base"
          >
            Đánh lá này
          </button>
        </div>
      </div>
    );
  }

  return null;
}
