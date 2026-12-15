import { useEffect, useState } from "react";
import {
  ANIMAL_ROLE_IDS,
  createGame,
  playTurn,
  type ActionPayload,
  type AnimalRoleId,
  type CardInstance,
  type GameEvent,
  type GameState,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { useThemeAsset } from "../theme/useThemeAsset";
import { useSound } from "../audio/SoundContext";
import { TopBar, type PlaybackSpeed } from "../components/game/TopBar";
import { QueueStage } from "../components/game/QueueStage";
import { HandCard } from "../components/game/HandCard";
import { CardDetailModal } from "../components/game/CardDetailModal";
import { ActionBar } from "../components/game/ActionBar";
import { JumpChoiceModal } from "../components/game/JumpChoiceModal";
import {
  buildJumpAction,
  isActionAllowed,
  selectQueueTarget,
  startCardSelection,
  type SelectionStep,
} from "../components/game/interaction";
import { useAnimationPlayer } from "../components/game/useAnimationPlayer";

type BoardMode = "local" | "sandbox";
type SandboxPreset = "combo_7" | "combo_tiger" | "four" | "one" | "empty";

function useResponsiveSpriteSizes() {
  const [width, setWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024,
  );

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (width >= 1280) {
    return { queueSprite: 96, handSprite: 64 };
  }
  if (width >= 768) {
    return { queueSprite: 64, handSprite: 48 };
  }
  return { queueSprite: 48, handSprite: 48 };
}

function createLocalMatch(): GameState {
  return createGame({
    gameId: `local-${Date.now()}`,
    player1Name: "Người chơi 1",
    player2Name: "Người chơi 2",
  });
}

function createSandboxState(
  handGroup: 0 | 1 | 2,
  preset: SandboxPreset,
): GameState {
  const makeCard = (
    ownerId: PlayerId,
    roleId: AnimalRoleId,
    playedOnTurn: number | null = null,
  ): CardInstance => ({
    id: `${ownerId}_${roleId}`,
    ownerId,
    roleId,
    playedOnTurn,
  });

  // Kịch bản Combo 1 lượt (7 events): Đánh Hợi (06_reverser) -> Đảo hàng -> Sửu húc -> Mùi nhảy -> 2 con vào Cổng -> Thiên Lôi đá Dậu
  if (preset === "combo_7") {
    return {
      gameId: "sandbox-combo-7",
      status: "playing",
      turnNumber: 5,
      currentTurn: "p1",
      players: {
        p1: {
          id: "p1",
          name: "Test P1",
          hand: [
            makeCard("p1", "06_reverser"), // Đánh lá này để xem trọn chuỗi 7 bước!
            makeCard("p1", "01_disruptor"),
            makeCard("p1", "03_jumper"),
            makeCard("p1", "05_mimic"),
          ],
          deck: [makeCard("p1", "12_apex"), makeCard("p1", "09_sorter")],
        },
        p2: {
          id: "p2",
          name: "Test P2",
          hand: [
            makeCard("p2", "10_predator"),
            makeCard("p2", "04_swarm"),
            makeCard("p2", "03_jumper"),
            makeCard("p2", "01_disruptor"),
          ],
          deck: [makeCard("p2", "12_apex")],
        },
      },
      queue: [
        makeCard("p2", "02_banisher", 1), // #1 Dậu -> sau khi đảo sẽ rơi xuống #5 và bị Thiên Lôi bế
        makeCard("p1", "08_stepper", 1), // #2 Mùi -> nhảy vượt Ngọ ở Pha 2
        makeCard("p2", "07_blocker", 2), // #3 Ngọ
        makeCard("p2", "11_charger", 2), // #4 Sửu -> húc vượt Hợi lên #1 ở Pha 2
      ],
      gateZone: [],
      banishedZone: [],
      winner: null,
      scores: {
        p1: { animalCount: 0, totalPoints: 0 },
        p2: { animalCount: 0, totalPoints: 0 },
      },
    };
  }

  // Kịch bản Combo Hổ + VFX: Đánh Dần (10_predator) ăn 2 con rồi bị Ngọ chặn (dấu X đỏ); có sẵn Tí/Mão/Tuất
  if (preset === "combo_tiger") {
    return {
      gameId: "sandbox-combo-tiger",
      status: "playing",
      turnNumber: 4,
      currentTurn: "p1",
      players: {
        p1: {
          id: "p1",
          name: "Test P1",
          hand: [
            makeCard("p1", "10_predator"), // Đánh Hổ -> ăn Khỉ & Dậu rồi bị Ngọ chặn!
            makeCard("p1", "01_disruptor"),
            makeCard("p1", "05_mimic"),
            makeCard("p1", "03_jumper"),
          ],
          deck: [makeCard("p1", "12_apex"), makeCard("p1", "06_reverser")],
        },
        p2: {
          id: "p2",
          name: "Test P2",
          hand: [
            makeCard("p2", "11_charger"),
            makeCard("p2", "09_sorter"),
            makeCard("p2", "08_stepper"),
            makeCard("p2", "06_reverser"),
          ],
          deck: [makeCard("p2", "12_apex")],
        },
      },
      queue: [
        makeCard("p2", "07_blocker", 1), // #1 Ngọ đứng chặn Hổ
        makeCard("p2", "04_swarm", 1), // #2 Khỉ (bị Hổ đuổi)
        makeCard("p2", "02_banisher", 2), // #3 Dậu (bị Hổ đuổi)
      ],
      gateZone: [],
      banishedZone: [],
      winner: null,
      scores: {
        p1: { animalCount: 0, totalPoints: 0 },
        p2: { animalCount: 0, totalPoints: 0 },
      },
    };
  }

  const groupRoles = ANIMAL_ROLE_IDS.slice(handGroup * 4, handGroup * 4 + 4);
  const restRoles = ANIMAL_ROLE_IDS.filter((r) => !groupRoles.includes(r));

  const queueByPreset: Record<"four" | "one" | "empty", CardInstance[]> = {
    empty: [],
    one: [makeCard("p2", "07_blocker", 1)],
    four: [
      makeCard("p2", "12_apex", 1),
      makeCard("p2", "02_banisher", 1),
      makeCard("p2", "03_jumper", 2),
      makeCard("p2", "05_mimic", 2),
    ],
  };

  const queue = queueByPreset[preset];
  const usedP2Roles = new Set(queue.map((c) => c.roleId));
  const p2Remaining = ANIMAL_ROLE_IDS.filter((r) => !usedP2Roles.has(r));

  return {
    gameId: "sandbox-12-cards",
    status: "playing",
    turnNumber: 3,
    currentTurn: "p1",
    players: {
      p1: {
        id: "p1",
        name: "Test P1",
        hand: groupRoles.map((r) => makeCard("p1", r, null)),
        deck: restRoles.map((r) => makeCard("p1", r, null)),
      },
      p2: {
        id: "p2",
        name: "Test P2",
        hand: p2Remaining.slice(0, 4).map((r) => makeCard("p2", r, null)),
        deck: p2Remaining.slice(4).map((r) => makeCard("p2", r, null)),
      },
    },
    queue,
    gateZone: [],
    banishedZone: [],
    winner: null,
    scores: {
      p1: { animalCount: 0, totalPoints: 0 },
      p2: { animalCount: 0, totalPoints: 0 },
    },
  };
}

function summarizeEvents(events: readonly GameEvent[]): string {
  const tags = events.map((e) => {
    switch (e.type) {
      case "CARD_PLAYED":
        return "Đặt bài";
      case "MOVE_POSITION":
        return "Di chuyển";
      case "SKIP_OVER":
        return "Nhảy vượt";
      case "BANISH":
        return `Đuổi ${e.targetCardIds.length} con`;
      case "BLOCKED":
        return "Bị chặn";
      case "REVERSE_QUEUE":
        return "Đảo hàng";
      case "SORT_QUEUE":
        return "Sắp xếp";
      case "MIMIC_TRANSFORM":
        return "Mượn chiêu";
      case "ENTER_GATE":
        return "Vào Cổng!";
      case "KICK":
        return "Đá #5";
      case "DRAW_CARD":
        return "Rút bài";
      case "GAME_OVER":
        return "Hết trận!";
    }
  });
  return tags.join(" → ");
}

const PRESET_ORDER: SandboxPreset[] = [
  "combo_7",
  "combo_tiger",
  "four",
  "one",
  "empty",
];

const PRESET_LABEL: Record<SandboxPreset, string> = {
  combo_7: "Combo 7 bước",
  combo_tiger: "Combo Hổ & VFX",
  four: "Hàng: 4 con",
  one: "Hàng: 1 con",
  empty: "Hàng: Trống",
};

export function GameBoardPage({ onBack }: { onBack?: () => void }) {
  const { theme } = useTheme();
  const { playSfx } = useSound();
  const cardBackUrl = useThemeAsset(theme?.boardAssets?.cardBack);
  const { queueSprite, handSprite } = useResponsiveSpriteSizes();

  const [mode, setMode] = useState<BoardMode>("sandbox");
  const [sandboxGroup, setSandboxGroup] = useState<0 | 1 | 2>(2);
  const [sandboxPreset, setSandboxPreset] = useState<SandboxPreset>("combo_7");

  const [gameState, setGameState] = useState<GameState>(() =>
    createSandboxState(2, "combo_7"),
  );
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [selection, setSelection] = useState<SelectionStep>({ phase: "idle" });
  const [lastTurnLog, setLastTurnLog] = useState<string | null>(
    "Mẹo test 3.3: Đánh lá Hợi (6) để xem trọn chuỗi 7 bước liên hoàn!",
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspectedRole, setInspectedRole] = useState<{
    roleId: AnimalRoleId;
    ownerId?: PlayerId;
  } | null>(null);
  const [hoveredRoleId, setHoveredRoleId] = useState<AnimalRoleId | null>(null);

  const {
    displayState,
    isAnimating,
    animFx,
    playTurnSequence,
    cancelAnimation,
  } = useAnimationPlayer({
    initialState: gameState,
    speed,
    theme,
    playSfx,
  });

  if (!theme) {
    return (
      <div className="flex h-dvh items-center justify-center bg-stone-950 text-2xl text-amber-200">
        Đang tải bàn chơi...
      </div>
    );
  }

  // Luôn render theo displayState để tay bài & điểm số cập nhật đúng nhịp animation
  const viewerId: PlayerId = displayState.currentTurn;
  const opponentId: PlayerId = viewerId === "p1" ? "p2" : "p1";
  const myPlayer = displayState.players[viewerId];
  const opponent = displayState.players[opponentId];

  const cancelSelection = () => {
    setSelection({ phase: "idle" });
    setErrorMsg(null);
  };

  const applyFreshState = (next: GameState, hintLog: string | null = null) => {
    cancelAnimation(next);
    setGameState(next);
    cancelSelection();
    setLastTurnLog(hintLog);
  };

  const switchMode = (nextMode: BoardMode) => {
    setMode(nextMode);
    if (nextMode === "local") {
      applyFreshState(createLocalMatch(), null);
    } else {
      const hint =
        sandboxPreset === "combo_7"
          ? "Mẹo test 3.3: Đánh lá Hợi (6) để xem trọn chuỗi 7 bước liên hoàn!"
          : sandboxPreset === "combo_tiger"
            ? "Mẹo test 3.3: Đánh lá Dần (10) để xem Hổ ăn 2 con rồi bị Ngọ chặn!"
            : null;
      applyFreshState(createSandboxState(sandboxGroup, sandboxPreset), hint);
    }
  };

  const cycleSandboxHand = () => {
    const nextGroup = ((sandboxGroup + 1) % 3) as 0 | 1 | 2;
    const nextPreset: SandboxPreset =
      sandboxPreset === "combo_7" || sandboxPreset === "combo_tiger"
        ? "four"
        : sandboxPreset;
    setSandboxGroup(nextGroup);
    setSandboxPreset(nextPreset);
    applyFreshState(createSandboxState(nextGroup, nextPreset), null);
  };

  const cycleSandboxPreset = () => {
    const nextPreset =
      PRESET_ORDER[
        (PRESET_ORDER.indexOf(sandboxPreset) + 1) % PRESET_ORDER.length
      ];
    setSandboxPreset(nextPreset);
    const hint =
      nextPreset === "combo_7"
        ? "Mẹo test 3.3: Đánh lá Hợi (6) để xem trọn chuỗi 7 bước liên hoàn!"
        : nextPreset === "combo_tiger"
          ? "Mẹo test 3.3: Đánh lá Dần (10) để xem Hổ ăn 2 con rồi bị Ngọ chặn!"
          : null;
    applyFreshState(createSandboxState(sandboxGroup, nextPreset), hint);
  };

  const handleCardSelect = (card: CardInstance) => {
    if (isAnimating || gameState.status !== "playing") return;
    setErrorMsg(null);

    if (selection.phase !== "idle" && selection.card.id === card.id) {
      cancelSelection();
      return;
    }

    setSelection(startCardSelection(gameState, card));
  };

  const handleQueueTargetClick = (targetCard: CardInstance) => {
    if (isAnimating) return;
    setSelection((prev) => selectQueueTarget(gameState, prev, targetCard));
  };

  const handleBackStep = () => {
    if (isAnimating || selection.phase === "idle") return;

    if (selection.phase === "confirm_action") {
      if (selection.mode === "mimic_banish" && selection.mimicTarget) {
        setSelection(
          selectQueueTarget(
            gameState,
            startCardSelection(gameState, selection.card),
            selection.mimicTarget,
          ),
        );
        return;
      }
      setSelection(startCardSelection(gameState, selection.card));
      return;
    }

    if (
      (selection.phase === "choose_queue_target" &&
        selection.mode === "mimic_banish") ||
      (selection.phase === "choose_jump" && selection.mimicTarget)
    ) {
      setSelection(startCardSelection(gameState, selection.card));
    }
  };

  const executePlay = (card: CardInstance, action?: ActionPayload) => {
    if (isAnimating) return;

    if (!isActionAllowed(gameState, card, action)) {
      setErrorMsg("Nước đi không hợp lệ — vui lòng chọn lại.");
      return;
    }

    try {
      const prevState = gameState;
      const { nextState, events } = playTurn(prevState, {
        playerId: prevState.currentTurn,
        cardId: card.id,
        action,
      });

      setSelection({ phase: "idle" });
      setErrorMsg(null);
      setGameState(nextState);

      // Phát lần lượt từng event với Framer Motion + VFX + SFX; khóa input tới khi xong
      void playTurnSequence(prevState, nextState, events, () => {
        setLastTurnLog(summarizeEvents(events));
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi thực thi lượt đi");
    }
  };

  const handleConfirm = () => {
    if (isAnimating) return;
    if (selection.phase === "confirm_direct") {
      executePlay(selection.card, undefined);
      return;
    }
    if (selection.phase === "confirm_action") {
      executePlay(selection.card, selection.action);
      return;
    }
    if (selection.phase === "choose_jump") {
      const action = buildJumpAction(selection);
      if (action) {
        executePlay(selection.card, action);
      }
    }
  };

  const selectedCardId = selection.phase === "idle" ? null : selection.card.id;
  const targetSelectionActive =
    !isAnimating && selection.phase === "choose_queue_target";
  const validTargetIds =
    !isAnimating && selection.phase === "choose_queue_target"
      ? selection.validTargetIds
      : [];
  const selectedTargetId =
    !isAnimating && selection.phase === "confirm_action"
      ? selection.targetCardId
      : null;
  const mimicSourceId =
    !isAnimating &&
    (selection.phase === "choose_queue_target" ||
      selection.phase === "choose_jump" ||
      selection.phase === "confirm_action") &&
    selection.mimicTarget
      ? selection.mimicTarget.id
      : null;

  const isCustomCombo =
    sandboxPreset === "combo_7" || sandboxPreset === "combo_tiger";

  return (
    <div
      style={{
        backgroundColor: theme.palette.boardBg,
        color: theme.palette.textPrimary,
      }}
      className="flex h-dvh w-full flex-col overflow-hidden select-none"
    >
      {/* KHU VỰC 1: Thanh trên (nút 1x/1.5x đổi tốc độ được ngay cả lúc đang chạy animation) */}
      <TopBar
        state={displayState}
        viewerId={viewerId}
        speed={speed}
        onToggleSpeed={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
        onBack={onBack}
      />

      {/* Dải Đối thủ + Công cụ chuyển Ván Local / Test Combo */}
      <div className="flex h-8 shrink-0 items-center justify-between gap-2 bg-black/25 px-2 text-xs sm:h-9 sm:px-6 sm:text-base">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span
            style={{
              backgroundColor:
                opponentId === "p1"
                  ? theme.palette.p1Color
                  : theme.palette.p2Color,
            }}
            className="shrink-0 px-1.5 text-xs text-white"
          >
            {opponent.name}
          </span>
          <div className="hidden items-center gap-1 sm:flex">
            {opponent.hand.map((c) =>
              cardBackUrl ? (
                <img
                  key={c.id}
                  src={cardBackUrl}
                  alt="Bài úp"
                  className="pixelated h-6 w-4 object-contain"
                />
              ) : (
                <div
                  key={c.id}
                  className="h-5 w-3.5 border border-amber-300/60 bg-red-900"
                />
              ),
            )}
          </div>
          <span className="truncate opacity-80">
            Tay: <strong>{opponent.hand.length}</strong> · Bộ:{" "}
            <strong>{opponent.deck.length}</strong>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => switchMode(mode === "local" ? "sandbox" : "local")}
            className="cursor-pointer border border-amber-400/60 bg-black/50 px-1.5 py-0.5 text-xs text-amber-200 hover:bg-white/10 sm:px-2 sm:text-sm"
          >
            {mode === "local" ? "Chế độ: Ván Local" : "Chế độ: Sandbox"}
          </button>

          {mode === "sandbox" ? (
            <>
              <button
                type="button"
                onClick={cycleSandboxPreset}
                title="Đổi kịch bản test (Combo 7 bước / Combo Hổ / 4 con / 1 con / Trống)"
                className="cursor-pointer border border-emerald-400/60 bg-black/50 px-1.5 py-0.5 text-xs text-emerald-200 hover:bg-white/10 sm:px-2 sm:text-sm"
              >
                {PRESET_LABEL[sandboxPreset]}
              </button>
              {!isCustomCombo && (
                <button
                  type="button"
                  onClick={cycleSandboxHand}
                  title="Đổi 4 lá trên tay để test đủ 12 con giáp"
                  className="cursor-pointer border border-cyan-400/60 bg-black/50 px-1.5 py-0.5 text-xs text-cyan-200 hover:bg-white/10 sm:px-2 sm:text-sm"
                >
                  Nhóm {sandboxGroup + 1}/3
                </button>
              )}
              <button
                type="button"
                onClick={() => switchMode("sandbox")}
                title="Đặt lại kịch bản hiện tại để chạy lại"
                className="cursor-pointer border border-white/30 bg-black/50 px-1.5 py-0.5 text-xs hover:bg-white/10 sm:px-2 sm:text-sm"
              >
                ↺
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => switchMode("local")}
              className="cursor-pointer border border-white/30 bg-black/50 px-1.5 py-0.5 text-xs hover:bg-white/10 sm:px-2 sm:text-sm"
            >
              Ván mới
            </button>
          )}
        </div>
      </div>

      {/* Thanh thông báo cố định h-6 (hiển thị diễn biến từng bước khi đang chạy animation, không làm giật sân khấu) */}
      <div
        className={`flex h-6 shrink-0 items-center justify-center truncate px-3 text-center text-xs transition-colors sm:text-sm ${
          errorMsg
            ? "bg-rose-950/90 text-rose-200"
            : animFx.bannerText
              ? "bg-amber-500/25 font-bold text-amber-200"
              : lastTurnLog
                ? "bg-black/45 text-amber-200/90"
                : "bg-transparent text-transparent"
        }`}
      >
        {errorMsg
          ? `⚠ ${errorMsg}`
          : animFx.bannerText
            ? `▶ ${animFx.bannerText}`
            : lastTurnLog
              ? lastTurnLog
              : "\u00A0"}
      </div>

      {/* KHU VỰC 2: Sân khấu trung tâm */}
      <QueueStage
        state={displayState}
        spriteSize={queueSprite}
        speed={speed}
        animFx={animFx}
        isAnimating={isAnimating}
        hoveredRoleId={hoveredRoleId}
        targetSelectionActive={targetSelectionActive}
        validTargetIds={validTargetIds}
        selectedTargetId={selectedTargetId}
        mimicSourceId={mimicSourceId}
        onSelectTarget={handleQueueTargetClick}
        onInspect={(roleId) => setInspectedRole({ roleId })}
        onHoverRole={setHoveredRoleId}
      />

      {/* KHU VỰC 3: Tay bài người chơi (khóa thao tác trong lúc đang diễn hoạt) */}
      <footer
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
        }}
        className="shrink-0 border-t-2 px-2 pt-1.5 pb-2 shadow-[0_-3px_0_0_#000] sm:px-4 sm:pt-2 sm:pb-3"
      >
        <div className="mx-auto max-w-3xl">
          {/* Khóa cứng chiều cao h-11 / sm:h-12 để sân khấu luôn đứng yên tuyệt đối */}
          <div className="mb-1.5 flex h-11 items-center sm:mb-2 sm:h-12">
            {isAnimating ? (
              <div className="flex h-full w-full items-center justify-center gap-2 border-2 border-amber-400/70 bg-black/60 px-3 text-sm text-amber-200 sm:text-lg">
                <span className="inline-block h-2.5 w-2.5 animate-ping rounded-full bg-amber-300" />
                <span>
                  Đang diễn hoạt ({speed}x) — vui lòng chờ xong lượt...
                </span>
              </div>
            ) : selection.phase !== "idle" &&
              selection.phase !== "choose_jump" ? (
              <ActionBar
                state={displayState}
                step={selection}
                onConfirm={handleConfirm}
                onBackStep={handleBackStep}
                onCancel={cancelSelection}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-between gap-2 text-sm sm:text-base">
                <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <div className="flex items-center gap-1.5 border border-amber-400/50 bg-black/45 px-2 py-0.5">
                    {cardBackUrl ? (
                      <img
                        src={cardBackUrl}
                        alt="Bộ bài"
                        className="pixelated h-5 w-3.5 object-contain"
                      />
                    ) : (
                      <span className="inline-block h-4 w-3 border border-amber-300 bg-red-800" />
                    )}
                    <span>
                      Bộ còn: <strong>{myPlayer.deck.length}</strong>
                    </span>
                  </div>
                  <span className="opacity-80">
                    <span className="sm:hidden">{viewerId.toUpperCase()}:</span>
                    <span className="hidden sm:inline">
                      {myPlayer.name}:
                    </span>{" "}
                    <strong>{myPlayer.hand.length}</strong>/4
                  </span>
                </div>

                <span className="min-w-0 truncate text-right text-xs opacity-75 sm:text-sm">
                  Chạm bài để đánh · Bấm &ldquo;?&rdquo; để xem chiêu
                </span>
              </div>
            )}
          </div>

          {/* Khóa cứng chiều cao theo 3 mốc kích thước sprite để khung không bao giờ co khi hết bài */}
          <div className="grid h-[130px] grid-cols-4 gap-1.5 sm:h-[150px] sm:gap-3 xl:h-[168px]">
            {myPlayer.hand.length === 0 ? (
              <div className="col-span-4 flex h-full items-center justify-center border-2 border-dashed border-white/20 bg-black/25 text-base text-amber-200/70 sm:text-xl">
                Đã đánh hết bài trên tay
              </div>
            ) : (
              Array.from({ length: 4 }).map((_, slotIdx) => {
                const card = myPlayer.hand[slotIdx];
                if (!card) {
                  return (
                    <div
                      key={`empty-slot-${slotIdx}`}
                      className="flex h-full items-center justify-center border-2 border-dashed border-white/15 bg-black/20 text-xs text-white/30 sm:text-sm"
                    >
                      Trống
                    </div>
                  );
                }

                return (
                  <HandCard
                    key={card.id}
                    card={card}
                    spriteSize={handSprite}
                    selected={!isAnimating && selectedCardId === card.id}
                    disabled={isAnimating || displayState.status !== "playing"}
                    onSelect={handleCardSelect}
                    onInspect={(roleId) =>
                      setInspectedRole({ roleId, ownerId: card.ownerId })
                    }
                    onHoverRole={setHoveredRoleId}
                  />
                );
              })
            )}
          </div>
        </div>
      </footer>

      {/* Popup chọn bước nhảy */}
      <JumpChoiceModal
        step={
          !isAnimating && selection.phase === "choose_jump" ? selection : null
        }
        onSelectSteps={(steps) =>
          setSelection((prev) =>
            prev.phase === "choose_jump"
              ? { ...prev, selectedSteps: steps }
              : prev,
          )
        }
        onConfirm={handleConfirm}
        onBackToMimic={handleBackStep}
        onCancel={cancelSelection}
      />

      {/* Popup xem chi tiết con thú */}
      <CardDetailModal
        roleId={inspectedRole?.roleId ?? null}
        ownerId={inspectedRole?.ownerId}
        onClose={() => setInspectedRole(null)}
      />

      {/* Popup Kết Thúc Trận Đấu (chỉ hiện sau khi diễn hoạt lượt cuối xong hẳn) */}
      {!isAnimating && gameState.status === "finished" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div
            style={{
              backgroundColor: theme.palette.panelBg,
              borderColor: theme.palette.accent,
            }}
            className="w-full max-w-sm border-4 p-5 text-center shadow-[6px_6px_0_0_#000]"
          >
            <h2
              style={{ color: theme.palette.accent }}
              className="text-4xl leading-none"
            >
              {gameState.winner === "draw"
                ? "Hòa Nhau!"
                : `${gameState.players[gameState.winner!].name} Thắng!`}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-2 text-lg">
              {(["p1", "p2"] as const).map((pid) => (
                <div
                  key={pid}
                  style={{
                    borderColor:
                      pid === "p1"
                        ? theme.palette.p1Color
                        : theme.palette.p2Color,
                  }}
                  className="border-2 bg-black/50 p-2"
                >
                  <div className="font-bold">{gameState.players[pid].name}</div>
                  <div className="text-2xl">
                    {gameState.scores[pid].animalCount} con
                  </div>
                  <div className="text-sm text-amber-300">
                    Điểm phụ: ★{gameState.scores[pid].totalPoints}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => switchMode("local")}
              style={{
                backgroundColor: theme.palette.accent,
                color: "#000",
              }}
              className="mt-5 w-full cursor-pointer border-2 border-black py-2 text-2xl font-bold shadow-[3px_3px_0_0_#000]"
            >
              Chơi Ván Mới
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
