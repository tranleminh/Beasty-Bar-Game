import { useEffect, useState } from "react";
import { useTheme } from "../theme/ThemeContext";
import { useSound } from "../audio/SoundContext";
import type { BgmTrackId } from "../audio/bgmEngine";
import { SFX_IDS, type SfxId } from "../theme/types";

const TRACK_OPTIONS: Array<{
  id: BgmTrackId;
  label: string;
  subtitle: string;
}> = [
  {
    id: "long_phung",
    label: "Ngày Tết Long Phụng Sum Vầy",
    subtitle: "Nhạc nền bàn chơi mặc định (16 ô)",
  },
  {
    id: "doan_xuan_ca",
    label: "Đoản Xuân Ca — New ✨",
    subtitle: "Piano Pedal / Clayderman / Full Trống (24 ô · 110 BPM)",
  },
];

export function SoundBoardPreview() {
  const { theme } = useTheme();
  const {
    muted,
    toggleMute,
    playSfx,
    audioUnlocked,
    bgmPhase,
    activeBgmPhase,
    bgmTrackId,
    bgmTotalBars,
    bgmBar,
    bgmMuted,
    toggleBgmMute,
    setBgmTrackId,
    setBgmPhase,
    bgmTempo,
    bgmDefaultTempo,
    setBgmTempo,
  } = useSound();
  const [activeId, setActiveId] = useState<SfxId | null>(null);

  useEffect(() => {
    return () => {
      setBgmPhase("stopped", { immediate: true });
      setBgmTrackId("long_phung");
      setBgmTempo(null);
    };
  }, [setBgmPhase, setBgmTrackId, setBgmTempo]);

  if (!theme?.audio?.sfx) return null;

  const currentBpm = bgmTempo ?? bgmDefaultTempo;
  const canPlaySelectedTrack =
    bgmTrackId === "doan_xuan_ca" || theme.id === "tet_zodiac";
  const selectedTrackMeta =
    TRACK_OPTIONS.find((item) => item.id === bgmTrackId) ?? TRACK_OPTIONS[0];
  const phaseButtons =
    bgmTrackId === "doan_xuan_ca"
      ? ([
          ["early", "Early — Piano Pedal"],
          ["mid", "Mid — Piano Clayderman"],
          ["late", "Late — Full Piano & Trống"],
          ["stopped", "■ Dừng"],
        ] as const)
      : ([
          ["early", "Early (Tay trái)"],
          ["mid", "Mid (Verse 2 tay)"],
          ["late", "Late (Chorus 2 tay)"],
          ["stopped", "■ Dừng nhạc"],
        ] as const);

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

      {/* Phòng Nghe Nhạc (BGM Preview) */}
      <div
        style={{
          backgroundColor: theme.palette.panelBg,
          borderColor: theme.palette.boardBorder,
        }}
        className="mb-4 border-2 p-3 shadow-[4px_4px_0_0_#000]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div
              className="text-xl font-bold"
              style={{ color: theme.palette.accent }}
            >
              ♪ Phòng Nghe Nhạc (BGM Preview) — {selectedTrackMeta.label}
            </div>
            <div style={{ color: theme.palette.textMuted }} className="text-base">
              {canPlaySelectedTrack
                ? bgmPhase === "stopped"
                  ? `${selectedTrackMeta.subtitle} — Bấm 1 trong 3 pha dưới đây để nghe thử`
                  : `Đang phát: ${activeBgmPhase.toUpperCase()} · Ô ${bgmBar} / ${bgmTotalBars}`
                : "Theme placeholder không bật nhạc nền Tết (chuyển về tet_zodiac hoặc chọn Đoản Xuân Ca để nghe)"}
            </div>
          </div>

          <button
            type="button"
            onClick={toggleBgmMute}
            className="cursor-pointer border border-white/35 bg-black/50 px-2.5 py-0.5 text-base"
          >
            Nhạc nền: <strong>{bgmMuted ? "TẮT" : "BẬT"}</strong>
          </button>
        </div>

        {/* Bộ chọn bài hát */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {TRACK_OPTIONS.map((trackOption) => {
            const isSelected = bgmTrackId === trackOption.id;
            return (
              <button
                key={trackOption.id}
                type="button"
                onClick={() => {
                  if (bgmTrackId === trackOption.id) return;
                  setBgmTrackId(trackOption.id);
                  setBgmTempo(null);
                }}
                style={
                  isSelected
                    ? {
                        borderColor: theme.palette.accent,
                        backgroundColor: `${theme.palette.accent}22`,
                      }
                    : { borderColor: `${theme.palette.boardBorder}88` }
                }
                className="cursor-pointer border-2 bg-black/35 px-3 py-2 text-left transition-colors hover:bg-white/5"
              >
                <div
                  className="text-base font-bold"
                  style={isSelected ? { color: theme.palette.accent } : undefined}
                >
                  {isSelected ? "▶ " : ""}
                  {trackOption.label}
                </div>
                <div className="text-xs opacity-75 sm:text-sm">
                  {trackOption.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {phaseButtons.map(([phase, label]) => {
            const active = activeBgmPhase === phase && phase !== "stopped";
            return (
              <button
                key={phase}
                type="button"
                disabled={!canPlaySelectedTrack}
                onClick={() =>
                  setBgmPhase(phase, {
                    immediate: phase === "stopped" || bgmPhase === "stopped",
                  })
                }
                style={
                  active
                    ? { backgroundColor: theme.palette.accent, color: "#000" }
                    : { borderColor: theme.palette.boardBorder }
                }
                className="cursor-pointer border-2 bg-black/45 px-2 py-1.5 text-base font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 sm:text-lg"
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Thanh chỉnh Tempo (BPM) để thử nghiệm chọn nhịp độ phù hợp */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3 text-base">
          <div className="flex items-center gap-2">
            <span className="opacity-85">Tempo:</span>
            <strong
              style={{ color: theme.palette.accent }}
              className="min-w-[78px] text-lg"
            >
              {currentBpm} BPM
            </strong>
            <span className="text-sm opacity-70">
              {bgmTempo === null
                ? `(Mặc định pha ${activeBgmPhase === "stopped" ? "early" : activeBgmPhase})`
                : "(Đang tùy chỉnh)"}
            </span>
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={!canPlaySelectedTrack || currentBpm <= 60}
              onClick={() => setBgmTempo(currentBpm - 2)}
              className="cursor-pointer border border-white/35 bg-black/50 px-2 py-0.5 text-sm font-bold hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              -2
            </button>
            <input
              type="range"
              min={60}
              max={180}
              step={1}
              disabled={!canPlaySelectedTrack}
              value={currentBpm}
              onChange={(e) => setBgmTempo(Number(e.target.value))}
              aria-label="Chỉnh Tempo BPM"
              className="w-36 accent-amber-400 disabled:cursor-not-allowed disabled:opacity-40 sm:w-52"
            />
            <button
              type="button"
              disabled={!canPlaySelectedTrack || currentBpm >= 180}
              onClick={() => setBgmTempo(currentBpm + 2)}
              className="cursor-pointer border border-white/35 bg-black/50 px-2 py-0.5 text-sm font-bold hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              +2
            </button>
            <button
              type="button"
              disabled={!canPlaySelectedTrack || bgmTempo === null}
              onClick={() => setBgmTempo(null)}
              className="cursor-pointer border border-amber-400/60 bg-black/50 px-2.5 py-0.5 text-sm text-amber-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Mặc định ({bgmDefaultTempo})
            </button>
          </div>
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
