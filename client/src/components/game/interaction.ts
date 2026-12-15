import {
  getValidActionsForCard,
  type ActionPayload,
  type CardInstance,
  type GameState,
} from "@game/shared";

export type SelectionStep =
  | { phase: "idle" }
  | {
      phase: "confirm_direct";
      card: CardInstance;
      noTargetReason?: string;
    }
  | {
      phase: "choose_jump";
      card: CardInstance;
      allowedSteps: (1 | 2)[];
      selectedSteps: 1 | 2 | null;
      mimicTarget?: CardInstance;
    }
  | {
      phase: "choose_queue_target";
      card: CardInstance;
      mode: "banish" | "mimic" | "mimic_banish";
      validTargetIds: string[];
      mimicTarget?: CardInstance;
    }
  | {
      phase: "confirm_action";
      card: CardInstance;
      action: ActionPayload;
      targetCardId: string;
      mimicTarget?: CardInstance;
      mode: "banish" | "mimic" | "mimic_banish";
    };

export function areActionsEqual(
  a: ActionPayload | undefined,
  b: ActionPayload | undefined,
): boolean {
  if (!a && !b) return true;
  if (!a || !b || a.kind !== b.kind) return false;

  if (a.kind === "jump" && b.kind === "jump") {
    return a.steps === b.steps;
  }
  if (a.kind === "banish_target" && b.kind === "banish_target") {
    return a.targetCardId === b.targetCardId;
  }
  if (a.kind === "mimic" && b.kind === "mimic") {
    if (a.targetCardId !== b.targetCardId) return false;
    return areActionsEqual(a.subAction, b.subAction);
  }
  return false;
}

/**
 * Hàng rào kiểm tra cuối cùng trước khi gọi playTurn():
 * Đảm bảo action luôn khớp 100% với danh sách hợp lệ của Game Engine.
 */
export function isActionAllowed(
  state: GameState,
  card: CardInstance,
  action: ActionPayload | undefined,
): boolean {
  const validActions = getValidActionsForCard(state, card);
  if (validActions.length === 0) {
    return action === undefined;
  }
  if (!action) return false;
  return validActions.some((candidate) => areActionsEqual(candidate, action));
}

/**
 * Bắt đầu chọn 1 lá trên tay -> tự động định tuyến sang bước tương ứng.
 */
export function startCardSelection(
  state: GameState,
  card: CardInstance,
): SelectionStep {
  const validActions = getValidActionsForCard(state, card);

  // Các lá không cần chọn mục tiêu (hoặc Chó/Gà/Mèo khi hàng không có mục tiêu hợp lệ)
  if (validActions.length === 0) {
    let noTargetReason: string | undefined;
    if (card.roleId === "03_jumper") {
      noTargetReason = "Hàng đang trống — đánh thẳng không cần nhảy.";
    } else if (card.roleId === "02_banisher") {
      noTargetReason = "Hàng đang trống — không có mục tiêu để đuổi.";
    } else if (card.roleId === "05_mimic") {
      noTargetReason = "Không có con giáp hợp lệ để mượn chiêu — đánh thẳng.";
    }
    return { phase: "confirm_direct", card, noTargetReason };
  }

  // 03_jumper (Tuất / Chó): mở popup chọn 1 hoặc 2 ô
  if (card.roleId === "03_jumper") {
    const allowedSteps = validActions
      .filter(
        (a): a is Extract<ActionPayload, { kind: "jump" }> => a.kind === "jump",
      )
      .map((a) => a.steps);
    return {
      phase: "choose_jump",
      card,
      allowedSteps,
      selectedSteps: null,
    };
  }

  // 02_banisher (Dậu / Gà): làm sáng mọi con trong hàng chờ
  if (card.roleId === "02_banisher") {
    const validTargetIds = validActions
      .filter(
        (a): a is Extract<ActionPayload, { kind: "banish_target" }> =>
          a.kind === "banish_target",
      )
      .map((a) => a.targetCardId);
    return {
      phase: "choose_queue_target",
      card,
      mode: "banish",
      validTargetIds,
    };
  }

  // 05_mimic (Mão / Mèo): làm sáng mọi con khác không phải 05_mimic
  if (card.roleId === "05_mimic") {
    const validTargetIds = Array.from(
      new Set(
        validActions
          .filter(
            (a): a is Extract<ActionPayload, { kind: "mimic" }> =>
              a.kind === "mimic",
          )
          .map((a) => a.targetCardId),
      ),
    );
    return {
      phase: "choose_queue_target",
      card,
      mode: "mimic",
      validTargetIds,
    };
  }

  return { phase: "confirm_direct", card };
}

/**
 * Xử lý khi người chơi bấm vào 1 con giáp đang phát sáng trong hàng chờ.
 */
export function selectQueueTarget(
  state: GameState,
  step: SelectionStep,
  targetCard: CardInstance,
): SelectionStep {
  if (step.phase !== "choose_queue_target") return step;
  if (!step.validTargetIds.includes(targetCard.id)) return step;

  // Dậu (02_banisher) chọn xong con cần đuổi -> sang bước xác nhận
  if (step.mode === "banish") {
    return {
      phase: "confirm_action",
      card: step.card,
      mode: "banish",
      targetCardId: targetCard.id,
      action: { kind: "banish_target", targetCardId: targetCard.id },
    };
  }

  // Mão (05_mimic) đang ở bước phụ sau khi nhại Dậu -> chọn xong con cần đuổi
  if (step.mode === "mimic_banish" && step.mimicTarget) {
    return {
      phase: "confirm_action",
      card: step.card,
      mode: "mimic_banish",
      mimicTarget: step.mimicTarget,
      targetCardId: targetCard.id,
      action: {
        kind: "mimic",
        targetCardId: step.mimicTarget.id,
        subAction: { kind: "banish_target", targetCardId: targetCard.id },
      },
    };
  }

  // Mão (05_mimic) vừa chọn con để mượn chiêu
  if (step.mode === "mimic") {
    const validActions = getValidActionsForCard(state, step.card);

    // Case đặc biệt 1: Mão nhại Tuất (03_jumper) -> mở popup chọn nhảy 1/2 ô
    if (targetCard.roleId === "03_jumper") {
      const allowedSteps = validActions
        .filter(
          (a): a is Extract<ActionPayload, { kind: "mimic" }> =>
            a.kind === "mimic" &&
            a.targetCardId === targetCard.id &&
            a.subAction?.kind === "jump",
        )
        .map((a) => (a.subAction as { kind: "jump"; steps: 1 | 2 }).steps);

      return {
        phase: "choose_jump",
        card: step.card,
        allowedSteps,
        selectedSteps: null,
        mimicTarget: targetCard,
      };
    }

    // Case đặc biệt 2: Mão nhại Dậu (02_banisher) -> sang bước chọn phụ trên hàng chờ
    if (targetCard.roleId === "02_banisher") {
      const validBanishIds = validActions
        .filter(
          (a): a is Extract<ActionPayload, { kind: "mimic" }> =>
            a.kind === "mimic" &&
            a.targetCardId === targetCard.id &&
            a.subAction?.kind === "banish_target",
        )
        .map(
          (a) =>
            (a.subAction as { kind: "banish_target"; targetCardId: string })
              .targetCardId,
        );

      return {
        phase: "choose_queue_target",
        card: step.card,
        mode: "mimic_banish",
        mimicTarget: targetCard,
        validTargetIds: validBanishIds,
      };
    }

    // Nhại các con khác -> sang bước xác nhận ngay
    return {
      phase: "confirm_action",
      card: step.card,
      mode: "mimic",
      targetCardId: targetCard.id,
      action: { kind: "mimic", targetCardId: targetCard.id },
    };
  }

  return step;
}

/**
 * Tạo ActionPayload từ bước choose_jump sau khi đã chọn 1 hoặc 2 ô.
 */
export function buildJumpAction(
  step: Extract<SelectionStep, { phase: "choose_jump" }>,
): ActionPayload | undefined {
  if (!step.selectedSteps) return undefined;
  if (step.mimicTarget) {
    return {
      kind: "mimic",
      targetCardId: step.mimicTarget.id,
      subAction: { kind: "jump", steps: step.selectedSteps },
    };
  }
  return { kind: "jump", steps: step.selectedSteps };
}
