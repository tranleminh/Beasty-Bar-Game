import { motion } from "framer-motion";
import {
  ANIMAL_ROLE_SPECS,
  type CardInstance,
  type GameState,
  type PlayerId,
  type PlayerScore,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { useThemeAsset } from "../../theme/useThemeAsset";
import { getPlayerColor } from "../../utils/playerColors";
import { NpcSprite } from "../AnimalSprite";

interface GameOverModalProps {
  state: GameState;
  viewerId?: PlayerId;
  isOnline?: boolean;
  playerNames?: Partial<Record<PlayerId, string>>;
  onPlayAgain: () => void;
  onInspectBoard: () => void;
  onBackHome?: () => void;
  playAgainLabel?: string;
  playAgainDisabled?: boolean;
}

interface RankedPlayer {
  id: PlayerId;
  name: string;
  rank: number;
  isWinner: boolean;
  isMe: boolean;
  score: PlayerScore;
  enteredCards: CardInstance[];
}

function buildRankings(
  state: GameState,
  viewerId: PlayerId,
  nameMap: Partial<Record<PlayerId, string>>,
): RankedPlayer[] {
  const winnerList =
    state.winners && state.winners.length > 0
      ? state.winners
      : state.winner && state.winner !== "draw"
        ? [state.winner]
        : [];
  const winnerSet = new Set(winnerList);

  const sortedIds = [...state.playerOrder].sort((a, b) => {
    const sa = state.scores[a] ?? { animalCount: 0, totalPoints: 0 };
    const sb = state.scores[b] ?? { animalCount: 0, totalPoints: 0 };
    if (sb.animalCount !== sa.animalCount) {
      return sb.animalCount - sa.animalCount;
    }
    return sb.totalPoints - sa.totalPoints;
  });

  let currentRank = 1;
  return sortedIds.map((pid, idx) => {
    const score = state.scores[pid] ?? { animalCount: 0, totalPoints: 0 };
    if (idx > 0) {
      const prevScore = state.scores[sortedIds[idx - 1]] ?? {
        animalCount: 0,
        totalPoints: 0,
      };
      if (
        score.animalCount !== prevScore.animalCount ||
        score.totalPoints !== prevScore.totalPoints
      ) {
        currentRank = idx + 1;
      }
    }

    return {
      id: pid,
      name:
        nameMap[pid] ??
        state.players[pid]?.name ??
        `Người chơi ${pid.slice(1)}`,
      rank: currentRank,
      isWinner: winnerSet.has(pid),
      isMe: pid === viewerId,
      score,
      enteredCards: state.gateZone.filter((c) => c.ownerId === pid),
    };
  });
}

function getRankLabel(rank: number): string {
  if (rank === 1) return "🥇 #1";
  if (rank === 2) return "🥈 #2";
  if (rank === 3) return "🥉 #3";
  return `#${rank}`;
}

function RankedPlayerCard({
  ranked,
  gateName,
  animalsMeta,
}: {
  ranked: RankedPlayer;
  gateName: string;
  animalsMeta: Record<CardInstance["roleId"], { name: string; shortLabel: string; color: string }>;
}) {
  const playerColor = getPlayerColor(ranked.id);

  return (
    <div
      style={{
        borderColor: ranked.isWinner ? "#FBBF24" : playerColor.border,
        backgroundColor: ranked.isWinner
          ? "rgba(120, 53, 15, 0.35)"
          : playerColor.softBg,
      }}
      className={`flex min-w-0 flex-col justify-between border-2 p-2 sm:p-3 ${
        ranked.isWinner ? "ring-1 ring-amber-300/75" : ""
      }`}
    >
      {/* Hàng trên: Huy hiệu thứ hạng + badge phe P1..P4 + Tên */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-1 border-b border-white/15 pb-1.5">
          <div className="flex items-center gap-1">
            <span
              className={`px-1 py-0.5 text-xs leading-none font-bold sm:text-sm ${
                ranked.isWinner
                  ? "border border-black bg-amber-400 text-black"
                  : "border border-white/25 bg-black/50 text-amber-100"
              }`}
            >
              {getRankLabel(ranked.rank)}
            </span>
            <span
              style={{
                backgroundColor: playerColor.badgeBg,
                color: playerColor.badgeText,
              }}
              className="border border-black px-1 py-0.5 text-[11px] leading-none font-bold sm:text-xs"
            >
              {playerColor.shortLabel}
            </span>
          </div>

          {ranked.isMe && (
            <span className="border border-amber-300/60 bg-black/50 px-1 text-[10px] leading-tight text-amber-200 sm:text-xs">
              Bạn
            </span>
          )}
        </div>

        <div className="mt-1 truncate text-base leading-tight font-bold text-amber-50 sm:text-xl">
          {ranked.name}
        </div>

        {/* Điểm lớn, dễ quét */}
        <div className="mt-1.5 flex items-baseline justify-between gap-1 border border-white/15 bg-black/45 px-2 py-1 tabular-nums">
          <div>
            <span
              style={{ color: ranked.isWinner ? "#FDE047" : undefined }}
              className="text-xl leading-none font-bold sm:text-2xl"
            >
              {ranked.score.animalCount}
            </span>{" "}
            <span className="text-xs opacity-80 sm:text-sm">
              vào {gateName}
            </span>
          </div>
          <div className="text-sm font-bold text-amber-300 sm:text-lg">
            ★{ranked.score.totalPoints}
          </div>
        </div>
      </div>

      {/* Hàng nhỏ cuối thẻ: liệt kê gọn các linh thú đã vào Cổng */}
      <div className="mt-2">
        {ranked.enteredCards.length === 0 ? (
          <div className="border border-dashed border-white/15 bg-black/25 px-1.5 py-1 text-center text-[11px] opacity-60 sm:text-xs">
            Chưa có linh thú vào cổng
          </div>
        ) : (
          <div className="flex flex-wrap gap-1">
            {ranked.enteredCards.map((card) => {
              const spec = ANIMAL_ROLE_SPECS[card.roleId];
              const meta = animalsMeta[card.roleId];
              return (
                <span
                  key={card.id}
                  title={`${meta.name} (Sức mạnh ${spec.rank}, ★${spec.points})`}
                  className="inline-flex items-center gap-0.5 border border-white/20 bg-black/55 px-1 py-0.5 text-[11px] leading-none text-amber-100 sm:text-xs"
                >
                  <strong className="text-amber-300">{spec.rank}</strong>
                  <span>{meta.shortLabel}</span>
                </span>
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
  viewerId = "p1",
  isOnline = false,
  playerNames = {},
  onPlayAgain,
  onInspectBoard,
  onBackHome,
  playAgainLabel,
  playAgainDisabled = false,
}: GameOverModalProps) {
  const { theme } = useTheme();
  const gateUrl = useThemeAsset(theme?.boardAssets?.gate);

  if (!theme || state.status !== "finished") return null;

  const rankings = buildRankings(state, viewerId, playerNames);
  const winners = rankings.filter((r) => r.isWinner);
  const singleWinner = winners.length === 1 ? winners[0] : null;
  const headlineColor = singleWinner
    ? getPlayerColor(singleWinner.id).accentText
    : theme.palette.accent;

  const headline = singleWinner
    ? isOnline && singleWinner.id === viewerId
      ? "🎉 BẠN ĐÃ CHIẾN THẮNG!"
      : `${singleWinner.name.toUpperCase()} CHIẾN THẮNG!`
    : winners.length >= 2
      ? `🤝 ĐỒNG HẠNG NHẤT: ${winners.map((w) => w.name).join(", ")}`
      : "KẾT THÚC VÁN ĐẤU";

  const winReason = singleWinner
    ? `Dẫn đầu với ${singleWinner.score.animalCount} linh thú vào ${theme.zones.gate} (★${singleWinner.score.totalPoints} điểm phụ).`
    : winners.length >= 2
      ? `Cùng đạt ${winners[0].score.animalCount} linh thú vào ${theme.zones.gate} và ★${winners[0].score.totalPoints} điểm phụ.`
      : `Bảng xếp hạng ${rankings.length} người chơi.`;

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
          className="relative shrink-0 border-b-2 px-4 py-2.5 text-center sm:py-3"
        >
          <span className="pointer-events-none absolute top-1.5 left-2 text-xs text-amber-300/75">
            ❖
          </span>
          <span className="pointer-events-none absolute top-1.5 right-2 text-xs text-amber-300/75">
            ❖
          </span>

          {/* Nam Tào - Cổng Thiên Đình - Bắc Đẩu */}
          <div className="mb-1 flex items-end justify-center gap-2">
            <NpcSprite roleId="npc_gate_left" state="action" size={48} />
            {gateUrl ? (
              <img
                src={gateUrl}
                alt={theme.zones.gate}
                loading="lazy"
                decoding="async"
                className="pixelated h-[56px] w-[84px] object-contain sm:h-[64px] sm:w-[96px]"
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
            style={{ color: headlineColor }}
            className="mt-0.5 text-2xl leading-tight font-bold [text-shadow:2px_2px_0_#000] sm:text-3xl"
          >
            {headline}
          </h2>
          <p
            style={{ color: theme.palette.textMuted }}
            className="mt-1 text-sm leading-snug sm:text-base"
          >
            {winReason}
          </p>
        </div>

        {/* NỘI DUNG XẾP HẠNG LƯỚI 2x2 (Cuộn gọn trên 375x667) */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2.5 sm:p-4">
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {rankings.map((ranked) => (
              <RankedPlayerCard
                key={ranked.id}
                ranked={ranked}
                gateName={theme.zones.gate}
                animalsMeta={theme.animals}
              />
            ))}
          </div>

          {/* Thống kê tổng quan toàn ván */}
          <div className="mt-2.5 grid grid-cols-3 gap-2 border border-white/15 bg-black/35 p-2 text-center text-xs sm:mt-3 sm:text-sm">
            <div>
              <div className="opacity-70">Đã vào cổng</div>
              <div className="text-base font-bold text-amber-300 sm:text-lg">
                {state.gateZone.length} con
              </div>
            </div>
            <div>
              <div className="opacity-70">Xuống {theme.zones.banished}</div>
              <div className="text-base font-bold text-rose-300 sm:text-lg">
                {state.banishedZone.length} con
              </div>
            </div>
            <div>
              <div className="opacity-70">Còn trên hàng</div>
              <div className="text-base font-bold text-cyan-200 sm:text-lg">
                {state.queue.length} con
              </div>
            </div>
          </div>
        </div>

        {/* FOOTER NÚT HÀNH ĐỘNG */}
        <div
          style={{ borderColor: theme.palette.boardBorder }}
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 bg-black/50 px-3 py-2.5 sm:px-4"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onInspectBoard}
              className="cursor-pointer border border-white/40 bg-black/50 px-3 py-1.5 text-sm hover:bg-white/10 sm:text-base"
            >
              Xem bàn cờ
            </button>
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="cursor-pointer border border-white/30 bg-black/50 px-3 py-1.5 text-sm opacity-85 hover:bg-white/10 sm:text-base"
              >
                {isOnline ? "Về Sảnh Chờ" : "Trang chính"}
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
            className="flex-1 cursor-pointer border-2 border-black px-4 py-1.5 text-lg font-bold shadow-[3px_3px_0_0_#000] transition-transform hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 sm:flex-none sm:text-xl"
          >
            {playAgainLabel ?? "Chơi lại"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
