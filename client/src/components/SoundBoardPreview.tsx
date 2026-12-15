import { useState } from "react";
import { useTheme } from "../theme/ThemeContext";
import { useSound } from "../audio/SoundContext";
import { SFX_IDS, type SfxId } from "../theme/types";

export function SoundBoardPreview() {
  const { theme } = useTheme();
  const { muted, toggleMute, playSfx, audioUnlocked } = useSound();
  const [activeId, setActiveId] = useState<SfxId | null>(null);

  if (!theme?.audio?.sfx) return null;

  const handlePlay = (id: SfxId) => {
    const played = playSfx(id);
    if (played) {
      setActiveId(id);
      window.setTimeout(() => {
        setActiveId((prev) => (prev === id ? null : prev));
      }, 450);
    }
  };

  return (
    <section className="mt-8 pb-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 style={{ color: theme.palette.accent }} className="text-3xl">
          Bộ Âm Thanh 8-bit — Howler.js ({SFX_IDS.length} SFX)
        </h2>

        <div className="flex flex-wrap items-center gap-2 text-base">
          <span
            className={`border px-2 py-0.5 ${
              audioUnlocked
                ? "border-emerald-400/70 bg-emerald-950/60 text-emerald-300"
                : "border-amber-400/70 bg-amber-950/60 text-amber-200"
            }`}
          >
            AudioContext:{" "}
            {audioUnlocked ? "Đã mở khóa" : "Chạm nút bất kỳ để mở"}
          </span>

          <button
            onClick={toggleMute}
            style={{
              borderColor: muted ? "#f43f5e" : theme.palette.accent,
            }}
            className="cursor-pointer border-2 bg-black/50 px-3 py-0.5 text-lg"
          >
            {muted ? "🔇 Đang tắt âm (Muted)" : "🔊 Đang bật âm"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SFX_IDS.map((sfxId) => {
          const meta = theme.audio?.sfx[sfxId];
          if (!meta) return null;
          const hasFile = Boolean(meta.file);
          const isPlaying = activeId === sfxId;

          return (
            <button
              key={sfxId}
              type="button"
              disabled={!hasFile}
              onClick={() => handlePlay(sfxId)}
              style={{
                backgroundColor: isPlaying
                  ? theme.palette.accent
                  : theme.palette.panelBg,
                color: isPlaying ? "#000" : theme.palette.textPrimary,
                borderColor: isPlaying ? "#fff" : theme.palette.boardBorder,
              }}
              className="flex cursor-pointer flex-col items-start gap-1 border-2 p-3 text-left shadow-[4px_4px_0_0_#000] transition-transform active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-2xl leading-none">
                  {hasFile ? (isPlaying ? "♪ " : "▶ ") : "— "}
                  {meta.name}
                </span>
                <span className="border border-current/30 px-1.5 text-xs opacity-80">
                  {sfxId}
                </span>
              </div>
              <p className="text-base leading-snug opacity-85">
                {hasFile
                  ? meta.description
                  : `${meta.description} (Không có file âm thanh ở theme này)`}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
