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

  // 1. Đánh trực tiếp (9 lá thường hoặc Chó/Gà/Mèo khi không có mục tiêu)
  if (step.phase === "confirm_direct") {
    return (
      <div className="flex h-full w-full items-center justify-between gap-2 border-2 border-amber-300 bg-black/70 px-2 sm:px-3">
        <div className="min-w-0 truncate text-sm sm:text-lg">
          <strong style={{ color: theme.palette.accent }}>
            {cardMeta.name}
          </strong>
          {step.noTargetReason && (
            <span className="ml-1.5 hidden text-xs text-amber-200/80 sm:inline sm:text-sm">
              ({step.noTargetReason})
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer border border-white/40 bg-black/50 px-2 py-0.5 text-sm hover:bg-white/10 sm:px-3 sm:text-base"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer border-2 border-emerald-300 bg-emerald-600 px-2.5 py-0.5 text-sm font-bold text-white shadow-[2px_2px_0_0_#000] hover:bg-emerald-500 sm:px-4 sm:text-lg"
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
      <div className="flex h-full w-full items-center justify-between gap-2 border-2 border-cyan-300 bg-cyan-950/80 px-2 sm:px-3">
        <div className="min-w-0 truncate text-sm text-cyan-100 sm:text-lg">
          <span className="mr-1.5 inline-block animate-pulse text-cyan-300">
            ◎
          </span>
          <strong>{promptText}</strong>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {step.mode === "mimic_banish" && (
            <button
              type="button"
              onClick={onBackStep}
              className="cursor-pointer border border-cyan-300/70 bg-black/50 px-2 py-0.5 text-sm text-cyan-200 hover:bg-cyan-500/20 sm:px-3 sm:text-base"
            >
              Chọn lại
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer border border-white/40 bg-black/50 px-2 py-0.5 text-sm hover:bg-white/10 sm:px-3 sm:text-base"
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
      <div className="flex h-full w-full items-center justify-between gap-2 border-2 border-amber-300 bg-black/80 px-2 sm:px-3">
        <div className="min-w-0 truncate text-sm sm:text-lg">
          <strong style={{ color: theme.palette.accent }}>{summary}</strong>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onBackStep}
            className="cursor-pointer border border-cyan-300/70 bg-black/50 px-2 py-0.5 text-sm text-cyan-200 hover:bg-cyan-500/20 sm:text-base"
          >
            Đổi
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer border border-white/40 bg-black/50 px-2 py-0.5 text-sm hover:bg-white/10 sm:text-base"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="cursor-pointer border-2 border-emerald-300 bg-emerald-600 px-2.5 py-0.5 text-sm font-bold text-white shadow-[2px_2px_0_0_#000] hover:bg-emerald-500 sm:px-4 sm:text-lg"
          >
            Đánh lá này
          </button>
        </div>
      </div>
    );
  }

  return null;
}
