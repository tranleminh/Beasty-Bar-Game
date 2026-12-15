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
import { SFX_IDS, type SfxId } from "../theme/types";

const MUTE_STORAGE_KEY = "zodiac_sound_muted";

interface SoundContextValue {
  muted: boolean;
  toggleMute: () => void;
  setMuted: (value: boolean) => void;
  playSfx: (id: SfxId) => boolean;
  audioUnlocked: boolean;
  unlockAudio: () => void;
  lastPlayedId: SfxId | null;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const howlsRef = useRef<Partial<Record<SfxId, Howl>>>({});

  const [muted, setMutedState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => {
    return Howler.ctx ? Howler.ctx.state === "running" : false;
  });

  const [lastPlayedId, setLastPlayedId] = useState<SfxId | null>(null);

  // Đồng bộ trạng thái Mute với Howler toàn cục & localStorage
  useEffect(() => {
    Howler.mute(muted);
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage (chế độ ẩn danh nghiêm ngặt)
    }
  }, [muted]);

  // Mở khóa Web AudioContext ngay sau cú chạm/bấm đầu tiên của người dùng (iOS/Android)
  const unlockAudio = useCallback(() => {
    const ctx = Howler.ctx;
    if (!ctx) return;

    if (ctx.state === "running") {
      setAudioUnlocked(true);
      return;
    }

    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => {
          setAudioUnlocked(Howler.ctx?.state === "running");
        })
        .catch(() => {
          // Chờ cú chạm hợp lệ tiếp theo
        });
    }
  }, []);

  useEffect(() => {
    const handleFirstGesture = () => {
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

  // Nạp lại bộ Howl mỗi khi đổi theme và dọn bộ cũ sạch sẽ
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
        volume: 0.75,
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

  const playSfx = useCallback(
    (id: SfxId): boolean => {
      unlockAudio();
      if (muted) return false;

      const sound = howlsRef.current[id];
      if (!sound) return false;

      // Dừng lượt phát cũ của cùng hiệu ứng nếu bấm liên tiếp để tiếng không bị chồng rè
      sound.stop();
      sound.play();
      setLastPlayedId(id);
      return true;
    },
    [muted, unlockAudio],
  );

  const toggleMute = useCallback(() => {
    unlockAudio();
    setMutedState((prev) => !prev);
  }, [unlockAudio]);

  const setMuted = useCallback((value: boolean) => {
    setMutedState(value);
  }, []);

  const value = useMemo<SoundContextValue>(
    () => ({
      muted,
      toggleMute,
      setMuted,
      playSfx,
      audioUnlocked,
      unlockAudio,
      lastPlayedId,
    }),
    [
      muted,
      toggleMute,
      setMuted,
      playSfx,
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
