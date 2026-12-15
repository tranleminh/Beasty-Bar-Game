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

type BoardMode = "local" | "sandbox";
type SandboxQueuePreset = "four" | "one" | "empty";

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

/**
 * Kịch bản Sandbox giúp test nhanh toàn bộ 12 lá bài (nhóm 0, 1, 2)
 * với 3 trạng thái hàng chờ: 4 con (Rồng/Gà/Chó/Mèo), 1 con, hoặc 0 con.
 */
function createSandboxState(
  handGroup: 0 | 1 | 2,
  queuePreset: SandboxQueuePreset,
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

  // Chia đủ 12 con giáp thành 3 nhóm (mỗi nhóm 4 lá) để test hết 12 lá
  const groupRoles = ANIMAL_ROLE_IDS.slice(handGroup * 4, handGroup * 4 + 4);
  const restRoles = ANIMAL_ROLE_IDS.filter((r) => !groupRoles.includes(r));

  const queueByPreset: Record<SandboxQueuePreset, CardInstance[]> = {
    empty: [],
    one: [makeCard("p2", "07_blocker", 1)],
    four: [
      makeCard("p2", "12_apex", 1), // #1 Rồng
      makeCard("p2", "02_banisher", 1), // #2 Gà (test Mão nhại Gà)
      makeCard("p2", "03_jumper", 2), // #3 Chó (test Mão nhại Chó)
      makeCard("p2", "05_mimic", 2), // #4 Mèo (test chặn Mão nhại Mão)
    ],
  };

  const queue = queueByPreset[queuePreset];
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
        return "Bị Ngựa chặn";
      case "REVERSE_QUEUE":
        return "Đảo ngược hàng";
      case "SORT_QUEUE":
        return "Sắp xếp hàng";
      case "MIMIC_TRANSFORM":
        return "Mượn chiêu";
      case "ENTER_GATE":
        return "2 con vào Cổng!";
      case "KICK":
        return "Thiên Lôi bế #5";
      case "DRAW_CARD":
        return "Rút bài";
      case "GAME_OVER":
        return "Hết trận!";
    }
  });
  return tags.join(" → ");
}

export function GameBoardPage({ onBack }: { onBack?: () => void }) {
  const { theme } = useTheme();
  const { playSfx } = useSound();
  const cardBackUrl = useThemeAsset(theme?.boardAssets?.cardBack);
  const { queueSprite, handSprite } = useResponsiveSpriteSizes();

  const [mode, setMode] = useState<BoardMode>("sandbox");
  const [sandboxGroup, setSandboxGroup] = useState<0 | 1 | 2>(2); // Mặc định mở nhóm có Mão/Tuất/Dậu/Tí
  const [sandboxQueue, setSandboxQueue] = useState<SandboxQueuePreset>("four");

  const [gameState, setGameState] = useState<GameState>(() =>
    createSandboxState(2, "four"),
  );
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [selection, setSelection] = useState<SelectionStep>({ phase: "idle" });
  const [lastTurnLog, setLastTurnLog] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspectedRole, setInspectedRole] = useState<{
    roleId: AnimalRoleId;
    ownerId?: PlayerId;
  } | null>(null);
  const [hoveredRoleId, setHoveredRoleId] = useState<AnimalRoleId | null>(null);

  if (!theme) {
    return (
      <div className="flex h-dvh items-center justify-center bg-stone-950 text-2xl text-amber-200">
        Đang tải bàn chơi...
      </div>
    );
  }

  // Ở chế độ Local Pass & Play, tay bài hiển thị theo người chơi đang tới lượt
  const viewerId: PlayerId = gameState.currentTurn;
  const opponentId: PlayerId = viewerId === "p1" ? "p2" : "p1";
  const myPlayer = gameState.players[viewerId];
  const opponent = gameState.players[opponentId];

  const cancelSelection = () => {
    setSelection({ phase: "idle" });
    setErrorMsg(null);
  };

  const switchMode = (nextMode: BoardMode) => {
    setMode(nextMode);
    cancelSelection();
    setLastTurnLog(null);
    if (nextMode === "local") {
      setGameState(createLocalMatch());
    } else {
      setGameState(createSandboxState(sandboxGroup, sandboxQueue));
    }
  };

  const cycleSandboxHand = () => {
    const nextGroup = ((sandboxGroup + 1) % 3) as 0 | 1 | 2;
    setSandboxGroup(nextGroup);
    cancelSelection();
    setGameState(createSandboxState(nextGroup, sandboxQueue));
  };

  const cycleSandboxQueue = () => {
    const order: SandboxQueuePreset[] = ["four", "one", "empty"];
    const nextPreset = order[(order.indexOf(sandboxQueue) + 1) % order.length];
    setSandboxQueue(nextPreset);
    cancelSelection();
    setGameState(createSandboxState(sandboxGroup, nextPreset));
  };

  const handleCardSelect = (card: CardInstance) => {
    if (gameState.status !== "playing") return;
    setErrorMsg(null);

    // Bấm lại vào chính lá đang chọn -> hủy chọn nhanh
    if (selection.phase !== "idle" && selection.card.id === card.id) {
      cancelSelection();
      return;
    }

    setSelection(startCardSelection(gameState, card));
  };

  const handleQueueTargetClick = (targetCard: CardInstance) => {
    setSelection((prev) => selectQueueTarget(gameState, prev, targetCard));
  };

  const handleBackStep = () => {
    if (selection.phase === "idle") return;

    // Đang ở bước xác nhận sau khi chọn mục tiêu -> quay lại chọn mục tiêu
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

    // Đang ở bước chọn phụ của Mão -> quay lại chọn con muốn mượn chiêu
    if (
      (selection.phase === "choose_queue_target" &&
        selection.mode === "mimic_banish") ||
      (selection.phase === "choose_jump" && selection.mimicTarget)
    ) {
      setSelection(startCardSelection(gameState, selection.card));
    }
  };

  const playTurnSfx = (events: readonly GameEvent[]) => {
    if (events.some((e) => e.type === "GAME_OVER")) {
      playSfx("victory");
      return;
    }
    if (events.some((e) => e.type === "ENTER_GATE")) {
      playSfx("enter_gate");
      return;
    }
    const banish = events.find((e) => e.type === "BANISH");
    if (banish && banish.type === "BANISH") {
      if (banish.style === "firecracker") {
        playSfx("firecracker");
        return;
      }
      if (banish.style === "crow") {
        playSfx("rooster_banish");
        return;
      }
      playSfx("impact");
      return;
    }
    if (events.some((e) => e.type === "SKIP_OVER")) {
      playSfx("jump");
      return;
    }
    playSfx("card_play");
  };

  const executePlay = (card: CardInstance, action?: ActionPayload) => {
    // Chặn tuyệt đối nước đi sai luật trước khi gọi engine
    if (!isActionAllowed(gameState, card, action)) {
      setErrorMsg("Nước đi không hợp lệ — vui lòng chọn lại.");
      return;
    }

    try {
      const { nextState, events } = playTurn(gameState, {
        playerId: gameState.currentTurn,
        cardId: card.id,
        action,
      });

      setGameState(nextState);
      setSelection({ phase: "idle" });
      setErrorMsg(null);
      setLastTurnLog(summarizeEvents(events));
      playTurnSfx(events);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi thực thi lượt đi");
    }
  };

  const handleConfirm = () => {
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
  const targetSelectionActive = selection.phase === "choose_queue_target";
  const validTargetIds =
    selection.phase === "choose_queue_target" ? selection.validTargetIds : [];
  const selectedTargetId =
    selection.phase === "confirm_action" ? selection.targetCardId : null;
  const mimicSourceId =
    (selection.phase === "choose_queue_target" ||
      selection.phase === "choose_jump" ||
      selection.phase === "confirm_action") &&
    selection.mimicTarget
      ? selection.mimicTarget.id
      : null;

  const queuePresetLabel: Record<SandboxQueuePreset, string> = {
    four: "Hàng: 4 con",
    one: "Hàng: 1 con",
    empty: "Hàng: Trống",
  };

  return (
    <div
      style={{
        backgroundColor: theme.palette.boardBg,
        color: theme.palette.textPrimary,
      }}
      className="flex h-dvh w-full flex-col overflow-hidden select-none"
    >
      {/* KHU VỰC 1: Thanh trên */}
      <TopBar
        state={gameState}
        viewerId={viewerId}
        speed={speed}
        onToggleSpeed={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
        onBack={onBack}
      />

      {/* Dải Đối thủ + Công cụ chuyển Ván Local / Test 12 Lá */}
      <div className="flex shrink-0 items-center justify-between gap-2 bg-black/25 px-2 py-1 text-xs sm:px-6 sm:text-base">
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

        {/* Bộ điều khiển Chế độ Local / Test 12 Lá */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => switchMode(mode === "local" ? "sandbox" : "local")}
            className="cursor-pointer border border-amber-400/60 bg-black/50 px-1.5 py-0.5 text-xs text-amber-200 hover:bg-white/10 sm:px-2 sm:text-sm"
          >
            {mode === "local" ? "Chế độ: Ván Local" : "Chế độ: Test 12 Lá"}
          </button>

          {mode === "sandbox" ? (
            <>
              <button
                type="button"
                onClick={cycleSandboxHand}
                title="Đổi 4 lá trên tay để test đủ 12 con giáp"
                className="cursor-pointer border border-cyan-400/60 bg-black/50 px-1.5 py-0.5 text-xs text-cyan-200 hover:bg-white/10 sm:px-2 sm:text-sm"
              >
                Nhóm {sandboxGroup + 1}/3
              </button>
              <button
                type="button"
                onClick={cycleSandboxQueue}
                title="Đổi trạng thái hàng chờ (4 con / 1 con / Trống)"
                className="cursor-pointer border border-white/30 bg-black/50 px-1.5 py-0.5 text-xs hover:bg-white/10 sm:px-2 sm:text-sm"
              >
                {queuePresetLabel[sandboxQueue]}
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

      {/* Luôn giữ sẵn chiều cao h-6 để sân khấu không bị giật khi hiện/ẩn log */}
      <div
        className={`flex h-6 shrink-0 items-center justify-center truncate px-3 text-center text-xs sm:text-sm ${
          errorMsg
            ? "bg-rose-950/90 text-rose-200"
            : lastTurnLog
              ? "bg-black/45 text-amber-200/90"
              : "bg-transparent text-transparent"
        }`}
      >
        {errorMsg
          ? `⚠ ${errorMsg}`
          : lastTurnLog
            ? `Lượt vừa rồi: ${lastTurnLog}`
            : "\u00A0"}
      </div>

      {/* KHU VỰC 2: Sân khấu trung tâm */}
      <QueueStage
        state={gameState}
        spriteSize={queueSprite}
        hoveredRoleId={hoveredRoleId}
        targetSelectionActive={targetSelectionActive}
        validTargetIds={validTargetIds}
        selectedTargetId={selectedTargetId}
        mimicSourceId={mimicSourceId}
        onSelectTarget={handleQueueTargetClick}
        onInspect={(roleId) => setInspectedRole({ roleId })}
        onHoverRole={setHoveredRoleId}
      />

      {/* KHU VỰC 3: Tay bài người chơi (4 lá) + Thanh xác nhận / Bộ bài */}
      <footer
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
        }}
        className="shrink-0 border-t-2 px-2 pt-1.5 pb-2 shadow-[0_-3px_0_0_#000] sm:px-4 sm:pt-2 sm:pb-3"
      >
        <div className="mx-auto max-w-3xl">
          {/* Khóa cứng chiều cao h-11 (mobile) / h-12 (PC) cho cả 2 trạng thái */}
          <div className="mb-1.5 flex h-11 items-center sm:mb-2 sm:h-12">
            {selection.phase !== "idle" && selection.phase !== "choose_jump" ? (
              <ActionBar
                state={gameState}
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
                    <span className="hidden sm:inline">{myPlayer.name}:</span>{" "}
                    <strong>{myPlayer.hand.length}</strong>/4
                  </span>
                </div>

                <span className="min-w-0 truncate text-right text-xs opacity-75 sm:text-sm">
                  Chạm bài để đánh · Bấm &ldquo;?&rdquo; để xem chiêu
                </span>
              </div>
            )}
          </div>

          {/* 4 Lá bài trên tay */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
            {myPlayer.hand.map((card) => (
              <HandCard
                key={card.id}
                card={card}
                spriteSize={handSprite}
                selected={selectedCardId === card.id}
                disabled={gameState.status !== "playing"}
                onSelect={handleCardSelect}
                onInspect={(roleId) =>
                  setInspectedRole({ roleId, ownerId: card.ownerId })
                }
                onHoverRole={setHoveredRoleId}
              />
            ))}
          </div>
        </div>
      </footer>

      {/* Popup chọn bước nhảy [Nhảy 1 ô] / [Nhảy 2 ô] */}
      <JumpChoiceModal
        step={selection.phase === "choose_jump" ? selection : null}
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

      {/* Popup Kết Thúc Trận Đấu (khi chơi hết 24 lá ở Ván Local) */}
      {gameState.status === "finished" && (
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
