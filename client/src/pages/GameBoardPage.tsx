import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ALL_PLAYER_IDS,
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
  type RoomPlayerSummary,
  type RoomPublicState,
  type SanitizedGameState,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { useThemeAsset } from "../theme/useThemeAsset";
import { useSound } from "../audio/SoundContext";
import { TopBar, type PlaybackSpeed } from "../components/game/TopBar";
import {
  OpponentStrip,
  type OpponentStripItem,
} from "../components/game/OpponentStrip";
import { getPlayerColor } from "../utils/playerColors";
import { QueueStage } from "../components/game/QueueStage";
import { HandCard } from "../components/game/HandCard";
import { CardDetailModal } from "../components/game/CardDetailModal";
import {
  ZoneCardsModal,
  type InspectableZone,
} from "../components/game/ZoneCardsModal";
import { ActionBar } from "../components/game/ActionBar";
import { JumpChoiceModal } from "../components/game/JumpChoiceModal";
import { GameOverModal } from "../components/game/GameOverModal";
import { CheatsheetModal } from "../components/game/CheatsheetModal";
import {
  StageTransitionBanner,
  type BannerStage,
} from "../components/game/StageTransitionBanner";
import { TurnNoticeBanner } from "../components/game/TurnNoticeBanner";
import { BattleLogDrawer } from "../components/game/BattleLogDrawer";
import {
  createBattleLogRecord,
  type BattleLogTurnRecord,
} from "../utils/battleLog";
import {
  clampStageForward,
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
import {
  createDragonScenarioState,
  DRAGON_SCENARIOS,
  type DragonScenarioId,
} from "../utils/dragonTestScenarios";

type BoardMode = "local" | "sandbox";
type SandboxPreset =
  | "combo_7"
  | "combo_tiger"
  | "endgame"
  | "four"
  | "one"
  | "empty";

function useResponsiveSpriteSizes() {
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== "undefined" ? window.innerWidth : 1024,
    height: typeof window !== "undefined" ? window.innerHeight : 768,
  }));

  useEffect(() => {
    const onResize = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const { width, height } = viewport;

  // PC 2K / màn siêu rộng (2560x1440, >= 2200 & cao >= 1200): phóng ô lên 216x288 px + 2 cổng & khay bài lớn tương xứng
  if (width >= 2200 && height >= 1200) {
    return {
      queueSprite: 216,
      handSprite: 136,
      isWideDesktop: true,
      isCompactHand: false,
      is2kPc: true,
      isLargePc: true,
      isTallFullHd: true,
      isWideHandTray: true,
      isMediumPc: true,
      isShortLaptop: false,
    };
  }
  // PC màn rộng (1920x1080 @ 100%): hiển thị 1:1 chuẩn 180x240 + khay bài lớn rõ chi tiết
  if (width >= 1536 && height >= 940) {
    return {
      queueSprite: 180,
      handSprite: 120,
      isWideDesktop: true,
      isCompactHand: false,
      is2kPc: false,
      isLargePc: true,
      isTallFullHd: height >= 1010,
      isWideHandTray: true,
      isMediumPc: true,
      isShortLaptop: false,
    };
  }
  // PC / Laptop cao (>= 1200 & cao >= 790) — bao gồm 1536x864 & 1440x900
  if (width >= 1200 && height >= 790) {
    return {
      queueSprite: 144,
      handSprite: 100,
      isWideDesktop: width >= 1400,
      isCompactHand: false,
      is2kPc: false,
      isLargePc: false,
      isTallFullHd: false,
      isWideHandTray: width >= 1400 && height >= 850,
      isMediumPc: true,
      isShortLaptop: false,
    };
  }
  // Laptop vừa/lùn (VD 1366x768, 1280x720): khóa chặt 100dvh không cuộn dọc
  if (width >= 1024) {
    return {
      queueSprite: height >= 740 ? 135 : 114,
      handSprite: 78,
      isWideDesktop: width >= 1400,
      isCompactHand: false,
      is2kPc: false,
      isLargePc: false,
      isTallFullHd: false,
      isWideHandTray: false,
      isMediumPc: false,
      isShortLaptop: true,
    };
  }
  if (width >= 768) {
    return {
      queueSprite: 84,
      handSprite: 72,
      isWideDesktop: false,
      isCompactHand: false,
      is2kPc: false,
      isLargePc: false,
      isTallFullHd: false,
      isWideHandTray: false,
      isMediumPc: false,
      isShortLaptop: false,
    };
  }
  // Mobile (375x667 4P): giữ nguyên kích thước tối ưu
  return {
    queueSprite: 62,
    handSprite: 48,
    isWideDesktop: false,
    isCompactHand: true,
    is2kPc: false,
    isLargePc: false,
    isTallFullHd: false,
    isWideHandTray: false,
    isMediumPc: false,
    isShortLaptop: false,
  };
}

function createLocalMatch(playerCount: 2 | 3 | 4 = 2): GameState {
  const playerOrder = ALL_PLAYER_IDS.slice(0, playerCount);
  return createGame({
    gameId: `local-${playerCount}p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    playerOrder,
    playerNames: {
      p1: "Người chơi 1",
      p2: "Người chơi 2",
      p3: "Người chơi 3",
      p4: "Người chơi 4",
    },
  });
}

const FOUR_CARDS_SHOWCASE_ROLES: readonly AnimalRoleId[] = [
  "12_apex",
  "11_charger",
  "10_predator",
  "02_banisher",
];

type ShowcaseMode = "none" | "thin_4p" | "four_cards";

function createFourCardsShowcaseState(ownerId: PlayerId): GameState {
  const makeCard = (
    id: string,
    roleId: AnimalRoleId,
  ): CardInstance => ({
    id,
    ownerId,
    roleId,
    playedOnTurn: 1,
  });

  const hand = FOUR_CARDS_SHOWCASE_ROLES.map((roleId) =>
    makeCard(`showcase-4cards-hand-${ownerId}-${roleId}`, roleId),
  );
  const queue = FOUR_CARDS_SHOWCASE_ROLES.map((roleId) =>
    makeCard(`showcase-4cards-queue-${ownerId}-${roleId}`, roleId),
  );

  return {
    gameId: `local-4cards-showcase-${ownerId}`,
    status: "playing",
    playerOrder: ["p1", "p2", "p3", "p4"],
    currentTurn: "p1",
    turnNumber: 1,
    stageReversed: false,
    players: {
      p1: { id: "p1", name: "Người chơi 1", hand, deck: [] },
      p2: { id: "p2", name: "Người chơi 2", hand: [], deck: [] },
      p3: { id: "p3", name: "Người chơi 3", hand: [], deck: [] },
      p4: { id: "p4", name: "Người chơi 4", hand: [], deck: [] },
    },
    queue,
    gateZone: [],
    banishedZone: [],
    scores: calculateScores([], ["p1", "p2", "p3", "p4"]),
    winner: null,
    winners: [],
  };
}

function createThinShowcaseState(): GameState {
  const makeCard = (
    id: string,
    ownerId: PlayerId,
  ): CardInstance => ({
    id,
    ownerId,
    roleId: "12_apex",
    playedOnTurn: 1,
  });

  return {
    gameId: "local-thin-showcase-4p",
    status: "playing",
    playerOrder: ["p1", "p2", "p3", "p4"],
    currentTurn: "p1",
    turnNumber: 1,
    stageReversed: false,
    players: {
      p1: {
        id: "p1",
        name: "Người chơi 1",
        hand: [
          makeCard("showcase-hand-p1", "p1"),
          makeCard("showcase-hand-p2", "p2"),
          makeCard("showcase-hand-p3", "p3"),
          makeCard("showcase-hand-p4", "p4"),
        ],
        deck: [],
      },
      p2: { id: "p2", name: "Người chơi 2", hand: [], deck: [] },
      p3: { id: "p3", name: "Người chơi 3", hand: [], deck: [] },
      p4: { id: "p4", name: "Người chơi 4", hand: [], deck: [] },
    },
    queue: [
      makeCard("showcase-queue-p1", "p1"),
      makeCard("showcase-queue-p2", "p2"),
      makeCard("showcase-queue-p3", "p3"),
      makeCard("showcase-queue-p4", "p4"),
    ],
    gateZone: [],
    banishedZone: [],
    scores: calculateScores([], ["p1", "p2", "p3", "p4"]),
    winner: null,
    winners: [],
  };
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
      playerOrder: ["p1", "p2"],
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
      stageReversed: false,
      winner: null,
      winners: [],
      scores: calculateScores(gateZone, ["p1", "p2"]),
    };
  }

  if (preset === "combo_7") {
    return {
      gameId: "sandbox-combo-7",
      status: "playing",
      playerOrder: ["p1", "p2"],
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
      stageReversed: false,
      winner: null,
      winners: [],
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
      playerOrder: ["p1", "p2"],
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
      stageReversed: false,
      winner: null,
      winners: [],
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
    playerOrder: ["p1", "p2"],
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
    stageReversed: false,
    winner: null,
    winners: [],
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
        return "Vào cổng!";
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
  combo_tiger: "Combo #10 & VFX",
  four: "Hàng: 4 thẻ",
  one: "Hàng: 1 thẻ",
  empty: "Hàng: Trống",
};

function getSandboxHint(
  preset: SandboxPreset,
  getRoleName: (roleId: AnimalRoleId) => string,
): string | null {
  if (preset === "endgame") {
    return `Mẹo test: Đánh lá ${getRoleName("07_blocker")} cuối cùng để mở Bảng Tổng Kết!`;
  }
  if (preset === "combo_7") {
    return `Mẹo test: Đánh lá ${getRoleName("06_reverser")} để xem trọn chuỗi 7 bước liên hoàn!`;
  }
  if (preset === "combo_tiger") {
    return `Mẹo test: Đánh lá ${getRoleName("10_predator")} để xem loại 2 thẻ rồi bị ${getRoleName("07_blocker")} chặn!`;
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
  const players: GameState["players"] = {};
  const scores: GameState["scores"] = {};
  const order = sanitized.playerOrder ?? (["p1", "p2"] as PlayerId[]);

  for (const pid of order) {
    const p = sanitized.players[pid];
    if (p) {
      players[pid] = {
        id: p.id,
        name: p.name,
        hand:
          pid === sanitized.viewerId && p.hand
            ? p.hand.map((c) => ({ ...c }))
            : makeHiddenCards(pid, "hand", p.handCount),
        deck: makeHiddenCards(pid, "deck", p.deckCount),
      };
    }
    const s = sanitized.scores[pid];
    if (s) {
      scores[pid] = { ...s };
    }
  }

  return {
    gameId: sanitized.gameId,
    status: sanitized.status,
    playerOrder: [...order],
    turnNumber: sanitized.turnNumber,
    currentTurn: sanitized.currentTurn,
    players,
    queue: sanitized.queue.map((c) => ({ ...c })),
    gateZone: sanitized.gateZone.map((c) => ({ ...c })),
    banishedZone: sanitized.banishedZone.map((c) => ({ ...c })),
    stageReversed: Boolean(sanitized.stageReversed),
    winner: sanitized.winner,
    winners: [...(sanitized.winners ?? [])],
    scores,
  };
}

export function GameBoardPage({
  onBack,
  online,
}: {
  onBack?: () => void;
  online?: OnlineBoardProps;
}) {
  const { theme, getRoleText } = useTheme();
  const { playSfx, playTurnCue, setBgmPhase, activeBgmPhase } = useSound();
  const cardBackUrl = useThemeAsset(theme?.boardAssets?.cardBack);
  const {
    queueSprite,
    handSprite,
    isWideDesktop,
    isCompactHand,
    is2kPc,
    isLargePc,
    isTallFullHd,
    isWideHandTray,
    isMediumPc,
    isShortLaptop,
  } = useResponsiveSpriteSizes();

  // Mặc định mở thẳng Ván Local để chơi trọn vẹn 12 lá/bên
  const [mode, setMode] = useState<BoardMode>("local");
  const [localPlayerCount, setLocalPlayerCount] = useState<2 | 3 | 4>(2);
  const [showcaseMode, setShowcaseMode] = useState<ShowcaseMode>("none");
  const [showcaseOwner, setShowcaseOwner] = useState<PlayerId>("p1");
  const isShowcaseActive = showcaseMode !== "none";
  const [sandboxGroup, setSandboxGroup] = useState<0 | 1 | 2>(2);
  const [sandboxPreset, setSandboxPreset] = useState<SandboxPreset>("endgame");
  const [showDragonPanel, setShowDragonPanel] = useState(false);
  const [activeDragonScenario, setActiveDragonScenario] =
    useState<DragonScenarioId>("dragon_vs_monkey");
  const [showSpawnBoxDebug, setShowSpawnBoxDebug] = useState(false);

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
      : "Ván đấu Local 2 người chơi (12 lá mỗi bên) — Chúc bạn chơi vui vẻ!",
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hideGameOverModal, setHideGameOverModal] = useState(false);
  const [inspectedRole, setInspectedRole] = useState<{
    roleId: AnimalRoleId;
    ownerId?: PlayerId;
  } | null>(null);
  const [showCheatsheet, setShowCheatsheet] = useState(false);
  const [hoveredRoleId, setHoveredRoleId] = useState<AnimalRoleId | null>(null);
  const [debugMode, setDebugMode] = useState(false);
  const [inspectedZone, setInspectedZone] = useState<InspectableZone | null>(
    null,
  );
  const [showBattleLog, setShowBattleLog] = useState(false);
  const [logTabCenterY, setLogTabCenterY] = useState<number | null>(null);
  const frameContainerRef = useRef<HTMLDivElement | null>(null);
  const mainBoardRef = useRef<HTMLDivElement | null>(null);
  const logBarRef = useRef<HTMLDivElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const [battleLogEntries, setBattleLogEntries] = useState<
    BattleLogTurnRecord[]
  >([]);
  const [unreadLogCount, setUnreadLogCount] = useState(0);
  const battleLogSeqRef = useRef(0);
  const showBattleLogRef = useRef(showBattleLog);
  showBattleLogRef.current = showBattleLog;

  const appendBattleLog = useCallback(
    (prevState: GameState, events: readonly GameEvent[]) => {
      if (events.length === 0) return;
      const names: Partial<Record<PlayerId, string>> = {};
      for (const pid of prevState.playerOrder) {
        names[pid] =
          online?.room.players[pid]?.name ??
          prevState.players[pid]?.name ??
          `Người chơi ${pid.slice(1)}`;
      }
      const seq = ++battleLogSeqRef.current;
      const record = createBattleLogRecord(prevState, events, names, seq);
      setBattleLogEntries((prev) => [...prev, record]);
      if (!showBattleLogRef.current) {
        setUnreadLogCount((c) => c + 1);
      }
    },
    [online?.room.players],
  );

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
    setInspectedZone(null);
    setBattleLogEntries([]);
    setUnreadLogCount(0);
    setLastTurnLog(
      `Ván mới (${online.sanitizedState.gameId}) đã bắt đầu — Chúc bạn chơi vui vẻ!`,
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
    appendBattleLog(prevState, events);

    void playTurnSequence(prevState, nextState, events, () => {
      setLastTurnLog(summarizeEvents(events));
    });
  }, [online?.lastTurn, playTurnSequence, appendBattleLog]);

  // Đồng bộ lại trạng thái khi người chơi F5 hoặc mở lại điện thoại (room_reconnected)
  const lastSyncVersionRef = useRef<number>(online?.syncVersion ?? 0);
  useEffect(() => {
    if (!online || !online.syncVersion) return;
    if (online.syncVersion <= lastSyncVersionRef.current) return;

    lastSyncVersionRef.current = online.syncVersion;
    lastOnlineGameIdRef.current = online.sanitizedState.gameId;
    lastHandledSeqRef.current = online.lastTurn?.seq ?? 0;

    const syncedState = hydrateSanitizedState(online.sanitizedState);
    const syncedStage = getGameStage(syncedState);
    const isSameMatch = trackedGameIdRef.current === syncedState.gameId;
    trackedGameIdRef.current = syncedState.gameId;
    maxStageRef.current = isSameMatch
      ? clampStageForward(maxStageRef.current, syncedStage)
      : syncedStage;
    announcedStageRef.current = maxStageRef.current;

    cancelAnimation(syncedState);
    setGameState(syncedState);
    setAwaitingServer(false);
    setSelection({ phase: "idle" });
    setErrorMsg(null);
    setStageBanner(null);
    setLastTurnLog("Đã đồng bộ lại trạng thái bàn chơi mới nhất.");
  }, [online?.syncVersion, online?.sanitizedState, online?.lastTurn, cancelAnimation]);

  // Nếu Server từ chối nước đi (VD: sai lượt) -> nhả trạng thái chờ & hiện lỗi
  useEffect(() => {
    if (!online?.serverError) return;
    setAwaitingServer(false);
    setErrorMsg(online.serverError);
  }, [online?.serverError]);

  const [stageBanner, setStageBanner] = useState<{
    stage: BannerStage;
    key: number;
  } | null>(null);
  const initialStage = getGameStage(gameState);
  const maxStageRef = useRef<GameStage>(initialStage);
  const announcedStageRef = useRef<GameStage>(initialStage);
  const trackedGameIdRef = useRef<string>(gameState.gameId);
  const bannerTimerRef = useRef<number | null>(null);

  // Tự động đổi 3 giai đoạn nhạc nền theo tỷ lệ số bài còn lại — khóa chỉ tiến lên (early -> mid -> late) trong cùng 1 ván
  const rawStage: GameStage = getGameStage(displayState);
  const isNewTrackedGame = trackedGameIdRef.current !== displayState.gameId;
  const currentStage: GameStage = isNewTrackedGame
    ? rawStage
    : clampStageForward(maxStageRef.current, rawStage);

  useEffect(() => {
    if (trackedGameIdRef.current !== displayState.gameId) {
      trackedGameIdRef.current = displayState.gameId;
      maxStageRef.current = rawStage;
      announcedStageRef.current = rawStage;
      setStageBanner(null);
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
      return;
    }

    if (STAGE_ORDER[currentStage] > STAGE_ORDER[maxStageRef.current]) {
      maxStageRef.current = currentStage;
    }
  }, [displayState.gameId, rawStage, currentStage]);

  useEffect(() => {
    if (displayState.status === "finished") {
      setBgmPhase("stopped");
      return;
    }
    setBgmPhase(currentStage);
  }, [currentStage, displayState.status, setBgmPhase]);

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

  const [turnNotice, setTurnNotice] = useState<{
    key: number;
    playerId: PlayerId;
    label: string;
  } | null>(null);
  const turnNoticeTimerRef = useRef<number | null>(null);
  const lastNotifiedTurnKeyRef = useRef<string | null>(null);

  // Xóa bộ đếm chưa đọc khi mở Nhật kí & hỗ trợ phím Esc để trượt đóng nhanh
  useEffect(() => {
    if (!showBattleLog) return;
    setUnreadLogCount(0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !inspectedRole && !showCheatsheet) {
        setShowBattleLog(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showBattleLog, inspectedRole, showCheatsheet]);

  // Dọn timer khi unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (turnNoticeTimerRef.current !== null) {
        window.clearTimeout(turnNoticeTimerRef.current);
      }
    };
  }, []);

  // Tắt nhạc nền sạch sẽ khi rời màn hình bàn chơi
  useEffect(() => {
    return () => {
      setBgmPhase("stopped", { immediate: true });
    };
  }, [setBgmPhase]);

  const isOnline = Boolean(online);
  const viewerId: PlayerId = online ? online.playerId : displayState.currentTurn;
  const isMyTurn = displayState.currentTurn === viewerId;

  // UX-02: Phát chuông nhẹ (tôn trọng Mute) + banner "Đến lượt bạn!" khi lượt vừa chuyển sang viewerId
  useEffect(() => {
    if (displayState.status !== "playing" || isAnimating) return;

    const currentTurn = displayState.currentTurn;
    const shouldNotify = isOnline
      ? currentTurn === viewerId
      : displayState.turnNumber > 1;
    if (!shouldNotify) return;

    const turnKey = `${displayState.gameId}:${displayState.turnNumber}:${currentTurn}`;
    if (lastNotifiedTurnKeyRef.current === turnKey) return;
    lastNotifiedTurnKeyRef.current = turnKey;

    const activePlayerName =
      displayState.players[currentTurn]?.name ?? getPlayerColor(currentTurn).shortLabel;
    const label = isOnline
      ? "Đến lượt bạn!"
      : `Đến lượt ${activePlayerName}!`;

    playTurnCue();
    setTurnNotice((prev) => ({
      key: (prev?.key ?? 0) + 1,
      playerId: currentTurn,
      label,
    }));

    if (turnNoticeTimerRef.current !== null) {
      window.clearTimeout(turnNoticeTimerRef.current);
    }
    turnNoticeTimerRef.current = window.setTimeout(() => {
      setTurnNotice(null);
      turnNoticeTimerRef.current = null;
    }, 1700);
  }, [
    displayState.status,
    displayState.gameId,
    displayState.turnNumber,
    displayState.currentTurn,
    displayState.players,
    isAnimating,
    isOnline,
    viewerId,
    playTurnCue,
  ]);
  const canPlayNow =
    !isShowcaseActive &&
    !isAnimating &&
    !awaitingServer &&
    displayState.status === "playing" &&
    (!isOnline || isMyTurn);

  const handleCardSelect = useCallback(
    (card: CardInstance) => {
      if (isShowcaseActive || !canPlayNow) return;
      setErrorMsg(null);
      setSelection((prev) => {
        if (prev.phase !== "idle" && prev.card.id === card.id) {
          return { phase: "idle" };
        }
        return startCardSelection(gameStateRef.current, card);
      });
    },
    [isShowcaseActive, canPlayNow],
  );

  const handleQueueTargetClick = useCallback(
    (targetCard: CardInstance) => {
      if (!canPlayNow) return;
      setSelection((prev) =>
        selectQueueTarget(gameStateRef.current, prev, targetCard),
      );
    },
    [canPlayNow],
  );

  const handleInspectHandCard = useCallback(
    (roleId: AnimalRoleId, ownerId?: PlayerId) => {
      setInspectedRole({ roleId, ownerId });
    },
    [],
  );

  const handleInspectQueueRole = useCallback(
    (roleId: AnimalRoleId, ownerId?: PlayerId) => {
      setInspectedRole({ roleId, ownerId });
    },
    [],
  );

  const handleHoverRole = useCallback((roleId: AnimalRoleId | null) => {
    setHoveredRoleId(roleId);
  }, []);

  const onlineRoom = online?.room;
  const orderedOpponents: OpponentStripItem[] = useMemo(() => {
    const order = displayState.playerOrder;
    const myIdx = order.indexOf(viewerId);
    const rotated =
      myIdx === -1
        ? order.filter((pid) => pid !== viewerId)
        : [...order.slice(myIdx + 1), ...order.slice(0, myIdx)];

    return rotated.map((pid) => {
      const pState = displayState.players[pid];
      const roomPlayer = onlineRoom?.players[pid];
      return {
        id: pid,
        name: roomPlayer?.name ?? pState?.name ?? `Người chơi ${pid.slice(1)}`,
        handCount: pState?.hand.length ?? 0,
        deckCount: pState?.deck.length ?? 0,
        score: displayState.scores[pid] ?? { animalCount: 0, totalPoints: 0 },
        isCurrentTurn:
          displayState.status === "playing" &&
          displayState.currentTurn === pid,
        connected: roomPlayer ? roomPlayer.connected : true,
      };
    });
  }, [displayState, viewerId, onlineRoom]);

  const gameOverNameMap = useMemo(() => {
    const map: Partial<Record<PlayerId, string>> = {};
    for (const pid of gameState.playerOrder) {
      map[pid] =
        onlineRoom?.players[pid]?.name ??
        gameState.players[pid]?.name ??
        `Người chơi ${pid.slice(1)}`;
    }
    return map;
  }, [gameState.playerOrder, gameState.players, onlineRoom]);

  const hasTheme = Boolean(theme);

  // Đo vị trí nút dọc "Nhật kí":
  // - Đủ chỗ bên phải khung hàng chờ -> căn giữa đúng chiều dọc khung hàng chờ
  // - Màn hình hẹp -> đặt vào khoảng trống phía trên khung hàng chờ, tránh tì lên banner trên
  const updateLogTabPosition = useCallback(() => {
    const frameEl = frameContainerRef.current;
    const boardEl = mainBoardRef.current;
    const logEl = logBarRef.current;
    const stageEl = stageBoxRef.current;
    if (!frameEl || !boardEl || !logEl || !stageEl) return;

    const frameRect = frameEl.getBoundingClientRect();
    const boardRect = boardEl.getBoundingClientRect();
    const logRect = logEl.getBoundingClientRect();
    const stageRect = stageEl.getBoundingClientRect();

    const rightMargin = boardRect.right - stageRect.right;
    if (rightMargin >= 36) {
      const stageCenterY = stageRect.top + stageRect.height / 2 - frameRect.top;
      setLogTabCenterY(Math.round(stageCenterY));
      return;
    }

    const headerBottom = logRect.bottom - frameRect.top;
    const mobileHeaderOffset = window.innerWidth < 768 ? 58 : 0;
    const stageTop = stageRect.top - mobileHeaderOffset - frameRect.top;
    const halfTabH = 42;
    const minCenterY = headerBottom + halfTabH + 6;
    const maxCenterY = Math.max(minCenterY, stageTop - halfTabH - 6);
    const gapMid = (headerBottom + stageTop) / 2;
    const clampedCenterY = Math.min(maxCenterY, Math.max(minCenterY, gapMid));
    setLogTabCenterY(Math.round(clampedCenterY));
  }, []);

  useLayoutEffect(() => {
    if (!hasTheme) return;
    updateLogTabPosition();

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateLogTabPosition())
        : null;

    if (ro) {
      if (frameContainerRef.current) ro.observe(frameContainerRef.current);
      if (mainBoardRef.current) ro.observe(mainBoardRef.current);
      if (stageBoxRef.current) ro.observe(stageBoxRef.current);
      if (logBarRef.current) ro.observe(logBarRef.current);
    }
    window.addEventListener("resize", updateLogTabPosition);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", updateLogTabPosition);
    };
  }, [
    hasTheme,
    updateLogTabPosition,
    orderedOpponents.length,
    isWideDesktop,
    mode,
    showBattleLog,
  ]);

  if (!theme) {
    return (
      <div className="flex h-dvh items-center justify-center bg-stone-950 text-2xl text-amber-200">
        Đang tải bàn chơi...
      </div>
    );
  }

  const myPlayer = displayState.players[viewerId] ?? {
    id: viewerId,
    name: viewerId.toUpperCase(),
    hand: [],
    deck: [],
  };
  const activeTurnName =
    online?.room.players[displayState.currentTurn]?.name ??
    displayState.players[displayState.currentTurn]?.name ??
    displayState.currentTurn.toUpperCase();
  const isSelfDisconnected = Boolean(online && online.isSocketConnected === false);
  const isOpponentDisconnected = orderedOpponents.some((o) => !o.connected);
  const viewerScore = displayState.scores[viewerId] ?? {
    animalCount: 0,
    totalPoints: 0,
  };
  const viewerColor = getPlayerColor(viewerId);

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
    setInspectedZone(null);
    setBattleLogEntries([]);
    setUnreadLogCount(0);
    const nextStage = getGameStage(next);
    maxStageRef.current = nextStage;
    announcedStageRef.current = nextStage;
    setStageBanner(null);
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    lastNotifiedTurnKeyRef.current = null;
    setTurnNotice(null);
    if (turnNoticeTimerRef.current !== null) {
      window.clearTimeout(turnNoticeTimerRef.current);
      turnNoticeTimerRef.current = null;
    }
    setLastTurnLog(hintLog);
  };

  const switchMode = (nextMode: BoardMode) => {
    setShowcaseMode("none");
    setMode(nextMode);
    if (nextMode === "local") {
      applyFreshState(
        createLocalMatch(localPlayerCount),
        `Ván mới ${localPlayerCount} người chơi đã sẵn sàng — Mỗi bên 12 lá (4 trên tay, 8 trong bộ)!`,
      );
    } else {
      applyFreshState(
        createSandboxState(sandboxGroup, sandboxPreset),
        getSandboxHint(sandboxPreset, (id) => getRoleText(id).name),
      );
    }
  };

  const switchLocalPlayerCount = (count: 2 | 3 | 4) => {
    setShowcaseMode("none");
    setLocalPlayerCount(count);
    setMode("local");
    applyFreshState(
      createLocalMatch(count),
      `Ván đấu Local ${count} người chơi (12 lá mỗi bên) — Chúc bạn chơi vui vẻ!`,
    );
  };

  const toggleThinShowcase = () => {
    if (showcaseMode === "thin_4p") {
      switchLocalPlayerCount(localPlayerCount);
      return;
    }
    setMode("local");
    setShowcaseMode("thin_4p");
    applyFreshState(
      createThinShowcaseState(),
      "Scene trưng bày Thìn 4P — Chỉ xem tổng quan hình ảnh (tắt luật & không đánh bài).",
    );
  };

  const loadDragonScenario = (scenarioId: DragonScenarioId) => {
    const meta = DRAGON_SCENARIOS.find((s) => s.id === scenarioId);
    setMode("local");
    setShowcaseMode("none");
    setShowDragonPanel(true);
    setActiveDragonScenario(scenarioId);
    applyFreshState(
      createDragonScenarioState(scenarioId),
      meta ? `[Test Rồng] ${meta.title} — ${meta.hint}` : null,
    );
  };

  const toggleFourCardsShowcase = () => {
    if (showcaseMode === "four_cards") {
      switchLocalPlayerCount(localPlayerCount);
      return;
    }
    setMode("local");
    setShowcaseMode("four_cards");
    applyFreshState(
      createFourCardsShowcaseState(showcaseOwner),
      `Scene trưng bày 4 Lá Bài (${showcaseOwner.toUpperCase()}) — Thìn · Sửu · Dần · Dậu (tắt luật & không đánh bài).`,
    );
  };

  const changeFourCardsOwner = (pid: PlayerId) => {
    setShowcaseOwner(pid);
    if (showcaseMode === "four_cards") {
      applyFreshState(
        createFourCardsShowcaseState(pid),
        `Scene trưng bày 4 Lá Bài (${pid.toUpperCase()}) — Thìn · Sửu · Dần · Dậu (tắt luật & không đánh bài).`,
      );
    }
  };

  const handlePlayAgain = () => {
    playSfx("card_play");
    setShowcaseMode("none");
    if (mode === "local") {
      applyFreshState(
        createLocalMatch(localPlayerCount),
        `Ván mới ${localPlayerCount} người chơi đã sẵn sàng — Xáo lại đủ 12 lá mỗi bên!`,
      );
    } else {
      applyFreshState(
        createSandboxState(sandboxGroup, sandboxPreset),
        getSandboxHint(sandboxPreset, (id) => getRoleText(id).name),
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
      getSandboxHint(nextPreset, (id) => getRoleText(id).name),
    );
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
      appendBattleLog(prevState, events);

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
  const myWantsRematch = Boolean(
    online && online.room.players[online.playerId]?.wantsRematch,
  );
  const onlineList = online
    ? ALL_PLAYER_IDS.map((pid) => online.room.players[pid]).filter(
        (p): p is RoomPlayerSummary => Boolean(p && p.connected),
      )
    : [];
  const readyCount = onlineList.filter((p) => p.wantsRematch).length;
  const playAgainDisabled = online
    ? myWantsRematch || onlineList.length < 2
    : false;
  const playAgainLabel = online
    ? onlineList.length < 2
      ? "Chưa đủ người để đấu lại"
      : myWantsRematch
        ? `Chờ người chơi khác (${readyCount}/${onlineList.length})...`
        : `Đấu lại (${readyCount}/${onlineList.length} đã sẵn sàng)`
    : "Chơi lại";

  const debugToggleButton = (
    <button
      type="button"
      onClick={() => {
        setDebugMode((prev) => {
          const next = !prev;
          if (!next) setInspectedZone(null);
          return next;
        });
      }}
      aria-pressed={debugMode}
      title={
        debugMode
          ? "Tắt Debug Mode (tắt bấm xem Hạ Giới & Cổng Nam Thiên Môn)"
          : "Bật Debug Mode (cho phép bấm vào Hạ Giới & Cổng Nam Thiên Môn để xem các lá bên trong)"
      }
      className={`cursor-pointer border px-1.5 py-0.5 font-bold transition-colors sm:px-2 ${
        debugMode
          ? "border-cyan-300 bg-cyan-500/25 text-cyan-200 shadow-[0_0_8px_rgba(34,211,238,0.35)]"
          : "border-white/25 bg-black/50 text-amber-100/75 hover:bg-white/10"
      }`}
    >
      <span>Debug</span>
      <span className="hidden sm:inline">{debugMode ? ": Bật" : ": Tắt"}</span>
    </button>
  );

  return (
    <div
      style={{
        backgroundColor: theme.palette.boardBg,
        color: theme.palette.textPrimary,
      }}
      className="app-screen-locked safe-top fixed inset-0 overflow-hidden select-none"
    >
      <div
        ref={frameContainerRef}
        className="relative flex h-full w-full overflow-x-clip overflow-y-hidden"
      >
        {/* Khung bàn chơi chính:
            - PC màn lớn (isWideDesktop): co flex-1 mượt sát mép bảng Nhật kí (không tạo khoảng hở, thao tác song song).
            - Cửa sổ nhỏ / Mobile (!isWideDesktop): giữ nguyên vị trí và làm mờ nhẹ khi Nhật kí trượt đè lên. */}
        <div
          ref={mainBoardRef}
          className={`relative flex h-full min-w-0 flex-1 flex-col transition-[filter] duration-300 ease-out ${
            showBattleLog && !isWideDesktop ? "blur-[3px] brightness-75" : ""
          }`}
        >
          {/* KHU VỰC 1: Thanh trên */}
      <TopBar
        state={displayState}
        viewerId={viewerId}
        speed={speed}
        modeLabel={
          online
            ? `Online · #${online.roomCode}`
            : mode === "sandbox"
              ? "Sandbox"
              : `Local ${displayState.playerOrder.length}P`
        }
        onToggleSpeed={() =>
          setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 0.5 : 1))
        }
        onBack={onBack}
        onOpenCheatsheet={() => setShowCheatsheet(true)}
      />

      {/* Dải điều khiển chế độ (Local 2P/3P/4P & Sandbox) hoặc thông tin Phòng Online */}
      <div className="flex h-7 shrink-0 items-center justify-between gap-2 bg-black/25 px-2 text-xs sm:px-4 sm:text-sm">
        {online ? (
          <>
            <div className="flex items-center gap-1.5">
              <span className="border border-amber-400/60 bg-black/50 px-1.5 py-0.5 text-amber-200">
                Phòng: <strong>#{online.roomCode}</strong>
              </span>
              {isOpponentDisconnected ? (
                <span className="animate-pulse border border-amber-400 bg-amber-950/90 px-1.5 py-0.5 font-bold text-amber-200">
                  Có người mất kết nối...
                </span>
              ) : (
                <span className="hidden text-emerald-300 sm:inline">
                  ● {orderedOpponents.length + 1} người trong trận
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {debugToggleButton}
              <button
                type="button"
                onClick={online.onLeaveRoom}
                className="cursor-pointer border border-white/30 bg-black/50 px-2 py-0.5 hover:bg-white/10"
              >
                Rời phòng
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1">
              {mode === "local" && (
                <div className="flex items-center overflow-hidden border border-amber-400/50 bg-black/45">
                  {([2, 3, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => switchLocalPlayerCount(cnt)}
                      className={`cursor-pointer px-1.5 py-0.5 font-bold transition-colors sm:px-2 ${
                        !isShowcaseActive && localPlayerCount === cnt
                          ? "bg-amber-400 text-black"
                          : "text-amber-200/80 hover:bg-white/10"
                      }`}
                    >
                      {cnt}P
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={toggleThinShowcase}
                    title="Scene xem tổng quan 4 Thìn (4 màu trên tay + 4 màu trên sân, không áp luật chơi)"
                    className={`cursor-pointer border-l border-amber-400/40 px-1.5 py-0.5 font-bold transition-colors sm:px-2 ${
                      showcaseMode === "thin_4p"
                        ? "bg-rose-500 text-white"
                        : "text-rose-200/90 hover:bg-white/10"
                    }`}
                  >
                    Thìn 4P
                  </button>
                  <button
                    type="button"
                    onClick={toggleFourCardsShowcase}
                    title="Scene xem tổng quan 4 lá bài pre-baked: Thìn, Sửu, Dần, Dậu (đổi màu P1–P4, không áp luật chơi)"
                    className={`cursor-pointer border-l border-amber-400/40 px-1.5 py-0.5 font-bold transition-colors sm:px-2 ${
                      showcaseMode === "four_cards"
                        ? "bg-emerald-500 text-black"
                        : "text-emerald-200/90 hover:bg-white/10"
                    }`}
                  >
                    4 Lá Bài
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!showDragonPanel) {
                        loadDragonScenario(activeDragonScenario);
                      } else {
                        setShowDragonPanel(false);
                      }
                    }}
                    title="Mở bộ 6 kịch bản test animation Thìn (Move, Dash, vs Khỉ, vs Rồng, Bị đuổi, Full #5)"
                    className={`cursor-pointer border-l border-amber-400/40 px-1.5 py-0.5 font-bold transition-colors sm:px-2 ${
                      showDragonPanel
                        ? "bg-cyan-400 text-black"
                        : "text-cyan-200/90 hover:bg-white/10"
                    }`}
                  >
                    Test Rồng
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  switchMode(mode === "local" ? "sandbox" : "local")
                }
                className="cursor-pointer border border-amber-400/60 bg-black/50 px-1.5 py-0.5 text-amber-200 hover:bg-white/10 sm:px-2"
              >
                {mode === "local" ? "Local" : "Sandbox"}
              </button>
            </div>

            <div className="flex items-center gap-1">
              {debugToggleButton}
              {mode === "sandbox" ? (
                <>
                  <button
                    type="button"
                    onClick={cycleSandboxPreset}
                    title="Đổi kịch bản test"
                    className="cursor-pointer border border-emerald-400/60 bg-black/50 px-1.5 py-0.5 text-emerald-200 hover:bg-white/10 sm:px-2"
                  >
                    {PRESET_LABEL[sandboxPreset]}
                  </button>
                  {!isCustomPreset && (
                    <button
                      type="button"
                      onClick={cycleSandboxHand}
                      title="Đổi 4 lá trên tay để test đủ 12 nhân vật"
                      className="cursor-pointer border border-cyan-400/60 bg-black/50 px-1.5 py-0.5 text-cyan-200 hover:bg-white/10 sm:px-2"
                    >
                      Nhóm {sandboxGroup + 1}/3
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePlayAgain}
                    title="Đặt lại kịch bản hiện tại"
                    className="cursor-pointer border border-white/30 bg-black/50 px-1.5 py-0.5 hover:bg-white/10 sm:px-2"
                  >
                    ↺
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handlePlayAgain}
                  className="cursor-pointer border border-white/30 bg-black/50 px-2 py-0.5 hover:bg-white/10"
                >
                  Ván mới
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Bộ chọn nhanh 6 kịch bản test animation của Thìn (chỉ hiện khi bật Test Rồng ở Local Playtest) */}
      {!online && mode === "local" && showDragonPanel && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-y border-cyan-400/45 bg-slate-950/90 px-2 py-1 text-xs sm:px-4">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 font-bold text-cyan-300">
              Dragon Scenarios:
            </span>
            {DRAGON_SCENARIOS.map((sc) => {
              const active = activeDragonScenario === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => loadDragonScenario(sc.id)}
                  title={sc.title}
                  className={`cursor-pointer border px-1.5 py-0.5 font-bold transition-colors ${
                    active
                      ? "border-cyan-200 bg-cyan-400 text-black"
                      : "border-cyan-400/40 bg-black/50 text-cyan-100/90 hover:bg-cyan-950"
                  }`}
                >
                  {sc.shortLabel}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => loadDragonScenario(activeDragonScenario)}
              title="Đặt lại / phát lại kịch bản hiện tại"
              className="cursor-pointer border border-amber-300/60 bg-black/50 px-1.5 py-0.5 font-bold text-amber-200 hover:bg-white/10"
            >
              ↺ Replay
            </button>
            <button
              type="button"
              onClick={() => setShowSpawnBoxDebug((v) => !v)}
              title="Hiện/ẩn khung debug của Invisible Spawn Box cạnh ô #5"
              className={`cursor-pointer border px-1.5 py-0.5 font-bold transition-colors ${
                showSpawnBoxDebug
                  ? "border-cyan-200 bg-cyan-500/30 text-cyan-200"
                  : "border-white/30 bg-black/50 text-white/75 hover:bg-white/10"
              }`}
            >
              Spawn Box {showSpawnBoxDebug ? "ON" : "OFF"}
            </button>
            <div className="flex overflow-hidden border border-white/30 bg-black/50">
              {([0.5, 1, 1.5] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  className={`cursor-pointer px-1.5 py-0.5 font-bold ${
                    speed === spd
                      ? "bg-amber-400 text-black"
                      : "text-amber-100/75 hover:bg-white/10"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dải 1-3 Đối thủ xoay theo vòng chơi từ sau viewerId */}
      <OpponentStrip opponents={orderedOpponents} />

      {/* Thanh thông báo cố định h-6 */}
      <div
        ref={logBarRef}
        className={`flex h-6 shrink-0 items-center justify-center gap-2 truncate px-3 text-center text-xs transition-colors sm:text-sm ${
          showcaseMode === "four_cards"
            ? "bg-black/55 text-emerald-200"
            : errorMsg
              ? "bg-rose-950/90 text-rose-200"
              : isSelfDisconnected
                ? "animate-pulse bg-rose-950/90 font-bold text-rose-200"
                : isOpponentDisconnected
                  ? "animate-pulse bg-amber-900/85 font-bold text-amber-100"
                  : animFx.bannerText
                    ? "bg-amber-500/25 font-bold text-amber-200"
                    : lastTurnLog
                      ? "bg-black/45 text-amber-200/90"
                      : "bg-transparent text-transparent"
        }`}
      >
        {showcaseMode === "four_cards"
          ? `Scene 4 Lá Bài (${getPlayerColor(showcaseOwner).shortLabel}) — Thìn · Sửu · Dần · Dậu · Chỉ xem (tắt luật chơi)`
          : errorMsg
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
        stageBoxRef={stageBoxRef}
        state={displayState}
        spriteSize={queueSprite}
        speed={speed}
        animFx={animFx}
        isAnimating={isAnimating}
        hoveredRoleId={hoveredRoleId}
        debugMode={debugMode}
        onInspectZone={(zone) => {
          if (debugMode) setInspectedZone(zone);
        }}
        targetSelectionActive={targetSelectionActive}
        validTargetIds={validTargetIds}
        selectedTargetId={selectedTargetId}
        mimicSourceId={mimicSourceId}
        showSpawnBoxDebug={showSpawnBoxDebug}
        onSelectTarget={handleQueueTargetClick}
        onInspect={handleInspectQueueRole}
        onHoverRole={handleHoverRole}
      />

      {/* KHU VỰC 3: Tay bài người chơi (khóa cứng chiều cao) */}
      <footer
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
        }}
        className={`shrink-0 border-t-2 px-2 pt-2 shadow-[0_-3px_0_0_#000] sm:px-4 ${
          is2kPc
            ? "pt-1.5 pb-4"
            : isWideHandTray
              ? "pt-1.5 pb-3"
              : isShortLaptop
                ? "pb-3"
                : "pb-[max(12px,env(safe-area-inset-bottom))] md:pb-5 xl:pb-6"
        }`}
      >
        <div
          className={`mx-auto w-full ${
            is2kPc
              ? "max-w-[1520px]"
              : isTallFullHd
                ? "max-w-[1320px]"
                : isWideHandTray
                  ? "max-w-[1160px]"
                  : isMediumPc
                    ? "max-w-[980px]"
                    : "max-w-[760px]"
          }`}
        >
          {/* Thanh điều khiển cố định chiều cao; thu gọn khoảng trống thừa trên PC rộng để lá bài sát gọn lên trên */}
          <div
            className={`flex items-center ${
              is2kPc || isTallFullHd
                ? "mb-1 h-10"
                : isWideHandTray
                  ? "mb-1 h-10"
                  : "mb-1.5 h-11 sm:mb-2 sm:h-12"
            }`}
          >
            {isFinishedAndSettled && hideGameOverModal ? (
              <div className="flex h-full w-full items-center justify-between gap-2 border-2 border-amber-400 bg-black/70 px-2 sm:px-3">
                <span className="truncate text-sm text-amber-200 sm:text-lg">
                  Ván đấu đã kết thúc — Đang xem lại bàn cờ
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHideGameOverModal(false)}
                    className="cursor-pointer border border-amber-300 bg-black/50 px-2.5 py-0.5 text-sm text-amber-200 hover:bg-amber-400/15 sm:text-base"
                  >
                    Bảng tổng kết
                  </button>
                  <button
                    type="button"
                    disabled={playAgainDisabled}
                    onClick={online ? online.onRematch : handlePlayAgain}
                    style={{
                      backgroundColor: theme.palette.accent,
                      color: "#000",
                    }}
                    className="cursor-pointer border border-black px-3 py-0.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55 sm:text-base"
                  >
                    {playAgainLabel}
                  </button>
                </div>
              </div>
            ) : isAnimating ? (
              <div className="flex h-full w-full items-center justify-center gap-2 border-2 border-amber-400/70 bg-black/60 px-3 text-sm text-amber-200 sm:text-lg">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-300" />
                <span>
                  Đang diễn hoạt ({speed}x) — vui lòng chờ xong lượt...
                </span>
              </div>
            ) : awaitingServer ? (
              <div className="flex h-full w-full items-center justify-center gap-2 border-2 border-cyan-400/70 bg-black/60 px-3 text-sm text-cyan-200 sm:text-lg">
                Đang gửi nước đi lên máy chủ...
              </div>
            ) : isOnline && !isMyTurn && displayState.status === "playing" ? (
              <div className="flex h-full w-full items-center justify-between gap-2 border border-white/25 bg-black/55 px-3 text-sm sm:text-base">
                <span className="truncate text-amber-200">
                  ⏳ Đang chờ <strong>{activeTurnName}</strong> đánh bài...
                </span>
                <div className="flex shrink-0 items-center gap-2 text-xs sm:text-sm">
                  <span
                    style={{
                      borderColor: viewerColor.border,
                      backgroundColor: viewerColor.softBg,
                    }}
                    className="hidden border px-1.5 py-0.5 tabular-nums sm:inline"
                  >
                    {viewerScore.animalCount} vào · ★{viewerScore.totalPoints}
                  </span>
                  <span className="opacity-80">
                    Bộ còn: <strong>{myPlayer.deck.length}</strong>
                  </span>
                </div>
              </div>
            ) : showcaseMode === "four_cards" ? (
              <div
                className={`flex h-full w-full items-center justify-between gap-2 ${
                  is2kPc
                    ? "text-xl"
                    : isWideHandTray
                      ? "text-lg"
                      : "text-xs sm:text-base"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-bold text-amber-200">
                    Chọn màu người chơi:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {ALL_PLAYER_IDS.map((pid) => {
                      const pColor = getPlayerColor(pid);
                      const active = showcaseOwner === pid;
                      const labelMap: Record<PlayerId, string> = {
                        p1: "P1 · Đỏ",
                        p2: "P2 · Xanh",
                        p3: "P3 · Cam",
                        p4: "P4 · Tím",
                      };
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => changeFourCardsOwner(pid)}
                          style={{
                            backgroundColor: active
                              ? pColor.badgeBg
                              : "rgba(0,0,0,0.45)",
                            borderColor: pColor.border,
                            color: active ? pColor.badgeText : pColor.border,
                          }}
                          className={`cursor-pointer border-2 px-2.5 py-0.5 leading-tight font-bold transition-all sm:px-3 ${
                            active
                              ? "shadow-[0_0_10px_rgba(253,224,71,0.45)]"
                              : "opacity-80 hover:opacity-100"
                          }`}
                        >
                          <span className="hidden sm:inline">
                            {labelMap[pid]}
                          </span>
                          <span className="sm:hidden">{pColor.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <span
                  className={`hidden min-w-0 truncate text-right opacity-75 md:inline ${
                    is2kPc
                      ? "text-lg"
                      : isWideHandTray
                        ? "text-base"
                        : "text-xs sm:text-sm"
                  }`}
                >
                  Bấm &ldquo;?&rdquo; hoặc di chuột để kiểm tra kỹ năng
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
                className={`flex h-full w-full items-center justify-between gap-2 ${
                  is2kPc
                    ? "text-xl"
                    : isWideHandTray
                      ? "text-lg"
                      : "text-xs sm:text-base"
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap sm:gap-2">
                  {/* Badge phe & điểm của chính viewerId */}
                  <div
                    style={{
                      borderColor: viewerColor.border,
                      backgroundColor: viewerColor.softBg,
                    }}
                    className={`flex items-center gap-1 border py-0.5 tabular-nums ${
                      isWideHandTray ? "gap-1.5 px-2.5" : "px-1.5 sm:px-2"
                    }`}
                  >
                    <span
                      style={{
                        backgroundColor: viewerColor.badgeBg,
                        color: viewerColor.badgeText,
                      }}
                      className={`border border-black px-1 leading-tight font-bold ${
                        isWideHandTray
                          ? "text-sm"
                          : "text-[10px] sm:text-xs"
                      }`}
                    >
                      {viewerColor.shortLabel}
                    </span>
                    <span className="font-bold text-amber-100">
                      {isOnline ? "Bạn" : myPlayer.name}
                    </span>
                    <span className="text-amber-200">
                      · <strong>{viewerScore.animalCount}</strong> vào · ★
                      {viewerScore.totalPoints}
                    </span>
                  </div>

                  <div
                    className={`flex items-center gap-1 border border-amber-400/50 bg-black/45 py-0.5 ${
                      isWideHandTray ? "gap-1.5 px-2.5" : "px-1.5 sm:px-2"
                    }`}
                  >
                    {cardBackUrl ? (
                      <img
                        src={cardBackUrl}
                        alt="Bộ bài"
                        decoding="async"
                        className={`pixelated object-contain ${
                          isWideHandTray
                            ? "h-6 w-4"
                            : "h-4 w-3 sm:h-5 sm:w-3.5"
                        }`}
                      />
                    ) : (
                      <span className="inline-block h-3.5 w-2.5 border border-amber-300 bg-red-800 sm:h-4 sm:w-3" />
                    )}
                    <span>
                      Bộ: <strong>{myPlayer.deck.length}</strong>
                    </span>
                  </div>
                </div>

                <span
                  className={`hidden min-w-0 truncate text-right opacity-75 md:inline ${
                    is2kPc
                      ? "text-lg"
                      : isWideHandTray
                        ? "text-base"
                        : "text-xs sm:text-sm"
                  }`}
                >
                  Chạm bài để đánh · Bấm &ldquo;?&rdquo; để xem chiêu
                </span>
              </div>
            )}
          </div>

          {/* Khung 4 lá bài cố định chiều cao để sân khấu đứng yên tuyệt đối; chừa pt-2 phía trên cho hiệu ứng chọn nâng -6px */}
          <div
            className={`grid grid-cols-4 justify-items-center overflow-visible pt-2 ${
              is2kPc
                ? "h-[468px] gap-6"
                : isTallFullHd
                  ? "h-[392px] gap-6"
                  : isWideHandTray
                    ? "h-[336px] gap-5"
                    : isMediumPc
                      ? "h-[288px] gap-4"
                      : isShortLaptop
                        ? "h-[200px] gap-2.5"
                        : "h-[146px] gap-1.5 sm:h-[180px] sm:gap-2.5 md:h-[216px] lg:h-[236px] lg:gap-3 xl:h-[242px]"
            }`}
          >
            {myPlayer.hand.length === 0 ? (
              <div className="col-span-4 flex h-full w-full items-center justify-center border-2 border-dashed border-white/20 bg-black/25 text-base text-amber-200/70 sm:text-xl">
                Đã đánh hết bài trên tay
              </div>
            ) : (
              Array.from({ length: 4 }).map((_, slotIdx) => {
                const card = myPlayer.hand[slotIdx];
                if (!card) {
                  return (
                    <div
                      key={`empty-slot-${slotIdx}`}
                      className="flex h-full w-full items-end justify-center"
                    >
                      <div className="flex aspect-[3/4] max-h-full w-full max-w-full items-center justify-center border-2 border-dashed border-white/15 bg-black/20 text-xs text-white/30 sm:h-full sm:w-auto sm:text-sm">
                        Trống
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={card.id}
                    className="flex h-full w-full items-end justify-center"
                  >
                    <div className="aspect-[3/4] max-h-full w-full max-w-full sm:h-full sm:w-auto">
                      <HandCard
                        card={card}
                        spriteSize={handSprite}
                        compact={isCompactHand}
                        selected={!isAnimating && selectedCardId === card.id}
                        disabled={!canPlayNow && !isShowcaseActive}
                        onSelect={handleCardSelect}
                        onInspect={handleInspectHandCard}
                        onHoverRole={handleHoverRole}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
          </div>
        </footer>

          {/* Lớp phủ mờ phần bàn chơi khi Nhật kí trượt đè lên ở màn hình nhỏ/vừa: chạm để đóng */}
          {showBattleLog && !isWideDesktop && (
            <button
              type="button"
              aria-label="Đóng Nhật kí trận đấu"
              onClick={() => setShowBattleLog(false)}
              className="absolute inset-0 z-30 cursor-pointer bg-black/35"
            />
          )}
        </div>

        {/* Slide Drawer Nhật kí trận đấu (DEV-01) */}
        <BattleLogDrawer
          open={showBattleLog}
          isWideDesktop={isWideDesktop}
          tabCenterY={logTabCenterY}
          entries={battleLogEntries}
          unreadCount={unreadLogCount}
          playerNames={gameOverNameMap}
          onToggle={() => setShowBattleLog((v) => !v)}
          onClose={() => setShowBattleLog(false)}
        />
      </div>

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

      {/* Popup xem danh sách các lá trong Hạ Giới / Cổng Nam Thiên Môn (UX-03, bật qua Debug Mode DEV-02) */}
      <ZoneCardsModal
        zone={debugMode ? inspectedZone : null}
        cards={
          inspectedZone === "gate"
            ? displayState.gateZone
            : inspectedZone === "banished"
              ? displayState.banishedZone
              : []
        }
        playerOrder={displayState.playerOrder}
        playerNames={gameOverNameMap}
        onClose={() => setInspectedZone(null)}
      />

      {/* Bảng Tổng Kết Phong Cách Tết (Ticket 3.4) */}
      {isFinishedAndSettled && !hideGameOverModal && (
        <GameOverModal
          state={gameState}
          viewerId={viewerId}
          isOnline={isOnline}
          playerNames={gameOverNameMap}
          onPlayAgain={online ? online.onRematch : handlePlayAgain}
          playAgainDisabled={playAgainDisabled}
          playAgainLabel={playAgainLabel}
          onInspectBoard={() => setHideGameOverModal(true)}
          onBackHome={online ? online.onLeaveRoom : onBack}
        />
      )}

      {/* Popup Cẩm Nang 12 Nhân Vật — mở/đóng độc lập, không ảnh hưởng trạng thái đang chọn */}
      <CheatsheetModal
        open={showCheatsheet}
        onClose={() => setShowCheatsheet(false)}
        inMatch
      />

      {/* Thông báo nổi + chuông nhẹ khi đến lượt người chơi (UX-02) */}
      <TurnNoticeBanner notice={turnNotice} />

      {/* Banner thông báo chuyển giai đoạn Giữa trận / Chặng cuối theo nhịp nhạc */}
      <StageTransitionBanner
        stage={stageBanner?.stage ?? null}
        bannerKey={stageBanner?.key ?? 0}
      />
    </div>
  );
}
