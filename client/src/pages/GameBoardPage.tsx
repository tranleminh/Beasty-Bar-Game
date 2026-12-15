import { useEffect, useRef, useState } from "react";
import {
  ANIMAL_ROLE_IDS,
  calculateScores,
  createGame,
  playTurn,
  type ActionPayload,
  type AnimalRoleId,
  type CardInstance,
  type GameEvent,
  type GameState,
  type PlayerId,
  type RoomPublicState,
  type SanitizedGameState,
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
import { GameOverModal } from "../components/game/GameOverModal";
import { CheatsheetModal } from "../components/game/CheatsheetModal";
import {
  StageTransitionBanner,
  type BannerStage,
} from "../components/game/StageTransitionBanner";
import {
  getGameStage,
  STAGE_ORDER,
  type GameStage,
} from "../utils/gameStage";
import {
  buildJumpAction,
  isActionAllowed,
  selectQueueTarget,
  startCardSelection,
  type SelectionStep,
} from "../components/game/interaction";
import { useAnimationPlayer } from "../components/game/useAnimationPlayer";

type BoardMode = "local" | "sandbox";
type SandboxPreset =
  | "combo_7"
  | "combo_tiger"
  | "endgame"
  | "four"
  | "one"
  | "empty";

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
    gameId: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

  // Kịch bản Lượt cuối (1 lượt nữa là hết ván -> test nhanh bảng tổng kết & tính điểm phụ)
  if (preset === "endgame") {
    const gateZone: CardInstance[] = [
      makeCard("p1", "12_apex", 1),
      makeCard("p1", "01_disruptor", 3),
      makeCard("p1", "04_swarm", 5),
      makeCard("p2", "11_charger", 2),
      makeCard("p2", "10_predator", 4),
      makeCard("p2", "09_sorter", 6),
    ];
    const banishedZone: CardInstance[] = [
      makeCard("p1", "09_sorter", 7),
      makeCard("p2", "01_disruptor", 8),
      makeCard("p1", "02_banisher", 9),
      makeCard("p2", "02_banisher", 10),
    ];

    return {
      gameId: "sandbox-endgame",
      status: "playing",
      turnNumber: 24,
      currentTurn: "p1",
      players: {
        p1: {
          id: "p1",
          name: "Người chơi 1",
          hand: [makeCard("p1", "07_blocker")], // Đánh lá cuối để mở Bảng Tổng Kết ngay!
          deck: [],
        },
        p2: {
          id: "p2",
          name: "Người chơi 2",
          hand: [],
          deck: [],
        },
      },
      queue: [
        makeCard("p1", "06_reverser", 18), // #1 -> vào cổng ở lượt cuối
        makeCard("p2", "04_swarm", 19), // #2 -> vào cổng ở lượt cuối
        makeCard("p1", "03_jumper", 20),
        makeCard("p2", "06_reverser", 21),
      ],
      gateZone,
      banishedZone,
      winner: null,
      scores: calculateScores(gateZone),
    };
  }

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
            makeCard("p1", "06_reverser"),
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
        makeCard("p2", "02_banisher", 1),
        makeCard("p1", "08_stepper", 1),
        makeCard("p2", "07_blocker", 2),
        makeCard("p2", "11_charger", 2),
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
            makeCard("p1", "10_predator"),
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
        makeCard("p2", "07_blocker", 1),
        makeCard("p2", "04_swarm", 1),
        makeCard("p2", "02_banisher", 2),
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
  "endgame",
  "combo_7",
  "combo_tiger",
  "four",
  "one",
  "empty",
];

const PRESET_LABEL: Record<SandboxPreset, string> = {
  endgame: "Lượt cuối",
  combo_7: "Combo 7 bước",
  combo_tiger: "Combo Hổ & VFX",
  four: "Hàng: 4 con",
  one: "Hàng: 1 con",
  empty: "Hàng: Trống",
};

function getSandboxHint(preset: SandboxPreset): string | null {
  if (preset === "endgame") {
    return "Mẹo test 3.4: Đánh lá Ngọ (7) cuối cùng để mở Bảng Tổng Kết Tết!";
  }
  if (preset === "combo_7") {
    return "Mẹo test 3.3: Đánh lá Hợi (6) để xem trọn chuỗi 7 bước liên hoàn!";
  }
  if (preset === "combo_tiger") {
    return "Mẹo test 3.3: Đánh lá Dần (10) để xem Hổ ăn 2 con rồi bị Ngọ chặn!";
  }
  return null;
}

export interface OnlineTurnPacket {
  seq: number;
  events: GameEvent[];
  sanitizedState: SanitizedGameState;
}

export interface OnlineBoardProps {
  roomCode: string;
  playerId: PlayerId;
  room: RoomPublicState;
  sanitizedState: SanitizedGameState;
  lastTurn: OnlineTurnPacket | null;
  syncVersion?: number;
  isSocketConnected?: boolean;
  serverError: string | null;
  onClearError: () => void;
  onPlayCard: (cardId: string, action?: ActionPayload) => void;
  onRematch: () => void;
  onLeaveRoom: () => void;
}

function makeHiddenCards(
  ownerId: PlayerId,
  zone: "hand" | "deck",
  count: number,
): CardInstance[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `__hidden_${zone}_${ownerId}_${idx}`,
    ownerId,
    roleId: "07_blocker",
    playedOnTurn: null,
  }));
}

function hydrateSanitizedState(sanitized: SanitizedGameState): GameState {
  const buildPlayer = (pid: PlayerId) => {
    const p = sanitized.players[pid];
    return {
      id: p.id,
      name: p.name,
      hand:
        pid === sanitized.viewerId && p.hand
          ? p.hand.map((c) => ({ ...c }))
          : makeHiddenCards(pid, "hand", p.handCount),
      deck: makeHiddenCards(pid, "deck", p.deckCount),
    };
  };

  return {
    gameId: sanitized.gameId,
    status: sanitized.status,
    turnNumber: sanitized.turnNumber,
    currentTurn: sanitized.currentTurn,
    players: {
      p1: buildPlayer("p1"),
      p2: buildPlayer("p2"),
    },
    queue: sanitized.queue.map((c) => ({ ...c })),
    gateZone: sanitized.gateZone.map((c) => ({ ...c })),
    banishedZone: sanitized.banishedZone.map((c) => ({ ...c })),
    winner: sanitized.winner,
    scores: {
      p1: { ...sanitized.scores.p1 },
      p2: { ...sanitized.scores.p2 },
    },
  };
}

export function GameBoardPage({
  onBack,
  online,
}: {
  onBack?: () => void;
  online?: OnlineBoardProps;
}) {
  const { theme } = useTheme();
  const { playSfx, setBgmPhase, activeBgmPhase } = useSound();
  const cardBackUrl = useThemeAsset(theme?.boardAssets?.cardBack);
  const { queueSprite, handSprite } = useResponsiveSpriteSizes();

  // Mặc định mở thẳng Ván Local để chơi trọn vẹn 12 lá/bên
  const [mode, setMode] = useState<BoardMode>("local");
  const [sandboxGroup, setSandboxGroup] = useState<0 | 1 | 2>(2);
  const [sandboxPreset, setSandboxPreset] = useState<SandboxPreset>("endgame");

  const [gameState, setGameState] = useState<GameState>(() =>
    online ? hydrateSanitizedState(online.sanitizedState) : createLocalMatch(),
  );
  const [awaitingServer, setAwaitingServer] = useState(false);
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const lastHandledSeqRef = useRef<number>(online?.lastTurn?.seq ?? 0);
  const lastOnlineGameIdRef = useRef<string | null>(
    online ? online.sanitizedState.gameId : null,
  );

  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [selection, setSelection] = useState<SelectionStep>({ phase: "idle" });
  const [lastTurnLog, setLastTurnLog] = useState<string | null>(() =>
    online
      ? `Phòng ${online.roomCode} — Trận đấu Online đã bắt đầu!`
      : "Ván đấu Local 2 người chơi (12 lá mỗi bên) — Chúc khai xuân may mắn!",
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hideGameOverModal, setHideGameOverModal] = useState(false);
  const [inspectedRole, setInspectedRole] = useState<{
    roleId: AnimalRoleId;
    ownerId?: PlayerId;
  } | null>(null);
  const [showCheatsheet, setShowCheatsheet] = useState(false);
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

  // Khi đấu lại (Rematch) sinh gameId mới ở chế độ online -> reset bàn chơi sạch sẽ
  useEffect(() => {
    if (!online) return;
    if (lastOnlineGameIdRef.current === online.sanitizedState.gameId) return;

    lastOnlineGameIdRef.current = online.sanitizedState.gameId;
    lastHandledSeqRef.current = online.lastTurn?.seq ?? 0;

    const fresh = hydrateSanitizedState(online.sanitizedState);
    cancelAnimation(fresh);
    setGameState(fresh);
    setAwaitingServer(false);
    setSelection({ phase: "idle" });
    setErrorMsg(null);
    setHideGameOverModal(false);
    setInspectedRole(null);
    setHoveredRoleId(null);
    setLastTurnLog(
      `Ván mới (${online.sanitizedState.gameId}) đã bắt đầu — Chúc khai xuân may mắn!`,
    );
  }, [online, cancelAnimation]);

  // Nhận gói turn_resolved từ Server -> chạy tuần tự Animation Queue trên cả 2 máy
  useEffect(() => {
    if (!online?.lastTurn) return;
    if (online.lastTurn.seq <= lastHandledSeqRef.current) return;

    lastHandledSeqRef.current = online.lastTurn.seq;
    const prevState = gameStateRef.current;
    const nextState = hydrateSanitizedState(online.lastTurn.sanitizedState);
    const { events } = online.lastTurn;

    setAwaitingServer(false);
    setSelection({ phase: "idle" });
    setErrorMsg(null);
    setHideGameOverModal(false);
    setGameState(nextState);

    void playTurnSequence(prevState, nextState, events, () => {
      setLastTurnLog(summarizeEvents(events));
    });
  }, [online?.lastTurn, playTurnSequence]);

  // Đồng bộ lại trạng thái khi người chơi F5 hoặc mở lại điện thoại (room_reconnected)
  const lastSyncVersionRef = useRef<number>(online?.syncVersion ?? 0);
  useEffect(() => {
    if (!online || !online.syncVersion) return;
    if (online.syncVersion <= lastSyncVersionRef.current) return;

    lastSyncVersionRef.current = online.syncVersion;
    lastOnlineGameIdRef.current = online.sanitizedState.gameId;
    lastHandledSeqRef.current = online.lastTurn?.seq ?? 0;

    const syncedState = hydrateSanitizedState(online.sanitizedState);
    cancelAnimation(syncedState);
    setGameState(syncedState);
    setAwaitingServer(false);
    setSelection({ phase: "idle" });
    setErrorMsg(null);
    announcedStageRef.current = getGameStage(syncedState);
    setStageBanner(null);
    setLastTurnLog("Đã đồng bộ lại trạng thái bàn chơi mới nhất.");
  }, [online?.syncVersion, online?.sanitizedState, online?.lastTurn, cancelAnimation]);

  // Nếu Server từ chối nước đi (VD: sai lượt) -> nhả trạng thái chờ & hiện lỗi
  useEffect(() => {
    if (!online?.serverError) return;
    setAwaitingServer(false);
    setErrorMsg(online.serverError);
  }, [online?.serverError]);

  // Tự động đổi 3 giai đoạn nhạc nền theo tỷ lệ số bài còn lại (early -> mid -> late)
  const currentStage: GameStage = getGameStage(displayState);

  useEffect(() => {
    if (displayState.status === "finished") {
      setBgmPhase("stopped");
      return;
    }
    setBgmPhase(currentStage);
  }, [currentStage, displayState.status, setBgmPhase]);

  const [stageBanner, setStageBanner] = useState<{
    stage: BannerStage;
    key: number;
  } | null>(null);
  const announcedStageRef = useRef<GameStage>(getGameStage(gameState));
  const trackedGameIdRef = useRef<string>(gameState.gameId);
  const bannerTimerRef = useRef<number | null>(null);

  // Khi sang ván mới / đổi preset Sandbox / vừa reconnect từ giữa trận: đồng bộ mốc hiện tại để không bật banner giả
  useEffect(() => {
    if (trackedGameIdRef.current !== displayState.gameId) {
      trackedGameIdRef.current = displayState.gameId;
      announcedStageRef.current = getGameStage(displayState);
      setStageBanner(null);
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
    }
  }, [displayState]);

  // Kích hoạt banner đúng nhịp nhạc nền vừa chuyển sang Mid hoặc Late
  useEffect(() => {
    if (displayState.status !== "playing") return;
    if (activeBgmPhase !== "mid" && activeBgmPhase !== "late") return;

    // Chỉ hiện khi giai đoạn thực sự tiến lên (early -> mid, mid -> late, hoặc early -> late)
    if (STAGE_ORDER[activeBgmPhase] <= STAGE_ORDER[announcedStageRef.current]) {
      return;
    }

    // Khớp với giai đoạn hiện tại của bàn chơi (tránh trễ từ ván trước)
    if (STAGE_ORDER[currentStage] < STAGE_ORDER[activeBgmPhase]) {
      return;
    }

    announcedStageRef.current = activeBgmPhase;
    setStageBanner((prev) => ({
      stage: activeBgmPhase,
      key: (prev?.key ?? 0) + 1,
    }));

    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = window.setTimeout(() => {
      setStageBanner(null);
      bannerTimerRef.current = null;
    }, 3500);
  }, [activeBgmPhase, currentStage, displayState.status]);

  // Dọn timer khi unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  // Tắt nhạc nền sạch sẽ khi rời màn hình bàn chơi
  useEffect(() => {
    return () => {
      setBgmPhase("stopped", { immediate: true });
    };
  }, [setBgmPhase]);

  if (!theme) {
    return (
      <div className="flex h-dvh items-center justify-center bg-stone-950 text-2xl text-amber-200">
        Đang tải bàn chơi...
      </div>
    );
  }

  const isOnline = Boolean(online);
  const viewerId: PlayerId = online ? online.playerId : displayState.currentTurn;
  const opponentId: PlayerId = viewerId === "p1" ? "p2" : "p1";
  const myPlayer = displayState.players[viewerId];
  const opponent = displayState.players[opponentId];
  const isMyTurn = displayState.currentTurn === viewerId;
  const canPlayNow =
    !isAnimating &&
    !awaitingServer &&
    displayState.status === "playing" &&
    (!isOnline || isMyTurn);
  const isSelfDisconnected = Boolean(online && online.isSocketConnected === false);
  const isOpponentDisconnected = Boolean(
    online &&
      online.room.players[opponentId] &&
      !online.room.players[opponentId]?.connected,
  );

  const cancelSelection = () => {
    setSelection({ phase: "idle" });
    setErrorMsg(null);
  };

  const applyFreshState = (next: GameState, hintLog: string | null = null) => {
    cancelAnimation(next);
    setGameState(next);
    setSelection({ phase: "idle" });
    setErrorMsg(null);
    setHideGameOverModal(false);
    setInspectedRole(null);
    setHoveredRoleId(null);
    announcedStageRef.current = getGameStage(next);
    setStageBanner(null);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    setLastTurnLog(hintLog);
  };

  const switchMode = (nextMode: BoardMode) => {
    setMode(nextMode);
    if (nextMode === "local") {
      applyFreshState(
        createLocalMatch(),
        "Ván mới đã sẵn sàng — Mỗi bên 12 lá (4 trên tay, 8 trong bộ)!",
      );
    } else {
      applyFreshState(
        createSandboxState(sandboxGroup, sandboxPreset),
        getSandboxHint(sandboxPreset),
      );
    }
  };

  const handlePlayAgain = () => {
    playSfx("card_play");
    if (mode === "local") {
      applyFreshState(
        createLocalMatch(),
        "Ván mới đã sẵn sàng — Xáo lại đủ 12 lá cho cả hai bên!",
      );
    } else {
      applyFreshState(
        createSandboxState(sandboxGroup, sandboxPreset),
        getSandboxHint(sandboxPreset),
      );
    }
  };

  const cycleSandboxHand = () => {
    const nextGroup = ((sandboxGroup + 1) % 3) as 0 | 1 | 2;
    const nextPreset: SandboxPreset =
      sandboxPreset === "combo_7" ||
      sandboxPreset === "combo_tiger" ||
      sandboxPreset === "endgame"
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
    applyFreshState(
      createSandboxState(sandboxGroup, nextPreset),
      getSandboxHint(nextPreset),
    );
  };

  const handleCardSelect = (card: CardInstance) => {
    if (!canPlayNow) return;
    setErrorMsg(null);

    if (selection.phase !== "idle" && selection.card.id === card.id) {
      cancelSelection();
      return;
    }

    setSelection(startCardSelection(gameState, card));
  };

  const handleQueueTargetClick = (targetCard: CardInstance) => {
    if (!canPlayNow) return;
    setSelection((prev) => selectQueueTarget(gameState, prev, targetCard));
  };

  const handleBackStep = () => {
    if (!canPlayNow || selection.phase === "idle") return;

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
    if (!canPlayNow) return;

    if (!isActionAllowed(gameState, card, action)) {
      setErrorMsg("Nước đi không hợp lệ — vui lòng chọn lại.");
      return;
    }

    if (online) {
      setAwaitingServer(true);
      setSelection({ phase: "idle" });
      setErrorMsg(null);
      online.onClearError();
      online.onPlayCard(card.id, action);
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
      setHideGameOverModal(false);
      setGameState(nextState);

      void playTurnSequence(prevState, nextState, events, () => {
        setLastTurnLog(summarizeEvents(events));
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi thực thi lượt đi");
    }
  };

  const handleConfirm = () => {
    if (!canPlayNow) return;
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

  const isCustomPreset =
    sandboxPreset === "combo_7" ||
    sandboxPreset === "combo_tiger" ||
    sandboxPreset === "endgame";

  const isFinishedAndSettled = !isAnimating && gameState.status === "finished";
  const isLight = Boolean(theme.palette.isLight);
  const surfaceMuted = theme.palette.surfaceMuted ?? "rgba(0,0,0,0.25)";
  const accentText = theme.palette.accentText ?? "#FFFDF8";
  const p1Color = theme.palette.teamColors?.p1 ?? theme.palette.p1Color;
  const p2Color = theme.palette.teamColors?.p2 ?? theme.palette.p2Color;
  const myWantsRematch = Boolean(
    online && online.room.players[online.playerId]?.wantsRematch,
  );
  const rematchVotes = online
    ? Number(Boolean(online.room.players.p1?.wantsRematch)) +
      Number(Boolean(online.room.players.p2?.wantsRematch))
    : 0;
  const playAgainLabel = online
    ? myWantsRematch
      ? `Chờ đối thủ (${rematchVotes}/2)...`
      : `Đấu lại (${rematchVotes}/2)`
    : "Chơi lại";

  return (
    <div
      style={{
        backgroundColor: theme.palette.boardBg,
        color: theme.palette.textPrimary,
      }}
      className="app-screen-locked safe-top fixed inset-0 flex flex-col select-none"
    >
      {/* KHU VỰC 1: Thanh trên */}
      <TopBar
        state={displayState}
        viewerId={viewerId}
        speed={speed}
        onToggleSpeed={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
        onBack={onBack}
        onOpenCheatsheet={() => setShowCheatsheet(true)}
      />

      {/* Dải Đối thủ cố định chiều cao h-8 sm:h-9 */}
      <div
        style={{
          backgroundColor: surfaceMuted,
          borderColor: isLight ? "#D4C3A3" : "rgba(255,255,255,0.12)",
          color: theme.palette.textPrimary,
        }}
        className="flex h-8 shrink-0 items-center justify-between gap-2 border-b px-2 text-[13px] font-semibold sm:h-9 sm:px-6 sm:text-[15px]"
      >
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span
            style={{
              backgroundColor: opponentId === "p1" ? p1Color : p2Color,
            }}
            className="shrink-0 px-1.5 py-0.5 text-xs leading-none font-bold text-white"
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
                  className="h-5 w-3.5 border border-[#C48A28] bg-[#B8332A]"
                />
              ),
            )}
          </div>
          <span className="font-num truncate font-semibold opacity-90">
            Tay: <strong>{opponent.hand.length}</strong> · Bộ:{" "}
            <strong>{opponent.deck.length}</strong>
          </span>
        </div>

        {online ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`px-1.5 py-0.5 text-xs sm:px-2 sm:text-sm ${
                isLight
                  ? "border border-[#C48A28] bg-[#FFFDF8] text-[#2B1810]"
                  : "border border-amber-400/60 bg-black/50 text-amber-200"
              }`}
            >
              Phòng: <strong className="font-num">{online.roomCode}</strong>
            </span>
            {isOpponentDisconnected ? (
              <span className="animate-pulse border border-amber-500 bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-950 sm:px-2 sm:text-sm">
                Đang kết nối lại...
              </span>
            ) : (
              <span
                className={`hidden border px-1.5 py-0.5 text-xs font-semibold sm:inline sm:text-sm ${
                  isLight
                    ? "border-emerald-600/40 bg-emerald-50 text-[#157347]"
                    : "border-emerald-400/60 text-emerald-300"
                }`}
              >
                ● Đối thủ Online
              </span>
            )}
            <button
              type="button"
              onClick={online.onLeaveRoom}
              className={`cursor-pointer border px-1.5 py-0.5 text-xs font-semibold sm:px-2 sm:text-sm ${
                isLight
                  ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                  : "border-white/30 bg-black/50 text-white hover:bg-white/10"
              }`}
            >
              Rời phòng
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => switchMode(mode === "local" ? "sandbox" : "local")}
              className={`cursor-pointer border px-1.5 py-0.5 text-xs font-semibold sm:px-2 sm:text-sm ${
                isLight
                  ? "border-[#C48A28] bg-[#FFFDF8] text-[#9E2A22] hover:bg-[#F6EFE0]"
                  : "border-amber-400/60 bg-black/50 text-amber-200 hover:bg-white/10"
              }`}
            >
              {mode === "local" ? "Chế độ: Ván Local" : "Chế độ: Sandbox"}
            </button>

            {mode === "sandbox" ? (
              <>
                <button
                  type="button"
                  onClick={cycleSandboxPreset}
                  title="Đổi kịch bản test (Lượt cuối / Combo 7 bước / Combo Hổ / 4 con / 1 con / Trống)"
                  className={`cursor-pointer border px-1.5 py-0.5 text-xs font-semibold sm:px-2 sm:text-sm ${
                    isLight
                      ? "border-emerald-600/50 bg-emerald-50 text-[#157347] hover:bg-emerald-100"
                      : "border-emerald-400/60 bg-black/50 text-emerald-200 hover:bg-white/10"
                  }`}
                >
                  {PRESET_LABEL[sandboxPreset]}
                </button>
                {!isCustomPreset && (
                  <button
                    type="button"
                    onClick={cycleSandboxHand}
                    title="Đổi 4 lá trên tay để test đủ 12 con giáp"
                    className={`cursor-pointer border px-1.5 py-0.5 text-xs font-semibold sm:px-2 sm:text-sm ${
                      isLight
                        ? "border-sky-600/50 bg-sky-50 text-[#1D4ED8] hover:bg-sky-100"
                        : "border-cyan-400/60 bg-black/50 text-cyan-200 hover:bg-white/10"
                    }`}
                  >
                    Nhóm {sandboxGroup + 1}/3
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePlayAgain}
                  title="Đặt lại kịch bản hiện tại"
                  className={`cursor-pointer border px-1.5 py-0.5 text-xs font-bold sm:px-2 sm:text-sm ${
                    isLight
                      ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                      : "border-white/30 bg-black/50 text-white hover:bg-white/10"
                  }`}
                >
                  ↺
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handlePlayAgain}
                className={`cursor-pointer border px-1.5 py-0.5 text-xs font-semibold sm:px-2 sm:text-sm ${
                  isLight
                    ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                    : "border-white/30 bg-black/50 text-white hover:bg-white/10"
                }`}
              >
                Ván mới
              </button>
            )}
          </div>
        )}
      </div>

      {/* Thanh thông báo cố định h-6 */}
      <div
        className={`flex h-6 shrink-0 items-center justify-center truncate border-b px-3 text-center text-[13px] font-semibold transition-colors sm:text-[15px] ${
          errorMsg
            ? isLight
              ? "border-red-400 bg-red-100 text-red-900"
              : "border-rose-500/40 bg-rose-950/90 text-rose-200"
            : isSelfDisconnected
              ? isLight
                ? "animate-pulse border-red-400 bg-red-100 font-bold text-red-900"
                : "animate-pulse border-rose-500/40 bg-rose-950/90 font-bold text-rose-200"
              : isOpponentDisconnected
                ? isLight
                  ? "animate-pulse border-amber-500 bg-amber-100 font-bold text-amber-950"
                  : "animate-pulse border-amber-500/40 bg-amber-900/85 font-bold text-amber-100"
                : animFx.bannerText
                  ? isLight
                    ? "border-[#C48A28] bg-[#FDE68A]/70 font-bold text-[#2B1810]"
                    : "border-amber-400/40 bg-amber-500/25 font-bold text-amber-200"
                  : lastTurnLog
                    ? isLight
                      ? "border-[#D4C3A3] bg-[#EFE5D1] text-[#2B1810]"
                      : "border-white/10 bg-black/45 text-amber-200/90"
                    : "border-transparent bg-transparent text-transparent"
        }`}
      >
        {errorMsg
          ? `⚠ ${errorMsg}`
          : isSelfDisconnected
            ? "⚠ Mất kết nối mạng — Đang tự động kết nối lại..."
            : isOpponentDisconnected
              ? "⏳ Đối thủ đang kết nối lại..."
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

      {/* KHU VỰC 3: Tay bài người chơi (khóa cứng chiều cao) */}
      <footer
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
          color: theme.palette.textPrimary,
        }}
        className="safe-bottom shrink-0 border-t-2 px-2 pt-1.5 shadow-[0_-3px_0_rgba(43,24,16,0.16)] sm:px-4 sm:pt-2 sm:pb-3"
      >
        <div className="mx-auto max-w-3xl">
          {/* Thanh điều khiển cố định chiều cao h-11 / sm:h-12 */}
          <div className="mb-1.5 flex h-11 items-center sm:mb-2 sm:h-12">
            {isFinishedAndSettled && hideGameOverModal ? (
              <div
                style={{
                  backgroundColor: surfaceMuted,
                  borderColor: theme.palette.boardBorder,
                  color: theme.palette.textPrimary,
                }}
                className="flex h-full w-full items-center justify-between gap-2 border-2 px-2 sm:px-3"
              >
                <span className="truncate text-[13px] font-semibold sm:text-[15px]">
                  Ván đấu đã kết thúc — Đang xem lại bàn cờ
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHideGameOverModal(false)}
                    className={`cursor-pointer border px-2.5 py-0.5 text-sm font-semibold sm:text-base ${
                      isLight
                        ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                        : "border-amber-300 bg-black/50 text-amber-200 hover:bg-amber-400/15"
                    }`}
                  >
                    Bảng tổng kết
                  </button>
                  <button
                    type="button"
                    disabled={myWantsRematch}
                    onClick={online ? online.onRematch : handlePlayAgain}
                    style={{
                      backgroundColor: theme.palette.accent,
                      color: accentText,
                    }}
                    className="cursor-pointer border border-[#2B1810] px-3 py-0.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55 sm:text-base"
                  >
                    {playAgainLabel}
                  </button>
                </div>
              </div>
            ) : isAnimating ? (
              <div
                style={{
                  backgroundColor: surfaceMuted,
                  borderColor: theme.palette.boardBorder,
                  color: theme.palette.textPrimary,
                }}
                className="flex h-full w-full items-center justify-center gap-2 border-2 px-3 text-[13px] font-semibold sm:text-[15px]"
              >
                <span
                  style={{ backgroundColor: theme.palette.accent }}
                  className="inline-block h-2.5 w-2.5 animate-ping rounded-full"
                />
                <span>
                  Đang diễn hoạt ({speed}x) — vui lòng chờ xong lượt...
                </span>
              </div>
            ) : awaitingServer ? (
              <div
                className={`flex h-full w-full items-center justify-center gap-2 border-2 px-3 text-[13px] font-semibold sm:text-[15px] ${
                  isLight
                    ? "border-[#1D4ED8] bg-sky-50 text-[#1E3A8A]"
                    : "border-cyan-400/70 bg-black/60 text-cyan-200"
                }`}
              >
                Đang gửi nước đi lên máy chủ...
              </div>
            ) : isOnline && !isMyTurn && displayState.status === "playing" ? (
              <div
                style={{
                  backgroundColor: surfaceMuted,
                  borderColor: isLight ? "#D4C3A3" : "rgba(255,255,255,0.25)",
                  color: theme.palette.textPrimary,
                }}
                className="flex h-full w-full items-center justify-between gap-2 border px-3 text-[13px] font-semibold sm:text-[15px]"
              >
                <span
                  style={{ color: theme.palette.accent }}
                  className="truncate font-bold"
                >
                  ⏳ Đang chờ <strong>{opponent.name}</strong> đánh bài...
                </span>
                <span className="font-num shrink-0 opacity-85">
                  Bộ còn: <strong>{myPlayer.deck.length}</strong>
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
              <div
                style={{
                  backgroundColor: isLight ? "#EFE5D1" : "transparent",
                  borderColor: isLight ? "#D4C3A3" : "transparent",
                }}
                className="flex h-full w-full items-center justify-between gap-2 border px-2 text-[13px] font-semibold sm:px-3 sm:text-[15px]"
              >
                <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <div
                    className={`flex items-center gap-1.5 border px-2 py-0.5 ${
                      isLight
                        ? "border-[#C48A28] bg-[#FFFDF8]"
                        : "border-amber-400/50 bg-black/45"
                    }`}
                  >
                    {cardBackUrl ? (
                      <img
                        src={cardBackUrl}
                        alt="Bộ bài"
                        className="pixelated h-5 w-3.5 object-contain"
                      />
                    ) : (
                      <span className="inline-block h-4 w-3 border border-[#C48A28] bg-[#B8332A]" />
                    )}
                    <span className="font-num">
                      Bộ còn: <strong>{myPlayer.deck.length}</strong>
                    </span>
                  </div>
                  <span className="font-num opacity-90">
                    <span className="sm:hidden">{viewerId.toUpperCase()}:</span>
                    <span className="hidden sm:inline">
                      {myPlayer.name}:
                    </span>{" "}
                    <strong>{myPlayer.hand.length}</strong>/4
                  </span>
                </div>

                <span
                  style={{ color: theme.palette.textMuted }}
                  className="min-w-0 truncate text-right text-xs font-medium sm:text-sm"
                >
                  Chạm bài để đánh · Bấm &ldquo;?&rdquo; để xem chiêu
                </span>
              </div>
            )}
          </div>

          {/* Khung 4 lá bài cố định chiều cao để sân khấu đứng yên tuyệt đối */}
          <div className="grid h-[130px] grid-cols-4 gap-1.5 sm:h-[150px] sm:gap-3 xl:h-[168px]">
            {myPlayer.hand.length === 0 ? (
              <div
                className={`col-span-4 flex h-full items-center justify-center border-2 border-dashed text-sm font-semibold sm:text-base ${
                  isLight
                    ? "border-[#D4C3A3] bg-[#EFE5D1]/70 text-[#634636]"
                    : "border-white/20 bg-black/25 text-amber-200/70"
                }`}
              >
                Đã đánh hết bài trên tay
              </div>
            ) : (
              Array.from({ length: 4 }).map((_, slotIdx) => {
                const card = myPlayer.hand[slotIdx];
                if (!card) {
                  return (
                    <div
                      key={`empty-slot-${slotIdx}`}
                      className={`flex h-full items-center justify-center border-2 border-dashed text-xs font-semibold sm:text-sm ${
                        isLight
                          ? "border-[#D4C3A3] bg-[#EFE5D1]/55 text-[#634636]/70"
                          : "border-white/15 bg-black/20 text-white/30"
                      }`}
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
                    disabled={!canPlayNow}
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

      {/* Bảng Tổng Kết Phong Cách Tết (Ticket 3.4) */}
      {isFinishedAndSettled && !hideGameOverModal && (
        <GameOverModal
          state={gameState}
          onPlayAgain={online ? online.onRematch : handlePlayAgain}
          playAgainDisabled={myWantsRematch}
          playAgainLabel={playAgainLabel}
          onInspectBoard={() => setHideGameOverModal(true)}
          onBackHome={online ? online.onLeaveRoom : onBack}
        />
      )}

      {/* Popup Bí Kíp 12 Con Giáp — mở/đóng độc lập, không ảnh hưởng trạng thái đang chọn */}
      <CheatsheetModal
        open={showCheatsheet}
        onClose={() => setShowCheatsheet(false)}
        inMatch
      />

      {/* Banner thông báo chuyển giai đoạn Giữa trận / Chặng cuối theo nhịp nhạc */}
      <StageTransitionBanner
        stage={stageBanner?.stage ?? null}
        bannerKey={stageBanner?.key ?? 0}
      />
    </div>
  );
}
