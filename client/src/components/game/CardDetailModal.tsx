import { useEffect, useState } from "react";
import {
  ANIMAL_ROLE_SPECS,
  type AnimalRoleId,
  type PlayerId,
} from "@game/shared";
import { useTheme } from "../../theme/ThemeContext";
import { getPlayerColor } from "../../utils/playerColors";
import { AnimalSprite, type SpriteState } from "../AnimalSprite";
import { AbilityDescription } from "./AbilityDescription";

interface CardDetailModalProps {
  roleId: AnimalRoleId | null;
  ownerId?: PlayerId;
  onClose: () => void;
}

export function CardDetailModal({
  roleId,
  ownerId,
  onClose,
}: CardDetailModalProps) {
  const { theme, t, getRoleText, resolveCardArt } = useTheme();
  const [previewState, setPreviewState] = useState<SpriteState>("idle");
  const [artFailed, setArtFailed] = useState(false);

  const cardArt = roleId ? resolveCardArt(roleId, ownerId ?? "p1") : null;
  const cardArtUrl = cardArt?.url ?? null;

  useEffect(() => {
    setArtFailed(false);
  }, [cardArtUrl]);

  if (!roleId || !theme) return null;

  const hasCardArt = Boolean(cardArtUrl && !artFailed);
  const isFullBaked = hasCardArt && cardArt?.mode === "full-baked";

  const spec = ANIMAL_ROLE_SPECS[roleId];
  const roleText = getRoleText(roleId);
  const ownerColor = ownerId ? getPlayerColor(ownerId) : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={roleText.name}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
          color: theme.palette.textPrimary,
        }}
        className="w-full max-w-sm border-4 p-4 shadow-[6px_6px_0_0_#000]"
      >
        {/* Tiêu đề + Nút đóng */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              style={{ color: theme.palette.accent }}
              className="text-3xl leading-none"
            >
              {roleText.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-base">
              <span
                style={
                  ownerColor
                    ? {
                        backgroundColor: ownerColor.badgeBg,
                        borderColor: ownerColor.border,
                        color: ownerColor.badgeText,
                      }
                    : undefined
                }
                className={
                  ownerColor
                    ? "border-2 px-1.5 font-bold"
                    : "border border-amber-400/70 bg-amber-500/20 px-1.5 text-amber-200"
                }
              >
                Sức mạnh: <strong>{spec.rank}</strong>
              </span>
              <span className="border border-white/30 bg-black/40 px-1.5">
                Điểm phụ: <strong>★{spec.points}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border-2 border-white/40 bg-black/50 px-2.5 py-0.5 text-xl leading-none hover:bg-white/15"
          >
            ✕
          </button>
        </div>

        {/* Ảnh Full Card pre-baked (nếu có) hoặc fallback sprite phóng to 2x */}
        {hasCardArt && cardArtUrl ? (
          <div className="mt-4 flex justify-center">
            <img
              src={cardArtUrl}
              alt={roleText.name}
              decoding="async"
              draggable={false}
              onError={() => setArtFailed(true)}
              className={`aspect-[3/4] w-[192px] select-none sm:w-[222px] ${
                isFullBaked
                  ? "object-contain drop-shadow-[4px_4px_0_rgba(0,0,0,0.85)]"
                  : "rounded-[6px] border-2 border-[#C8963E] object-cover shadow-[4px_4px_0_0_#000]"
              }`}
            />
          </div>
        ) : (
          <div className="mt-4 flex flex-col items-center gap-2 border-2 border-white/15 bg-black/35 py-3">
            <AnimalSprite
              roleId={roleId}
              ownerId={ownerId}
              state={previewState}
              size={96}
            />
            <button
              type="button"
              onClick={() =>
                setPreviewState((s) => (s === "idle" ? "action" : "idle"))
              }
              className="cursor-pointer border border-white/35 bg-black/50 px-3 py-0.5 text-base hover:bg-white/10"
            >
              Trạng thái:{" "}
              <strong>
                {previewState === "idle" ? "Đứng nghỉ" : "Ra chiêu"}
              </strong>
            </button>
          </div>
        )}

        {/* Nhãn phân loại kỹ năng */}
        <div className="mt-3 flex flex-wrap gap-1.5 text-sm">
          {spec.isRecurring ? (
            <span className="border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-amber-200">
              ↻ {t("ui.timingRecurring")}
            </span>
          ) : (
            <span className="border border-white/25 bg-black/40 px-2 py-0.5">
              ⚡ {t("ui.timingInstant")}
            </span>
          )}
          {spec.requiresTarget && (
            <span className="border border-cyan-400/70 bg-cyan-500/20 px-2 py-0.5 text-cyan-200">
              ◎ {t("ui.requiresTargetTag")}
            </span>
          )}
          {!spec.triggersOnPlayTurn && spec.isRecurring && (
            <span className="border border-orange-400/70 bg-orange-500/20 px-2 py-0.5 text-orange-200">
              Không nhảy ở lượt vừa đánh
            </span>
          )}
        </div>

        {/* Mô tả chiêu thức từ theme/strings */}
        <p
          style={{ color: theme.palette.textMuted }}
          className="mt-3 border-t border-white/15 pt-2 text-xl leading-snug"
        >
          <AbilityDescription
            abilityName={roleText.abilityName}
            description={roleText.detailDesc}
          />
        </p>

        <button
          type="button"
          onClick={onClose}
          style={{
            backgroundColor: theme.palette.accent,
            color: "#000",
          }}
          className="mt-4 w-full cursor-pointer border-2 border-black py-1.5 text-xl font-bold shadow-[3px_3px_0_0_#000]"
        >
          Đóng
        </button>
      </div>
    </div>
  );
}
