import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Howl, Howler } from "howler";
import { useTheme } from "../theme/ThemeContext";
import { SFX_IDS, type SfxId, type ThemeId } from "../theme/types";
import {
  AdaptiveBgmEngine,
  type BgmPhase,
  type BgmTrackId,
} from "./bgmEngine";
import {
  DEFAULT_BPM as DOAN_XUAN_CA_DEFAULT_BPM,
  earlyBars as doanXuanCaEarlyBars,
  midLateBars as doanXuanCaMidLateBars,
} from "./tracks/doanXuanCa";
import {
  TET_ZODIAC_TRACK,
  type AdaptiveBgmTrack,
} from "./tracks/tetZodiacTrack";

const MUTE_STORAGE_KEY = "zodiac_sound_muted";
const BGM_MUTE_STORAGE_KEY = "zodiac_bgm_muted";

const BGM_TRACK_BY_THEME: Partial<Record<ThemeId, AdaptiveBgmTrack>> = {
  tet_zodiac: TET_ZODIAC_TRACK,
};

const SFX_VOLUME: Record<SfxId, number> = {
  card_play: 0.44,
  impact: 0.38,
  jump: 0.3,
  firecracker: 0.3,
  rooster_banish: 0.26,
  kick_thunder: 0.34,
  enter_gate: 0.3,
  victory: 0.36,
  dragon_roar_front: 0.48,
  dragon_roar_rear: 0.46,
};

interface SoundContextValue {
  muted: boolean;
  toggleMute: () => void;
  setMuted: (value: boolean) => void;
  bgmMuted: boolean;
  toggleBgmMute: () => void;
  bgmPhase: BgmPhase;
  activeBgmPhase: BgmPhase;
  bgmTrackId: BgmTrackId;
  bgmTotalBars: number;
  bgmBar: number;
  bgmTempo: number | null;
  bgmDefaultTempo: number;
  setBgmTrackId: (trackId: BgmTrackId) => void;
  setBgmPhase: (phase: BgmPhase, options?: { immediate?: boolean }) => void;
  setBgmTempo: (bpm: number | null) => void;
  playSfx: (id: SfxId) => boolean;
  playTurnCue: () => void;
  audioUnlocked: boolean;
  unlockAudio: () => void;
  lastPlayedId: SfxId | null;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const { theme, themeId } = useTheme();
  const howlsRef = useRef<Partial<Record<SfxId, Howl>>>({});
  const bgmEngineRef = useRef<AdaptiveBgmEngine | null>(null);
  const desiredPhaseRef = useRef<BgmPhase>("stopped");

  const [muted, setMutedState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const [bgmMuted, setBgmMutedState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(BGM_MUTE_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const bgmMutedRef = useRef(bgmMuted);
  bgmMutedRef.current = bgmMuted;

  const syncHowlerAutoSuspend = useCallback(() => {
    const bgmShouldKeepAwake =
      desiredPhaseRef.current !== "stopped" &&
      !mutedRef.current &&
      !bgmMutedRef.current;
    // Chặn Howler tự động suspend Howler.ctx sau 30s không có SFX khi BGM vẫn đang chạy (BUG-02)
    Howler.autoSuspend = !bgmShouldKeepAwake;
  }, []);

  const [bgmPhase, setBgmPhaseState] = useState<BgmPhase>("stopped");
  const [activeBgmPhase, setActiveBgmPhase] = useState<BgmPhase>("stopped");
  const [bgmTrackId, setBgmTrackIdState] = useState<BgmTrackId>("long_phung");
  const [bgmBar, setBgmBar] = useState<number>(0);
  const [bgmTempo, setBgmTempoState] = useState<number | null>(null);

  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => {
    return Howler.ctx ? Howler.ctx.state === "running" : false;
  });

  const [lastPlayedId, setLastPlayedId] = useState<SfxId | null>(null);

  // Khởi tạo 1 instance AdaptiveBgmEngine duy nhất cho toàn app
  if (!bgmEngineRef.current) {
    bgmEngineRef.current = new AdaptiveBgmEngine(({ phase, bar }) => {
      setBgmPhaseState(phase);
      setBgmBar(bar);
    });
  }

  useEffect(() => {
    const engine = bgmEngineRef.current;
    return () => {
      engine?.dispose();
    };
  }, []);

  useEffect(() => {
    const engine = bgmEngineRef.current;
    if (!engine) return;
    return engine.subscribePhaseChange((phase) => {
      setActiveBgmPhase(phase);
    });
  }, []);

  // Cập nhật bản nhạc theo theme hiện tại (tet_zodiac -> Ngày Xuân Long Phụng Sum Vầy; placeholder -> im lặng)
  useEffect(() => {
    const engine = bgmEngineRef.current;
    if (!engine) return;
    const track = BGM_TRACK_BY_THEME[themeId] ?? null;
    engine.setTrack(track);

    if (
      (track || engine.getTrackId() === "doan_xuan_ca") &&
      desiredPhaseRef.current !== "stopped" &&
      Howler.ctx?.state === "running"
    ) {
      engine.setPhase(desiredPhaseRef.current, Howler.ctx, { immediate: true });
    }
  }, [themeId]);

  // Đồng bộ Mute tổng & Mute riêng BGM
  useEffect(() => {
    Howler.mute(muted);
    syncHowlerAutoSuspend();
    bgmEngineRef.current?.setMuted(muted || bgmMuted, {
      suspendContext: muted,
    });
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
      window.localStorage.setItem(BGM_MUTE_STORAGE_KEY, String(bgmMuted));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
  }, [muted, bgmMuted, syncHowlerAutoSuspend]);

  // Mở khóa Web AudioContext ngay sau cú chạm đầu tiên và phục hồi nếu OS vừa tạm dừng
  const unlockAudio = useCallback(() => {
    const ctx = Howler.ctx;
    if (!ctx) return;

    const onRunning = () => {
      setAudioUnlocked(true);
      syncHowlerAutoSuspend();
      if (desiredPhaseRef.current !== "stopped") {
        bgmEngineRef.current?.tryStartPending(ctx);
        bgmEngineRef.current?.setPhase(desiredPhaseRef.current, ctx);
        bgmEngineRef.current?.ensurePlayingIfActive(ctx);
      }
    };

    if (ctx.state === "running") {
      onRunning();
      return;
    }

    // Xử lý cả "suspended" lẫn "interrupted" trên iOS Safari
    ctx
      .resume()
      .then(() => {
        if (Howler.ctx?.state === "running") {
          onRunning();
        }
      })
      .catch(() => {
        // Chờ cú chạm hợp lệ tiếp theo
      });
  }, [syncHowlerAutoSuspend]);

  // Tự tạm dừng BGM khi ẩn tab / khóa màn hình điện thoại và phục hồi khi mở lại
  useEffect(() => {
    const handleVisibility = () => {
      bgmEngineRef.current?.setVisibilityPaused(document.hidden);
      if (
        !document.hidden &&
        !mutedRef.current &&
        desiredPhaseRef.current !== "stopped"
      ) {
        unlockAudio();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [unlockAudio]);

  useEffect(() => {
    const handleFirstGesture = () => {
      if (mutedRef.current) return;
      unlockAudio();
    };

    window.addEventListener("pointerdown", handleFirstGesture, {
      passive: true,
    });
    window.addEventListener("touchstart", handleFirstGesture, {
      passive: true,
    });
    window.addEventListener("keydown", handleFirstGesture, { passive: true });

    return () => {
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("touchstart", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
    };
  }, [unlockAudio]);

  // Nạp lại bộ Howl SFX khi đổi theme
  useEffect(() => {
    const previous = howlsRef.current;
    Object.values(previous).forEach((h) => h?.unload());
    howlsRef.current = {};

    if (!theme?.audio?.sfx) return;

    const nextHowls: Partial<Record<SfxId, Howl>> = {};
    for (const sfxId of SFX_IDS) {
      const meta = theme.audio.sfx[sfxId];
      if (!meta?.file) continue;

      nextHowls[sfxId] = new Howl({
        src: [`/themes/${theme.id}/${meta.file}`],
        volume: SFX_VOLUME[sfxId],
        preload: true,
        onplay: () => {
          if (Howler.ctx?.state === "running") {
            setAudioUnlocked(true);
          }
        },
      });
    }

    howlsRef.current = nextHowls;

    return () => {
      Object.values(nextHowls).forEach((h) => h?.unload());
    };
  }, [theme]);

  const setBgmTrackId = useCallback(
    (trackId: BgmTrackId) => {
      setBgmTrackIdState(trackId);
      setBgmBar(0);
      if (desiredPhaseRef.current !== "stopped") {
        unlockAudio();
      }
      bgmEngineRef.current?.setTrackId(trackId, Howler.ctx ?? null);
    },
    [unlockAudio],
  );

  const setBgmPhase = useCallback(
    (phase: BgmPhase, options?: { immediate?: boolean }) => {
      desiredPhaseRef.current = phase;
      syncHowlerAutoSuspend();
      if (phase === "stopped") {
        bgmEngineRef.current?.stop(options?.immediate ?? false);
        setBgmPhaseState("stopped");
        setBgmBar(0);
        return;
      }

      unlockAudio();
      bgmEngineRef.current?.setPhase(phase, Howler.ctx ?? null, options);
    },
    [unlockAudio, syncHowlerAutoSuspend],
  );

  const setBgmTempo = useCallback((bpm: number | null) => {
    const normalized =
      bpm === null ? null : Math.min(220, Math.max(50, Math.round(bpm)));
    setBgmTempoState(normalized);
    bgmEngineRef.current?.setTempoOverride(normalized);
  }, []);

  const bgmDefaultTempo = useMemo(() => {
    if (bgmTrackId === "doan_xuan_ca") {
      return DOAN_XUAN_CA_DEFAULT_BPM;
    }
    const track = BGM_TRACK_BY_THEME[themeId];
    if (!track) return 112;
    const phaseKey = bgmPhase === "stopped" ? "early" : bgmPhase;
    return track.tempoByPhase[phaseKey];
  }, [bgmTrackId, themeId, bgmPhase]);

  const bgmTotalBars = useMemo(() => {
    if (bgmTrackId === "doan_xuan_ca") {
      return bgmPhase === "early" || bgmPhase === "stopped"
        ? doanXuanCaEarlyBars.length
        : doanXuanCaMidLateBars.length;
    }
    const track = BGM_TRACK_BY_THEME[themeId];
    if (!track) return 16;
    return bgmPhase === "late" ? track.chorus.length : track.verse.length;
  }, [bgmTrackId, themeId, bgmPhase]);

  const playSfx = useCallback(
    (id: SfxId): boolean => {
      if (muted) return false;
      unlockAudio();

      const sound = howlsRef.current[id];
      if (!sound) return false;

      sound.stop();
      sound.play();
      setLastPlayedId(id);
      return true;
    },
    [muted, unlockAudio],
  );

  // Tiếng chuông/ting nhẹ khi đến lượt người chơi (tôn trọng Mute, tự ngắt node trong onended)
  const playTurnCue = useCallback(() => {
    if (mutedRef.current) return;
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== "running") return;

    const now = ctx.currentTime + 0.01;
    const notes: Array<{ freq: number; offset: number; dur: number; peak: number }> = [
      { freq: 1174.66, offset: 0, dur: 0.16, peak: 0.12 }, // D6
      { freq: 1567.98, offset: 0.085, dur: 0.28, peak: 0.15 }, // G6
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = now + note.offset;
      const stopAt = startAt + note.dur + 0.02;

      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, startAt);

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(note.peak, startAt + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + note.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };

      osc.start(startAt);
      osc.stop(stopAt);
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMutedState((prev) => {
      if (prev) {
        unlockAudio();
      }
      return !prev;
    });
  }, [unlockAudio]);

  const toggleBgmMute = useCallback(() => {
    setBgmMutedState((prev) => {
      if (prev && !mutedRef.current) {
        unlockAudio();
      }
      return !prev;
    });
  }, [unlockAudio]);

  const setMuted = useCallback((value: boolean) => {
    setMutedState(value);
  }, []);

  const value = useMemo<SoundContextValue>(
    () => ({
      muted,
      toggleMute,
      setMuted,
      bgmMuted,
      toggleBgmMute,
      bgmPhase,
      activeBgmPhase,
      bgmTrackId,
      bgmTotalBars,
      bgmBar,
      bgmTempo,
      bgmDefaultTempo,
      setBgmTrackId,
      setBgmPhase,
      setBgmTempo,
      playSfx,
      playTurnCue,
      audioUnlocked,
      unlockAudio,
      lastPlayedId,
    }),
    [
      muted,
      toggleMute,
      setMuted,
      bgmMuted,
      toggleBgmMute,
      bgmPhase,
      activeBgmPhase,
      bgmTrackId,
      bgmTotalBars,
      bgmBar,
      bgmTempo,
      bgmDefaultTempo,
      setBgmTrackId,
      setBgmPhase,
      setBgmTempo,
      playSfx,
      playTurnCue,
      audioUnlocked,
      unlockAudio,
      lastPlayedId,
    ],
  );

  return (
    <SoundContext.Provider value={value}>{children}</SoundContext.Provider>
  );
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) {
    throw new Error("useSound phải được gọi bên trong <SoundProvider>");
  }
  return ctx;
}
