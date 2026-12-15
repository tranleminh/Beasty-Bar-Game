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
  const isLight = Boolean(theme.palette.isLight);
  const paperBg = theme.palette.modalPaperBg ?? theme.palette.panelBg;
  const isPaperLight = Boolean(theme.palette.modalPaperBg || isLight);
  const inkPrimary = theme.palette.inkDark ?? theme.palette.textPrimary;
  const inkMuted = theme.palette.inkMuted ?? theme.palette.textMuted;
  const paperAccent = isPaperLight ? "#9E2A22" : theme.palette.accent;
  const surfaceMuted = isPaperLight
    ? "#EFE5D1"
    : (theme.palette.surfaceMuted ?? "rgba(0, 0, 0, 0.45)");
  const teamColor =
    playerId === "p1"
      ? (theme.palette.teamColors?.p1 ?? theme.palette.p1Color)
      : (theme.palette.teamColors?.p2 ?? theme.palette.p2Color);

  return (
    <div
      style={{
        borderColor: isWinner ? theme.palette.boardBorder : teamColor,
        backgroundColor: surfaceMuted,
        color: inkPrimary,
      }}
      className={`flex flex-col border-2 p-3 ${
        isWinner ? "shadow-[0_0_16px_rgba(196,138,40,0.3)]" : ""
      }`}
    >
      {/* Tiêu đề từng người chơi + Điểm khớp Engine */}
      <div
        style={{
          borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
        }}
        className="flex items-center justify-between gap-2 border-b pb-2"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            style={{ backgroundColor: teamColor }}
            className="shrink-0 border border-[#FFFDF8] px-1.5 py-0.5 text-xs leading-none font-bold text-white"
          >
            {playerId.toUpperCase()}
          </span>
          <h3 className="truncate text-lg leading-none font-bold sm:text-xl">
            {player.name}
          </h3>
        </div>

        {isWinner && (
          <span className="shrink-0 border border-[#2B1810] bg-[#FDE68A] px-2 py-0.5 text-xs leading-none font-extrabold text-[#2B1810]">
            ★ THẮNG
          </span>
        )}
      </div>

      {/* Số con vào Thiên Đình & Tổng điểm phụ */}
      <div className="mt-2.5 grid grid-cols-2 gap-2 text-center">
        <div
          style={{
            backgroundColor: isPaperLight ? "#FFFDF8" : theme.palette.panelBg,
            borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
          }}
          className="border px-2 py-1.5"
        >
          <div
            style={{ color: inkMuted }}
            className="text-xs font-semibold"
          >
            Vào {theme.zones.gate}
          </div>
          <div
            style={{ color: isWinner ? paperAccent : undefined }}
            className="font-num text-2xl leading-tight font-extrabold sm:text-3xl"
          >
            {score.animalCount}{" "}
            <span className="text-sm font-semibold">con</span>
          </div>
        </div>
        <div
          style={{
            backgroundColor: isPaperLight ? "#FFFDF8" : theme.palette.panelBg,
            borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
          }}
          className="border px-2 py-1.5"
        >
          <div
            style={{ color: inkMuted }}
            className="text-xs font-semibold"
          >
            Tổng điểm phụ
          </div>
          <div
            style={{ color: isPaperLight ? "#9E2A22" : "#FCD34D" }}
            className="font-num text-2xl leading-tight font-extrabold sm:text-3xl"
          >
            ★{score.totalPoints}
          </div>
        </div>
      </div>

      {/* Danh sách các con giáp đã vào được Thiên Đình */}
      <div className="mt-2.5 flex-1">
        <div
          style={{ color: inkMuted }}
          className="mb-1.5 text-left text-sm font-semibold"
        >
          Danh sách đã vào cổng ({enteredCards.length}):
        </div>

        {enteredCards.length === 0 ? (
          <div
            style={{
              backgroundColor: isPaperLight ? "#FFFDF8" : theme.palette.panelBg,
              borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.2)",
              color: inkMuted,
            }}
            className="flex min-h-[76px] items-center justify-center border border-dashed p-2 text-sm font-medium"
          >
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
                  style={{
                    backgroundColor: isPaperLight ? "#FFFDF8" : theme.palette.panelBg,
                    borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
                  }}
                  className="flex flex-col items-center border p-1.5 text-center"
                  title={`${meta.name} — Sức mạnh ${spec.rank}, Điểm phụ ★${spec.points}`}
                >
                  <AnimalSprite
                    roleId={card.roleId}
                    ownerId={card.ownerId}
                    state={isWinner ? "action" : "idle"}
                    size={48}
                  />
                  <div className="mt-1 w-full truncate text-xs leading-tight font-bold">
                    <span className="font-num">{spec.rank}.</span>{" "}
                    {meta.shortLabel}
                  </div>
                  <div
                    style={{ color: isPaperLight ? "#9E2A22" : "#FCD34D" }}
                    className="font-num text-xs leading-none font-bold"
                  >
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
  const isLight = Boolean(theme.palette.isLight);
  const paperBg = theme.palette.modalPaperBg ?? theme.palette.panelBg;
  const isPaperLight = Boolean(theme.palette.modalPaperBg || isLight);
  const inkPrimary = theme.palette.inkDark ?? theme.palette.textPrimary;
  const inkMuted = theme.palette.inkMuted ?? theme.palette.textMuted;
  const headerBg = theme.palette.headerBg ?? theme.palette.boardBg;
  const headerText = theme.palette.headerText ?? theme.palette.textPrimary;
  const surfaceMuted = isPaperLight
    ? "#EFE5D1"
    : (theme.palette.surfaceMuted ?? "rgba(0,0,0,0.45)");
  const accentText = theme.palette.accentText ?? "#FFFDF8";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tổng kết ván đấu"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        style={{
          backgroundColor: paperBg,
          borderColor: theme.palette.boardBorder,
          color: inkPrimary,
        }}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden border-4 shadow-[0_8px_0_rgba(43,24,16,0.3)]"
      >
        {/* HEADER LỄ HỘI TẾT (Đỏ son chữ kem sáng) */}
        <div
          style={{
            backgroundColor: headerBg,
            borderColor: theme.palette.boardBorder,
            color: headerText,
          }}
          className="relative shrink-0 border-b-2 px-4 py-3 text-center"
        >
          {/* Họa tiết góc kiểu bảng vàng Tết */}
          <span className="pointer-events-none absolute top-1.5 left-2 text-xs text-[#FDE68A]/80">
            ❖
          </span>
          <span className="pointer-events-none absolute top-1.5 right-2 text-xs text-[#FDE68A]/80">
            ❖
          </span>

          {/* Nam Tào - Cổng Thiên Đình - Bắc Đẩu */}
          <div className="mb-1.5 flex items-end justify-center gap-2">
            <NpcSprite roleId="npc_gate_left" state="action" size={48} />
            {gateUrl ? (
              <img
                src={gateUrl}
                alt={theme.zones.gate}
                className="pixelated h-[64px] w-[96px] object-contain drop-shadow-[0_0_10px_rgba(253,230,138,0.65)]"
              />
            ) : (
              <div className="flex h-[52px] items-center border-2 border-dashed border-[#FDE68A]/70 px-3 text-base text-[#FFF8EB]">
                {theme.zones.gate}
              </div>
            )}
            <NpcSprite roleId="npc_gate_right" state="action" size={48} />
          </div>

          <div className="text-xs font-bold tracking-widest text-[#FDE68A] uppercase">
            Bảng Vàng Tổng Kết · {theme.zones.gate}
          </div>
          <h2 className="mt-1 text-2xl leading-none font-extrabold text-[#FFF8EB] sm:text-3xl">
            {headline}
          </h2>
          <p className="mt-1.5 text-sm leading-snug font-medium text-[#FFF8EB]/90 sm:text-base">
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
          <div
            style={{
              backgroundColor: surfaceMuted,
              borderColor: isPaperLight ? "#D4C3A3" : "rgba(255,255,255,0.15)",
            }}
            className="mt-3 grid grid-cols-3 gap-2 border p-2.5 text-center text-xs sm:text-sm"
          >
            <div>
              <div
                style={{ color: inkMuted }}
                className="font-semibold"
              >
                Đã vào cổng
              </div>
              <div
                style={{ color: isPaperLight ? "#157347" : "#FCD34D" }}
                className="font-num text-base font-extrabold sm:text-lg"
              >
                {state.gateZone.length} con
              </div>
            </div>
            <div>
              <div
                style={{ color: inkMuted }}
                className="font-semibold"
              >
                Xuống {theme.zones.banished}
              </div>
              <div
                style={{ color: isPaperLight ? "#991B1B" : "#FDA4AF" }}
                className="font-num text-base font-extrabold sm:text-lg"
              >
                {state.banishedZone.length} con
              </div>
            </div>
            <div>
              <div
                style={{ color: inkMuted }}
                className="font-semibold"
              >
                Còn trên hàng
              </div>
              <div
                style={{ color: isPaperLight ? "#1D4ED8" : "#A5F3FC" }}
                className="font-num text-base font-extrabold sm:text-lg"
              >
                {state.queue.length} con
              </div>
            </div>
          </div>
        </div>

        {/* FOOTER NÚT HÀNH ĐỘNG (Luôn cố định ở đáy modal, không bao giờ bị mất trên iPhone SE) */}
        <div
          style={{
            backgroundColor: surfaceMuted,
            borderColor: theme.palette.boardBorder,
          }}
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t-2 px-3 py-2.5 sm:px-4"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onInspectBoard}
              className={`cursor-pointer border px-3 py-1.5 text-sm font-semibold sm:text-base ${
                isPaperLight
                  ? "border-[#C48A28] bg-[#FFFDF8] text-[#2B1810] hover:bg-[#F6EFE0]"
                  : "border-white/40 bg-black/50 text-white hover:bg-white/10"
              }`}
            >
              Xem bàn cờ
            </button>
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className={`cursor-pointer border px-3 py-1.5 text-sm font-semibold sm:text-base ${
                  isPaperLight
                    ? "border-[#D4C3A3] bg-[#FFFDF8] text-[#5C4033] hover:bg-[#F6EFE0]"
                    : "border-white/30 bg-black/50 text-white hover:bg-white/10"
                }`}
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
              color: accentText,
            }}
            className="flex-1 cursor-pointer border-2 border-[#2B1810] px-5 py-1.5 text-base font-bold shadow-[0_3px_0_rgba(43,24,16,0.25)] transition-transform hover:brightness-110 active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-55 sm:flex-none sm:text-lg"
          >
            {playAgainLabel ?? "Chơi lại"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
