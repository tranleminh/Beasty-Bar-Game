import type {
  AdaptiveBgmTrack,
  MeasureData,
  NoteEvent,
} from "./tracks/tetZodiacTrack";

export type BgmPhase = "stopped" | "early" | "mid" | "late";

const SEMITONE_MAP: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function noteToFreq(note: string): number {
  const match = /^([A-G])(#|b)?(\d)$/.exec(note);
  if (!match) return 440;
  const [, letter, accidental, octaveStr] = match;
  let semitone = SEMITONE_MAP[letter];
  if (accidental === "#") semitone += 1;
  if (accidental === "b") semitone -= 1;
  const octave = Number(octaveStr);
  const midi = (octave + 1) * 12 + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const LOOKAHEAD_SEC = 0.18;
const SCHEDULER_INTERVAL_MS = 60;
const PHASE_VOLUME: Record<Exclude<BgmPhase, "stopped">, number> = {
  early: 0.48, // Đẩy rõ tay trái ở Early Game để nghe đầy đặn trên cả loa điện thoại
  mid: 0.29, // Nhích nhẹ so với mức 0.24 cũ
  late: 0.3, // Nhích nhẹ, giữ cân bằng khi tay trái rải móc đơn dày
};

export class AdaptiveBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rhFilter: BiquadFilterNode | null = null;
  private lhFilter: BiquadFilterNode | null = null;

  private track: AdaptiveBgmTrack | null = null;
  private activePhase: BgmPhase = "stopped";
  private pendingPhase: BgmPhase | null = null;
  private tempoOverride: number | null = null;
  private barIndex = 0;
  private nextBarTime = 0;
  private timerId: number | null = null;
  private suspendTimerId: number | null = null;
  private isMuted = false;
  private isPausedByVisibility = false;

  private onBarChange?: (info: { phase: BgmPhase; bar: number }) => void;
  private phaseListeners = new Set<(phase: BgmPhase) => void>();

  constructor(onBarChange?: (info: { phase: BgmPhase; bar: number }) => void) {
    this.onBarChange = onBarChange;
  }

  public subscribePhaseChange(
    listener: (phase: BgmPhase) => void,
  ): () => void {
    this.phaseListeners.add(listener);
    return () => {
      this.phaseListeners.delete(listener);
    };
  }

  private emitPhaseChange(phase: BgmPhase): void {
    this.phaseListeners.forEach((listener) => listener(phase));
  }

  public setTrack(track: AdaptiveBgmTrack | null): void {
    if (this.track?.id === track?.id) return;
    this.track = track;
    if (!track) {
      this.stop(true);
    }
  }

  public setMuted(
    muted: boolean,
    options?: { suspendContext?: boolean },
  ): void {
    this.isMuted = muted;
    this.syncMasterGain();
    if (muted) {
      this.clearScheduler();
      if (options?.suspendContext !== false) {
        this.scheduleSuspend(35);
      }
      return;
    }

    if (!this.isPausedByVisibility && this.activePhase !== "stopped" && this.ctx) {
      this.resumeContextIfNeeded();
      if (this.nextBarTime < this.ctx.currentTime) {
        this.nextBarTime = this.ctx.currentTime + 0.08;
      }
      this.startLoop();
    }
  }

  public setTempoOverride(bpm: number | null): void {
    this.tempoOverride =
      bpm === null ? null : Math.min(220, Math.max(50, Math.round(bpm)));
  }

  public setVisibilityPaused(paused: boolean): void {
    this.isPausedByVisibility = paused;
    this.syncMasterGain();
    if (paused) {
      this.clearScheduler();
      this.scheduleSuspend(35);
      return;
    }

    if (this.ctx && this.activePhase !== "stopped" && !this.isMuted) {
      this.resumeContextIfNeeded();
      // Kéo đồng hồ ô nhịp về sát hiện tại sau khi quay lại tab để tránh phát dồn nốt cũ
      if (this.nextBarTime < this.ctx.currentTime) {
        this.nextBarTime = this.ctx.currentTime + 0.08;
      }
      this.startLoop();
    }
  }

  /**
   * Đổi giai đoạn nhạc (early / mid / late / stopped).
   * - `immediate = false` (mặc định khi đang chơi): đợi hết ô nhịp đang phát rồi chuyển pha mượt.
   * - `immediate = true` (khi bấm nút nghe thử trên /dev/gallery): đổi ngay lập tức.
   */
  public setPhase(
    phase: BgmPhase,
    ctx: AudioContext | null,
    options?: { immediate?: boolean },
  ): void {
    if (phase === "stopped") {
      this.stop(options?.immediate ?? false);
      return;
    }

    if (!this.track || !ctx) {
      this.pendingPhase = phase;
      this.emitPhaseChange(phase);
      return;
    }

    this.ensureAudioGraph(ctx);

    // Đang ở đúng pha cần phát -> giữ nguyên
    if (this.activePhase === phase && this.timerId !== null) {
      this.pendingPhase = null;
      return;
    }

    const isAudioActivelyTicking =
      this.timerId !== null &&
      ctx.state === "running" &&
      !this.isMuted &&
      !this.isPausedByVisibility;

    // Nếu đang phát pha khác, đang có tiếng và yêu cầu chuyển mượt -> hẹn đổi tại ranh giới ô nhịp kế tiếp
    if (
      this.activePhase !== "stopped" &&
      isAudioActivelyTicking &&
      !options?.immediate
    ) {
      this.pendingPhase = phase;
      return;
    }

    // Bắt đầu mới, đổi ngay lập tức, hoặc đang tắt tiếng / chưa mở khóa audio
    this.activePhase = phase;
    this.pendingPhase = null;
    this.barIndex = 0;
    this.nextBarTime = ctx.currentTime + 0.06;
    if (!this.isMuted && !this.isPausedByVisibility) {
      this.resumeContextIfNeeded();
    }
    this.syncMasterGain();
    this.emitPhaseChange(this.activePhase);
    if (!this.isMuted && !this.isPausedByVisibility) {
      this.startLoop();
    }
  }

  public tryStartPending(ctx: AudioContext | null): void {
    if (this.pendingPhase && this.activePhase === "stopped" && ctx) {
      const target = this.pendingPhase;
      this.pendingPhase = null;
      this.setPhase(target, ctx, { immediate: true });
    }
  }

  public stop(immediate = false): void {
    this.pendingPhase = null;
    this.activePhase = "stopped";
    this.barIndex = 0;

    this.clearScheduler();

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(
        0.0001,
        now + (immediate ? 0.04 : 0.35),
      );
      this.scheduleSuspend(immediate ? 50 : 1600);
    }

    this.onBarChange?.({ phase: "stopped", bar: 0 });
    this.emitPhaseChange("stopped");
  }

  public dispose(): void {
    this.cancelPendingSuspend();
    this.stop(true);
    this.cancelPendingSuspend();
    this.masterGain?.disconnect();
    this.rhFilter?.disconnect();
    this.lhFilter?.disconnect();
    this.masterGain = null;
    this.rhFilter = null;
    this.lhFilter = null;
    this.ctx = null;
  }

  private getTargetVolume(): number {
    if (
      this.isMuted ||
      this.isPausedByVisibility ||
      this.activePhase === "stopped"
    ) {
      return 0.0001;
    }
    return PHASE_VOLUME[this.activePhase];
  }

  private ensureAudioGraph(ctx: AudioContext): void {
    if (this.ctx === ctx && this.masterGain && this.rhFilter && this.lhFilter) {
      return;
    }

    this.masterGain?.disconnect();
    this.rhFilter?.disconnect();
    this.lhFilter?.disconnect();

    this.ctx = ctx;

    // Master Gain riêng cho BGM (tách khỏi volume của SFX)
    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(
      this.getTargetVolume(),
      ctx.currentTime,
    );
    this.masterGain.connect(ctx.destination);

    // Bộ lọc ấm cho tay phải (giai điệu nổi rõ nhưng không chói)
    this.rhFilter = ctx.createBiquadFilter();
    this.rhFilter.type = "lowpass";
    this.rhFilter.frequency.setValueAtTime(2800, ctx.currentTime);
    this.rhFilter.connect(this.masterGain);

    // Bộ lọc trầm ấm cho tay trái (đệm dày, không đè giai điệu)
    this.lhFilter = ctx.createBiquadFilter();
    this.lhFilter.type = "lowpass";
    this.lhFilter.frequency.setValueAtTime(1600, ctx.currentTime);
    this.lhFilter.connect(this.masterGain);
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.getTargetVolume();
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, 0.04);
  }

  private clearScheduler(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private cancelPendingSuspend(): void {
    if (this.suspendTimerId !== null) {
      window.clearTimeout(this.suspendTimerId);
      this.suspendTimerId = null;
    }
  }

  private scheduleSuspend(delayMs: number): void {
    this.cancelPendingSuspend();
    if (!this.ctx) return;
    this.suspendTimerId = window.setTimeout(() => {
      this.suspendTimerId = null;
      if (
        this.ctx &&
        this.ctx.state === "running" &&
        (this.isMuted || this.isPausedByVisibility || this.activePhase === "stopped")
      ) {
        this.ctx.suspend().catch(() => {});
      }
    }, delayMs);
  }

  private resumeContextIfNeeded(): void {
    this.cancelPendingSuspend();
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  private startLoop(): void {
    this.clearScheduler();
    this.tick();
    this.timerId = window.setInterval(() => this.tick(), SCHEDULER_INTERVAL_MS);
  }

  private tick(): void {
    if (
      !this.ctx ||
      !this.track ||
      this.activePhase === "stopped" ||
      this.isPausedByVisibility ||
      this.ctx.state !== "running"
    ) {
      return;
    }

    const now = this.ctx.currentTime;

    // Tránh lịch bị tụt quá xa nếu trình duyệt vừa ngủ
    if (this.nextBarTime < now - 0.5) {
      this.nextBarTime = now + 0.05;
    }

    while (this.nextBarTime < now + LOOKAHEAD_SEC) {
      // Kiểm tra chuyển pha mượt ngay tại đầu ô nhịp mới
      if (this.pendingPhase) {
        this.activePhase = this.pendingPhase;
        this.pendingPhase = null;
        this.barIndex = 0;
        this.syncMasterGain();
        this.emitPhaseChange(this.activePhase);
      }

      if (this.activePhase === "stopped") break;

      const phase = this.activePhase;
      const measures = phase === "late" ? this.track.chorus : this.track.verse;
      const currentMeasure: MeasureData =
        measures[this.barIndex % measures.length];
      const bpm = this.tempoOverride ?? this.track.tempoByPhase[phase];
      const secPerBeat = 60 / bpm;

      // Phát tay trái cho cả 3 pha; chỉ phát tay phải ở Mid & Late
      this.scheduleHand(currentMeasure.lh, this.nextBarTime, secPerBeat, "lh");
      if (phase === "mid" || phase === "late") {
        this.scheduleHand(
          currentMeasure.rh,
          this.nextBarTime,
          secPerBeat,
          "rh",
        );
      }

      this.onBarChange?.({
        phase,
        bar: (this.barIndex % measures.length) + 1,
      });

      this.barIndex = (this.barIndex + 1) % measures.length;
      this.nextBarTime += this.track.beatsPerBar * secPerBeat;
    }
  }

  private scheduleHand(
    events: NoteEvent[],
    barStartTime: number,
    secPerBeat: number,
    hand: "rh" | "lh",
  ): void {
    for (const ev of events) {
      const notes = Array.isArray(ev.notes) ? ev.notes : [ev.notes];
      const startTime = barStartTime + ev.beat * secPerBeat;
      const rawDur = ev.dur * secPerBeat;
      // Staccato ngắt còn ~45% trường độ; bình thường giữ ~92% cho rõ từng nốt
      const noteDur = ev.staccato
        ? Math.min(rawDur * 0.45, 0.22)
        : Math.max(0.06, rawDur * 0.92);
      const chordScale = notes.length > 1 ? 1 / Math.sqrt(notes.length) : 1;
      const velocity = (ev.velocity ?? 0.8) * chordScale;

      notes.forEach((noteName, idx) => {
        const arpOffset = ev.arpeggio ? idx * 0.035 : 0;
        this.triggerSynthVoice(
          noteToFreq(noteName),
          startTime + arpOffset,
          Math.max(0.05, noteDur - arpOffset),
          velocity,
          hand,
        );
      });
    }
  }

  private triggerSynthVoice(
    freq: number,
    startTime: number,
    duration: number,
    velocity: number,
    hand: "rh" | "lh",
  ): void {
    if (!this.ctx || !this.rhFilter || !this.lhFilter) return;

    const ctx = this.ctx;
    const env = ctx.createGain();
    const peakGain = (hand === "rh" ? 0.34 : 0.28) * velocity;
    const sustainGain = peakGain * (hand === "rh" ? 0.38 : 0.32);

    // Envelope mô phỏng độ ngân dịu của piano điện / chiptune cổ điển
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, sustainGain),
      startTime + Math.min(duration * 0.55, 0.24),
    );
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 0.05);

    if (hand === "rh") {
      // Tay phải: pha triangle ấm + một chút square nhẹ để giữ hồn 8-bit
      const oscMain = ctx.createOscillator();
      oscMain.type = "triangle";
      oscMain.frequency.setValueAtTime(freq, startTime);

      const oscChip = ctx.createOscillator();
      oscChip.type = "square";
      oscChip.frequency.setValueAtTime(freq, startTime);

      const chipGain = ctx.createGain();
      chipGain.gain.setValueAtTime(0.16, startTime);

      oscMain.connect(env);
      oscChip.connect(chipGain);
      chipGain.connect(env);
      env.connect(this.rhFilter);

      oscMain.onended = () => {
        try {
          oscMain.disconnect();
          env.disconnect();
        } catch {
          // Node đã được dọn trước đó
        }
      };
      oscChip.onended = () => {
        try {
          oscChip.disconnect();
          chipGain.disconnect();
        } catch {
          // Node đã được dọn trước đó
        }
      };

      oscMain.start(startTime);
      oscChip.start(startTime);
      oscMain.stop(startTime + duration + 0.07);
      oscChip.stop(startTime + duration + 0.07);
    } else {
      // Tay trái: triangle trầm ấm, sạch tiếng kể cả ở quãng C2–G2
      const oscBass = ctx.createOscillator();
      oscBass.type = "triangle";
      oscBass.frequency.setValueAtTime(freq, startTime);

      oscBass.connect(env);
      env.connect(this.lhFilter);

      oscBass.onended = () => {
        try {
          oscBass.disconnect();
          env.disconnect();
        } catch {
          // Node đã được dọn trước đó
        }
      };

      oscBass.start(startTime);
      oscBass.stop(startTime + duration + 0.07);
    }
  }
}
