import type {
  AdaptiveBgmTrack,
  MeasureData,
  NoteEvent,
} from "./tracks/tetZodiacTrack";
import {
  DEFAULT_BPM as DOAN_XUAN_CA_BPM,
  earlyBars as doanXuanCaEarlyBars,
  midLateBars as doanXuanCaMidLateBars,
  type DoanXuanCaNote,
  type DrumHit,
  type DrumKind,
} from "./tracks/doanXuanCa";

export type BgmPhase = "stopped" | "early" | "mid" | "late";
export type BgmTrackId = "long_phung" | "doan_xuan_ca";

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

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const LOOKAHEAD_SEC = 0.18;
const SCHEDULER_INTERVAL_MS = 60;
const PHASE_VOLUME_LONG_PHUNG: Record<Exclude<BgmPhase, "stopped">, number> = {
  early: 0.48, // Đẩy rõ tay trái ở Early Game để nghe đầy đặn trên cả loa điện thoại
  mid: 0.29, // Nhích nhẹ so với mức 0.24 cũ
  late: 0.3, // Nhích nhẹ, giữ cân bằng khi tay trái rải móc đơn dày
};

const PHASE_VOLUME_DOAN_XUAN_CA: Record<Exclude<BgmPhase, "stopped">, number> = {
  early: 0.34, // Cân bằng cho piano 2 tay ngân pedal dịu
  mid: 0.34, // Piano 2 tay kiểu Clayderman
  late: 0.34, // Piano 2 tay + bộ trống tinh tế
};

const DOAN_XUAN_CA_ARP_STEP_SEC = 0.028;

export class AdaptiveBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rhFilter: BiquadFilterNode | null = null;
  private lhFilter: BiquadFilterNode | null = null;
  private drumGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private track: AdaptiveBgmTrack | null = null;
  private trackId: BgmTrackId = "long_phung";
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
    if (!track && this.trackId === "long_phung") {
      this.stop(true);
    }
  }

  public setTrackId(trackId: BgmTrackId, ctx?: AudioContext | null): void {
    if (this.trackId === trackId) return;
    this.trackId = trackId;
    this.barIndex = 0;
    this.pendingPhase = null;

    if (trackId === "long_phung" && !this.track) {
      this.stop(true);
      return;
    }

    if (this.activePhase !== "stopped") {
      this.syncTrackFilters(this.activePhase);
      this.syncMasterGain();
      const targetCtx = ctx ?? this.ctx;
      if (
        targetCtx &&
        targetCtx.state === "running" &&
        !this.isMuted &&
        !this.isPausedByVisibility
      ) {
        this.ensureAudioGraph(targetCtx);
        this.nextBarTime = targetCtx.currentTime + 0.06;
        this.startLoop();
      }
    }
  }

  public getTrackId(): BgmTrackId {
    return this.trackId;
  }

  private hasActiveTrackSource(): boolean {
    return this.trackId === "doan_xuan_ca" || Boolean(this.track);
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
   * - `immediate = true` (khi bấm nút nghe thử từ trạng thái dừng): đổi ngay lập tức.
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

    if (!this.hasActiveTrackSource() || !ctx) {
      this.pendingPhase = phase;
      this.emitPhaseChange(phase);
      return;
    }

    this.ensureAudioGraph(ctx);

    // Đang ở đúng pha cần phát -> giữ nguyên (vẫn đảm bảo AudioContext được resume nếu vừa bị OS tạm dừng)
    if (this.activePhase === phase && this.timerId !== null) {
      this.pendingPhase = null;
      if (!this.isMuted && !this.isPausedByVisibility) {
        this.resumeContextIfNeeded();
        if (this.nextBarTime < ctx.currentTime - 0.5) {
          this.nextBarTime = ctx.currentTime + 0.05;
        }
        this.syncMasterGain();
      }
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
    this.syncTrackFilters(this.activePhase);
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

  public ensurePlayingIfActive(ctx: AudioContext | null): void {
    if (
      !ctx ||
      !this.hasActiveTrackSource() ||
      this.activePhase === "stopped" ||
      this.isMuted ||
      this.isPausedByVisibility
    ) {
      return;
    }
    this.ensureAudioGraph(ctx);
    this.syncTrackFilters(this.activePhase);
    this.syncMasterGain();
    if (this.nextBarTime < ctx.currentTime - 0.5) {
      this.nextBarTime = ctx.currentTime + 0.05;
    }
    if (this.timerId === null) {
      this.startLoop();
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
    this.drumGain?.disconnect();
    this.masterGain = null;
    this.rhFilter = null;
    this.lhFilter = null;
    this.drumGain = null;
    this.noiseBuffer = null;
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
    const table =
      this.trackId === "doan_xuan_ca"
        ? PHASE_VOLUME_DOAN_XUAN_CA
        : PHASE_VOLUME_LONG_PHUNG;
    return table[this.activePhase];
  }

  private syncTrackFilters(phase: BgmPhase): void {
    if (!this.ctx || !this.rhFilter || !this.lhFilter) return;
    const now = this.ctx.currentTime;

    if (this.trackId === "doan_xuan_ca") {
      this.rhFilter.frequency.setTargetAtTime(3000, now, 0.04);
      const lhCutoff =
        phase === "mid" ? 1250 : phase === "late" ? 1450 : 1650;
      this.lhFilter.frequency.setTargetAtTime(lhCutoff, now, 0.04);
    } else {
      this.rhFilter.frequency.setTargetAtTime(2800, now, 0.04);
      this.lhFilter.frequency.setTargetAtTime(1600, now, 0.04);
    }
  }

  private ensureAudioGraph(ctx: AudioContext): void {
    if (
      this.ctx === ctx &&
      this.masterGain &&
      this.rhFilter &&
      this.lhFilter &&
      this.drumGain
    ) {
      return;
    }

    this.masterGain?.disconnect();
    this.rhFilter?.disconnect();
    this.lhFilter?.disconnect();
    this.drumGain?.disconnect();
    this.noiseBuffer = null;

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

    // Kênh trống riêng cho Đoàn Xuân Ca (Late phase)
    this.drumGain = ctx.createGain();
    this.drumGain.gain.setValueAtTime(1.45, ctx.currentTime);
    this.drumGain.connect(this.masterGain);

    this.syncTrackFilters(this.activePhase);
  }

  /** Tái sử dụng 1 AudioBuffer white noise duy nhất cho toàn bộ snare/hihat/crash */
  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.ctx === ctx) {
      return this.noiseBuffer;
    }
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.8);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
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
    if (this.ctx && this.ctx.state !== "running") {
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
      !this.hasActiveTrackSource() ||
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
        this.syncTrackFilters(this.activePhase);
        this.syncMasterGain();
        this.emitPhaseChange(this.activePhase);
      }

      if (this.activePhase === "stopped") break;

      const phase = this.activePhase;

      if (this.trackId === "doan_xuan_ca") {
        this.scheduleDoanXuanCaCycle(phase);
      } else if (this.track) {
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
  }

  private scheduleDoanXuanCaCycle(phase: Exclude<BgmPhase, "stopped">): void {
    const isEarly = phase === "early";
    const measures = isEarly ? doanXuanCaEarlyBars : doanXuanCaMidLateBars;
    const barIdx = this.barIndex % measures.length;
    const bpm = this.tempoOverride ?? DOAN_XUAN_CA_BPM;
    const secPerBeat = 60 / bpm;
    const secPerStep = secPerBeat / 4;

    if (isEarly) {
      const bar = doanXuanCaEarlyBars[barIdx];
      this.schedulePianoNotes(bar.lh, this.nextBarTime, secPerStep, "lh", phase);
      this.schedulePianoNotes(bar.rh, this.nextBarTime, secPerStep, "rh", phase);
    } else {
      const bar = doanXuanCaMidLateBars[barIdx];
      this.schedulePianoNotes(bar.lh, this.nextBarTime, secPerStep, "lh", phase);
      this.schedulePianoNotes(bar.rh, this.nextBarTime, secPerStep, "rh", phase);
      // Mid: KHÔNG phát drums; Late: FULL đàn + drums
      if (phase === "late") {
        this.scheduleDoanXuanCaDrums(bar.drums, this.nextBarTime, secPerStep);
      }
    }

    this.onBarChange?.({
      phase,
      bar: barIdx + 1,
    });

    this.barIndex = (this.barIndex + 1) % measures.length;
    this.nextBarTime += 4 * secPerBeat;
  }

  private schedulePianoNotes(
    notes: DoanXuanCaNote[],
    barStartTime: number,
    secPerStep: number,
    hand: "rh" | "lh",
    phase: Exclude<BgmPhase, "stopped">,
  ): void {
    // Gom nhóm theo step để tính hệ số chia biên độ hợp âm và thứ tự rải arpeggiate
    const stepCounts = new Map<number, number>();
    const arpCounters = new Map<number, number>();
    for (const n of notes) {
      stepCounts.set(n.step, (stepCounts.get(n.step) ?? 0) + 1);
    }

    for (const n of notes) {
      const chordCount = stepCounts.get(n.step) ?? 1;
      const chordScale = chordCount > 1 ? 1 / Math.sqrt(chordCount) : 1;

      let arpOffset = 0;
      if (n.arpeggiate) {
        const arpIdx = arpCounters.get(n.step) ?? 0;
        arpCounters.set(n.step, arpIdx + 1);
        arpOffset = arpIdx * DOAN_XUAN_CA_ARP_STEP_SEC;
      }

      const startTime = barStartTime + n.step * secPerStep + arpOffset;
      const holdDur = Math.max(0.06, n.durationSteps * secPerStep * 0.92 - arpOffset);

      this.triggerPianoVoice(
        midiToFreq(n.midi),
        startTime,
        holdDur,
        chordScale,
        hand,
        phase,
      );
    }
  }

  private triggerPianoVoice(
    freq: number,
    startTime: number,
    holdDur: number,
    chordScale: number,
    hand: "rh" | "lh",
    phase: Exclude<BgmPhase, "stopped">,
  ): void {
    if (!this.ctx || !this.rhFilter || !this.lhFilter) return;

    const ctx = this.ctx;
    const env = ctx.createGain();

    let baseGain: number;
    let attack: number;
    let releaseTail: number;
    let maxTotalDur: number;

    if (phase === "early") {
      baseGain = hand === "rh" ? 0.3 : 0.21;
      attack = 0.012;
      releaseTail = 0.72;
      maxTotalDur = 1.85;
    } else if (phase === "mid") {
      // Mid: tay phải ngân mượt để hát giai điệu, tay trái nhẹ kiểu Clayderman kèm đuôi ngân ấm vừa đủ
      baseGain = hand === "rh" ? 0.32 : 0.2;
      attack = hand === "lh" ? 0.014 : 0.01;
      releaseTail = hand === "rh" ? 0.68 : 0.5;
      maxTotalDur = hand === "rh" ? 1.95 : 1.45;
    } else {
      // Late: tay phải vẫn giữ độ ngân vang nổi trên nền trống, tay trái thêm chút ngân nhẹ đỡ khô
      baseGain = hand === "rh" ? 0.33 : 0.22;
      attack = hand === "lh" ? 0.01 : 0.008;
      releaseTail = hand === "rh" ? 0.54 : 0.36;
      maxTotalDur = hand === "rh" ? 1.65 : 1.25;
    }

    const peakGain = baseGain * chordScale;
    const sustainGain = peakGain * (hand === "rh" ? 0.46 : 0.36);
    const totalDur = Math.min(holdDur + releaseTail, maxTotalDur);
    const decayPoint = startTime + Math.min(holdDur * 0.6, 0.28);
    const stopTime = startTime + totalDur + 0.03;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    env.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, sustainGain),
      Math.max(startTime + attack + 0.01, decayPoint),
    );
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + totalDur);

    const oscMain = ctx.createOscillator();
    oscMain.type = "triangle";
    oscMain.frequency.setValueAtTime(freq, startTime);

    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = "sine";
    oscHarmonic.frequency.setValueAtTime(freq * 2, startTime);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(hand === "rh" ? 0.16 : 0.1, startTime);

    oscMain.connect(env);
    oscHarmonic.connect(harmonicGain);
    harmonicGain.connect(env);
    env.connect(hand === "rh" ? this.rhFilter : this.lhFilter);

    oscMain.onended = () => {
      try {
        oscMain.disconnect();
        env.disconnect();
      } catch {
        // Node đã được dọn trước đó
      }
    };
    oscHarmonic.onended = () => {
      try {
        oscHarmonic.disconnect();
        harmonicGain.disconnect();
      } catch {
        // Node đã được dọn trước đó
      }
    };

    oscMain.start(startTime);
    oscHarmonic.start(startTime);
    oscMain.stop(stopTime);
    oscHarmonic.stop(stopTime);
  }

  private scheduleDoanXuanCaDrums(
    hits: DrumHit[],
    barStartTime: number,
    secPerStep: number,
  ): void {
    for (const hit of hits) {
      const startTime = barStartTime + hit.step * secPerStep;
      this.triggerDrumHit(hit.drum, startTime);
    }
  }

  private triggerDrumHit(drum: DrumKind, startTime: number): void {
    if (!this.ctx || !this.drumGain) return;
    const ctx = this.ctx;
    const dest = this.drumGain;

    if (drum === "kick") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(135, startTime);
      osc.frequency.exponentialRampToValueAtTime(46, startTime + 0.085);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.32, startTime + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.16);

      osc.connect(gain);
      gain.connect(dest);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Node đã được dọn trước đó
        }
      };
      osc.start(startTime);
      osc.stop(startTime + 0.18);
      return;
    }

    if (drum === "tomLow" || drum === "tomMid" || drum === "tomHigh") {
      const [startFreq, endFreq, dur, peak] =
        drum === "tomLow"
          ? [115, 68, 0.14, 0.2]
          : drum === "tomMid"
            ? [155, 95, 0.13, 0.19]
            : [205, 130, 0.11, 0.18];

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(startFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + dur * 0.7);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peak, startTime + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      osc.connect(gain);
      gain.connect(dest);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Node đã được dọn trước đó
        }
      };
      osc.start(startTime);
      osc.stop(startTime + dur + 0.02);
      return;
    }

    if (drum === "snare") {
      // Thân trống ngắn + noise lọc bandpass
      const osc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(185, startTime);
      osc.frequency.exponentialRampToValueAtTime(110, startTime + 0.065);

      bodyGain.gain.setValueAtTime(0.0001, startTime);
      bodyGain.gain.linearRampToValueAtTime(0.11, startTime + 0.003);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.08);

      osc.connect(bodyGain);
      bodyGain.connect(dest);
      osc.onended = () => {
        try {
          osc.disconnect();
          bodyGain.disconnect();
        } catch {
          // Node đã được dọn trước đó
        }
      };
      osc.start(startTime);
      osc.stop(startTime + 0.095);

      const noise = ctx.createBufferSource();
      noise.buffer = this.ensureNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1950, startTime);
      filter.Q.setValueAtTime(1.1, startTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, startTime);
      noiseGain.gain.linearRampToValueAtTime(0.16, startTime + 0.003);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(dest);
      noise.onended = () => {
        try {
          noise.disconnect();
          filter.disconnect();
          noiseGain.disconnect();
        } catch {
          // Node đã được dọn trước đó
        }
      };
      noise.start(startTime);
      noise.stop(startTime + 0.125);
      return;
    }

    // hihat / crash1 / crash2 dùng chung 1 noiseBuffer với highpass gọn sạch
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";

    const [cutoff, q, peak, decay] =
      drum === "hihat"
        ? [7500, 1.2, 0.055, 0.042]
        : drum === "crash1"
          ? [4200, 0.8, 0.1, 0.42]
          : [5200, 0.9, 0.11, 0.5];

    filter.frequency.setValueAtTime(cutoff, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.onended = () => {
      try {
        noise.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Node đã được dọn trước đó
      }
    };
    noise.start(startTime);
    noise.stop(startTime + decay + 0.03);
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
