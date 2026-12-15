import { motion } from "framer-motion";
import {
  ANIMAL_ROLE_SPECS,
  type CardInstance,
  type GameState,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { useThemeAsset } from "../../theme/useThemeAsset";
import { AnimalSprite, NpcSprite } from "../AnimalSprite";

interface GameOverModalProps {
  state: GameState;
  onPlayAgain: () => void;
  onInspectBoard: () => void;
  onBackHome?: () => void;
  playAgainLabel?: string;
  playAgainDisabled?: boolean;
}

function getWinReasonText(state: GameState, gateZoneName: string): string {
  const { p1, p2 } = state.scores;

  if (state.winner === "draw") {
    return `Hòa tuyệt đối cả số linh thú (${p1.animalCount} vs ${p2.animalCount}) lẫn điểm phụ (★${p1.totalPoints} vs ★${p2.totalPoints}).`;
  }

  if (p1.animalCount !== p2.animalCount) {
    const high = Math.max(p1.animalCount, p2.animalCount);
    const low = Math.min(p1.animalCount, p2.animalCount);
    return `Thắng nhờ đưa được nhiều linh thú vào ${gateZoneName} hơn (${high} vs ${low}).`;
  }

  const highPts = Math.max(p1.totalPoints, p2.totalPoints);
  const lowPts = Math.min(p1.totalPoints, p2.totalPoints);
  return `Bằng số linh thú (${p1.animalCount} vs ${p2.animalCount}) — Thắng nhờ tổng điểm phụ cao hơn (★${highPts} vs ★${lowPts}).`;
}

function PlayerSummaryColumn({
  playerId,
  state,
  enteredCards,
  isWinner,
}: {
  playerId: PlayerId;
  state: GameState;
  enteredCards: CardInstance[];
  isWinner: boolean;
}) {
  const { theme } = useTheme();
  if (!theme) return null;

  const player = state.players[playerId];
  const score = state.scores[playerId];
  const teamColor =
    playerId === "p1" ? theme.palette.p1Color : theme.palette.p2Color;

  return (
    <div
      style={{
        borderColor: isWinner ? theme.palette.accent : teamColor,
        backgroundColor: "rgba(0, 0, 0, 0.45)",
      }}
      className={`flex flex-col border-2 p-3 ${
        isWinner ? "shadow-[0_0_16px_rgba(251,191,36,0.35)]" : ""
      }`}
    >
      {/* Tiêu đề từng người chơi + Điểm khớp Engine */}
      <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            style={{ backgroundColor: teamColor }}
            className="shrink-0 border border-black px-1.5 text-xs leading-tight font-bold text-white"
          >
            {playerId.toUpperCase()}
          </span>
          <h3 className="truncate text-xl leading-none font-bold sm:text-2xl">
            {player.name}
          </h3>
        </div>

        {isWinner && (
          <span className="shrink-0 border border-black bg-amber-400 px-1.5 py-0.5 text-xs leading-none font-bold text-black">
            ★ THẮNG
          </span>
        )}
      </div>

      {/* Số con vào Thiên Đình & Tổng điểm phụ */}
      <div className="mt-2 grid grid-cols-2 gap-2 text-center">
        <div className="border border-white/15 bg-black/40 px-2 py-1">
          <div className="text-xs opacity-75">Vào {theme.zones.gate}</div>
          <div
            style={{ color: isWinner ? theme.palette.accent : undefined }}
            className="text-2xl leading-tight font-bold sm:text-3xl"
          >
            {score.animalCount}{" "}
            <span className="text-base font-normal">con</span>
          </div>
        </div>
        <div className="border border-white/15 bg-black/40 px-2 py-1">
          <div className="text-xs opacity-75">Tổng điểm phụ</div>
          <div className="text-2xl leading-tight font-bold text-amber-300 sm:text-3xl">
            ★{score.totalPoints}
          </div>
        </div>
      </div>

      {/* Danh sách các con giáp đã vào được Thiên Đình */}
      <div className="mt-2.5 flex-1">
        <div className="mb-1.5 text-left text-sm opacity-80">
          Danh sách đã vào cổng ({enteredCards.length}):
        </div>

        {enteredCards.length === 0 ? (
          <div className="flex min-h-[76px] items-center justify-center border border-dashed border-white/20 bg-black/25 p-2 text-sm opacity-60">
            Chưa có linh thú nào vào cổng
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-2 md:grid-cols-3">
            {enteredCards.map((card) => {
              const spec = ANIMAL_ROLE_SPECS[card.roleId];
              const meta = theme.animals[card.roleId];
              return (
                <div
                  key={card.id}
                  className="flex flex-col items-center border border-white/15 bg-black/35 p-1 text-center"
                  title={`${meta.name} — Sức mạnh ${spec.rank}, Điểm phụ ★${spec.points}`}
                >
                  <AnimalSprite
                    roleId={card.roleId}
                    ownerId={card.ownerId}
                    state={isWinner ? "action" : "idle"}
                    size={48}
                  />
                  <div className="mt-1 w-full truncate text-xs leading-tight font-bold">
                    {spec.rank}. {meta.shortLabel}
                  </div>
                  <div className="text-[11px] leading-none text-amber-300">
                    +★{spec.points}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function GameOverModal({
  state,
  onPlayAgain,
  onInspectBoard,
  onBackHome,
  playAgainLabel,
  playAgainDisabled = false,
}: GameOverModalProps) {
  const { theme } = useTheme();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);

  if (!theme || state.status !== "finished") return null;

  const p1Entered = state.gateZone.filter((c) => c.ownerId === "p1");
  const p2Entered = state.gateZone.filter((c) => c.ownerId === "p2");

  const headline =
    state.winner === "draw"
      ? "HÒA NHÂN DUYÊN!"
      : state.winner
        ? `${state.players[state.winner].name.toUpperCase()} ĐẮC THẮNG!`
        : "KẾT THÚC VÁN ĐẤU";

  const winReason = getWinReasonText(state, theme.zones.gate);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tổng kết ván đấu"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.accent,
          color: theme.palette.textPrimary,
        }}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden border-4 shadow-[8px_8px_0_0_#000]"
      >
        {/* HEADER LỄ HỘI TẾT (Cố định phía trên) */}
        <div
          style={{
            backgroundColor: theme.palette.boardBg,
            borderColor: theme.palette.boardBorder,
          }}
          className="relative shrink-0 border-b-2 px-4 py-3 text-center"
        >
          {/* Họa tiết góc kiểu bảng vàng Tết */}
          <span className="pointer-events-none absolute top-1.5 left-2 text-xs text-amber-300/75">
            ❖
          </span>
          <span className="pointer-events-none absolute top-1.5 right-2 text-xs text-amber-300/75">
            ❖
          </span>

          {/* Nam Tào - Cổng Thiên Đình - Bắc Đẩu */}
          <div className="mb-1.5 flex items-end justify-center gap-2">
            <NpcSprite roleId="npc_gate_left" state="action" size={48} />
            {gateUrl ? (
              <img
                src={gateUrl}
                alt={theme.zones.gate}
                loading="lazy"
                decoding="async"
                className="pixelated h-[64px] w-[96px] object-contain"
              />
            ) : (
              <div className="flex h-[52px] items-center border-2 border-dashed border-amber-300/70 px-3 text-base text-amber-200">
                {theme.zones.gate}
              </div>
            )}
            <NpcSprite roleId="npc_gate_right" state="action" size={48} />
          </div>

          <div className="text-xs tracking-widest text-amber-300/90 uppercase">
            Bảng Vàng Tổng Kết · {theme.zones.gate}
          </div>
          <h2
            style={{ color: theme.palette.accent }}
            className="mt-0.5 text-3xl leading-none font-bold [text-shadow:2px_2px_0_#000] sm:text-4xl"
          >
            {headline}
          </h2>
          <p
            style={{ color: theme.palette.textMuted }}
            className="mt-1 text-base leading-snug sm:text-lg"
          >
            {winReason}
          </p>
        </div>

        {/* NỘI DUNG THỐNG KÊ (Tự cuộn gọn nếu danh sách dài trên điện thoại nhỏ) */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <PlayerSummaryColumn
              playerId="p1"
              state={state}
              enteredCards={p1Entered}
              isWinner={state.winner === "p1"}
            />
            <PlayerSummaryColumn
              playerId="p2"
              state={state}
              enteredCards={p2Entered}
              isWinner={state.winner === "p2"}
            />
          </div>

          {/* Thống kê tổng quan toàn ván (đối chiếu bảo toàn 24 lá) */}
          <div className="mt-3 grid grid-cols-3 gap-2 border border-white/15 bg-black/35 p-2 text-center text-xs sm:text-sm">
            <div>
              <div className="opacity-70">Đã vào cổng</div>
              <div className="text-lg font-bold text-amber-300">
                {state.gateZone.length} con
              </div>
            </div>
            <div>
              <div className="opacity-70">Xuống {theme.zones.banished}</div>
              <div className="text-lg font-bold text-rose-300">
                {state.banishedZone.length} con
              </div>
            </div>
            <div>
              <div className="opacity-70">Còn trên hàng</div>
              <div className="text-lg font-bold text-cyan-200">
                {state.queue.length} con
              </div>
            </div>
          </div>
        </div>

        {/* FOOTER NÚT HÀNH ĐỘNG (Luôn cố định ở đáy modal, không bao giờ bị mất trên iPhone SE) */}
        <div
          style={{ borderColor: theme.palette.boardBorder }}
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 bg-black/50 px-3 py-2.5 sm:px-4"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onInspectBoard}
              className="cursor-pointer border border-white/40 bg-black/50 px-3 py-1.5 text-base hover:bg-white/10 sm:text-lg"
            >
              Xem bàn cờ
            </button>
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="cursor-pointer border border-white/30 bg-black/50 px-3 py-1.5 text-base opacity-85 hover:bg-white/10 sm:text-lg"
              >
                Trang chính
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={playAgainDisabled}
            onClick={onPlayAgain}
            style={{
              backgroundColor: theme.palette.accent,
              color: "#000",
            }}
            className="flex-1 cursor-pointer border-2 border-black px-5 py-1.5 text-xl font-bold shadow-[3px_3px_0_0_#000] transition-transform hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 sm:flex-none sm:text-2xl"
          >
            {playAgainLabel ?? "Chơi lại"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
