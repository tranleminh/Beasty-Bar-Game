import { useEffect, useState } from "react";
import {
  createGame,
  type AnimalRoleId,
  type CardInstance,
  type GameState,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { useThemeAsset } from "../theme/useThemeAsset";
import { TopBar, type PlaybackSpeed } from "../components/game/TopBar";
import { QueueStage } from "../components/game/QueueStage";
import { HandCard } from "../components/game/HandCard";
import { CardDetailModal } from "../components/game/CardDetailModal";

function useResponsiveSpriteSizes() {
  const [width, setWidth] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024,
  );

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Giữ kích thước bội số nguyên (48px / 96px) để pixel art luôn sắc nét
  if (width >= 1280) {
    return { queueSprite: 96, handSprite: 64 };
  }
  if (width >= 768) {
    return { queueSprite: 64, handSprite: 48 };
  }
  return { queueSprite: 48, handSprite: 48 };
}

/**
 * Tạo trạng thái mẫu cho Ticket 3.1 (đủ 5 ô hàng chờ & 4 lá trên tay)
 * để kiểm thử hiển thị Responsive trên Desktop, iPhone SE và iPhone 14.
 */
function createLayoutDemoState(filledQueue: boolean): GameState {
  const base = createGame({
    gameId: "layout-demo",
    player1Name: "Bạn",
    player2Name: "Đối Thủ",
  });

  if (!filledQueue) return base;

  const makeDemoCard = (
    ownerId: PlayerId,
    roleId: AnimalRoleId,
    turn: number,
  ): CardInstance => ({
    id: `demo_${ownerId}_${roleId}`,
    ownerId,
    roleId,
    playedOnTurn: turn,
  });

  base.turnNumber = 6;
  base.queue = [
    makeDemoCard("p1", "12_apex", 1), // #1 Vào (sát Cổng)
    makeDemoCard("p2", "07_blocker", 2), // #2 Vào
    makeDemoCard("p1", "05_mimic", 3), // #3
    makeDemoCard("p2", "10_predator", 4), // #4
    makeDemoCard("p1", "01_disruptor", 5), // #5 Loại (sát Vực)
  ];
  base.gateZone = [
    makeDemoCard("p1", "11_charger", 1),
    makeDemoCard("p1", "04_swarm", 1),
    makeDemoCard("p2", "09_sorter", 2),
  ];
  base.banishedZone = [makeDemoCard("p2", "02_banisher", 2)];
  base.scores = {
    p1: { animalCount: 2, totalPoints: 6 },
    p2: { animalCount: 1, totalPoints: 2 },
  };
  return base;
}

export function GameBoardPage({ onBack }: { onBack?: () => void }) {
  const { theme } = useTheme();
  const cardBackUrl = useThemeAsset(theme?.boardAssets?.cardBack);
  const { queueSprite, handSprite } = useResponsiveSpriteSizes();

  const [demoFilled, setDemoFilled] = useState(true);
  const [gameState, setGameState] = useState<GameState>(() =>
    createLayoutDemoState(true),
  );
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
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

  const viewerId: PlayerId = "p1";
  const opponentId: PlayerId = "p2";
  const myPlayer = gameState.players[viewerId];
  const opponent = gameState.players[opponentId];

  const toggleDemoState = () => {
    const next = !demoFilled;
    setDemoFilled(next);
    setSelectedCardId(null);
    setGameState(createLayoutDemoState(next));
  };

  return (
    <div
      style={{
        backgroundColor: theme.palette.boardBg,
        color: theme.palette.textPrimary,
      }}
      className="flex h-dvh w-full flex-col overflow-hidden select-none"
    >
      {/* KHU VỰC 1: Thanh trên (Điểm số, Lượt, Tốc độ 1x/1.5x, Mute) */}
      <TopBar
        state={gameState}
        viewerId={viewerId}
        speed={speed}
        onToggleSpeed={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
        onBack={onBack}
      />

      {/* Dải thông tin Đối thủ gọn phía trên sân khấu */}
      <div className="flex shrink-0 items-center justify-between gap-2 bg-black/25 px-3 py-1 text-sm sm:px-6 sm:text-base">
        <div className="flex items-center gap-2">
          <span
            style={{ backgroundColor: theme.palette.p2Color }}
            className="px-1.5 text-xs text-white"
          >
            {opponent.name}
          </span>
          <div className="flex items-center gap-1">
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
          <span className="opacity-80">
            Bộ bài: <strong>{opponent.deck.length}</strong>
          </span>
        </div>

        {/* Nút chuyển nhanh bàn mẫu 5/5 ô <-> 0/5 ô để test Responsive Ticket 3.1 */}
        <button
          type="button"
          onClick={toggleDemoState}
          className="cursor-pointer border border-white/25 bg-black/40 px-2 py-0.5 text-xs hover:bg-white/10 sm:text-sm"
        >
          {demoFilled ? "Layout Demo: 5/5 ô" : "Layout Demo: 0/5 ô"}
        </button>
      </div>

      {/* KHU VỰC 2: Sân khấu trung tâm (Hạ Giới -> 5 Ô Hàng Chờ -> Cổng Nam Thiên Môn) */}
      <QueueStage
        state={gameState}
        spriteSize={queueSprite}
        hoveredRoleId={hoveredRoleId}
        onInspect={(roleId) => setInspectedRole({ roleId })}
        onHoverRole={setHoveredRoleId}
      />

      {/* KHU VỰC 3: Tay bài người chơi (4 lá) + Số lá còn lại trong bộ */}
      <footer
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
        }}
        className="shrink-0 border-t-2 px-2 pt-1.5 pb-2 shadow-[0_-3px_0_0_#000] sm:px-4 sm:pt-2 sm:pb-3"
      >
        <div className="mx-auto max-w-3xl">
          {/* Thanh thông tin Bộ bài & Hướng dẫn nhanh */}
          <div className="mb-1.5 flex items-center justify-between gap-2 text-sm sm:mb-2 sm:text-base">
            <div className="flex items-center gap-2">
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
                  Bộ bài còn: <strong>{myPlayer.deck.length}</strong> lá
                </span>
              </div>
              <span className="opacity-80">
                Trên tay: <strong>{myPlayer.hand.length}</strong>/4
              </span>
            </div>

            <span className="truncate text-xs opacity-75 sm:text-sm">
              Giữ thẻ hoặc bấm &ldquo;?&rdquo; để xem chiêu
            </span>
          </div>

          {/* 4 Lá bài trên tay */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
            {myPlayer.hand.map((card) => (
              <HandCard
                key={card.id}
                card={card}
                spriteSize={handSprite}
                selected={selectedCardId === card.id}
                onSelect={(c) =>
                  setSelectedCardId((prev) => (prev === c.id ? null : c.id))
                }
                onInspect={(roleId) =>
                  setInspectedRole({ roleId, ownerId: card.ownerId })
                }
                onHoverRole={setHoveredRoleId}
              />
            ))}
          </div>
        </div>
      </footer>

      {/* KHU VỰC 4: Popup xem chi tiết con thú */}
      <CardDetailModal
        roleId={inspectedRole?.roleId ?? null}
        ownerId={inspectedRole?.ownerId}
        onClose={() => setInspectedRole(null)}
      />
    </div>
  );
}
