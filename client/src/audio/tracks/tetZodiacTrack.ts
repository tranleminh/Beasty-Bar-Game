export interface NoteEvent {
  /** Vị trí bắt đầu trong ô nhịp (từ 0 đến < 4 trong nhịp 4/4) */
  beat: number;
  /** Trường độ tính theo phách (0.5 = móc đơn, 1 = đen, 2 = trắng, 3 = trắng chấm dôi, 4 = tròn) */
  dur: number;
  /** Một nốt hoặc mảng nốt (hợp âm), ví dụ "C5" hoặc ["G4", "C5", "E5"] */
  notes: string | string[];
  /** Cường độ tương đối (0..1) */
  velocity?: number;
  /** Ngắt gọn (staccato) */
  staccato?: boolean;
  /** Rải hợp âm nhanh từ thấp lên cao (dấu sóng arpeggio ô 1) */
  arpeggio?: boolean;
}

export interface MeasureData {
  rh: NoteEvent[];
  lh: NoteEvent[];
}

export interface AdaptiveBgmTrack {
  id: string;
  title: string;
  beatsPerBar: number;
  tempoByPhase: {
    early: number;
    mid: number;
    late: number;
  };
  verse: MeasureData[];
  chorus: MeasureData[];
}

// Helper tạo nhanh 8 nốt móc đơn rải tay trái cho Chorus
function arp8(
  notes: [string, string, string, string, string, string, string, string],
): NoteEvent[] {
  return notes.map((note, idx) => ({
    beat: idx * 0.5,
    dur: 0.5,
    notes: note,
    velocity: idx === 0 ? 0.85 : idx === 4 ? 0.78 : 0.65,
  }));
}

// Helper tạo mẫu rải cơ bản 1-1-2 cho tay trái Verse
function lh112(n1: string, n2: string, n3: string | string[]): NoteEvent[] {
  return [
    { beat: 0, dur: 1, notes: n1, velocity: 0.85 },
    { beat: 1, dur: 1, notes: n2, velocity: 0.72 },
    { beat: 2, dur: 2, notes: n3, velocity: 0.75 },
  ];
}

// ============================================================================
// VERSE (Ô 1–16) — Early Game chỉ dùng `lh`; Mid Game dùng cả `rh` + `lh`
// ============================================================================
const VERSE_MEASURES: MeasureData[] = [
  // Ô 1 (C)
  {
    rh: [
      {
        beat: 0,
        dur: 2,
        notes: ["G4", "C5", "E5"],
        arpeggio: true,
        velocity: 0.9,
      },
      { beat: 2, dur: 1, notes: "G5", velocity: 0.92 },
      { beat: 3, dur: 1, notes: "E5", velocity: 0.85 },
    ],
    lh: lh112("C3", "G3", "C4"),
  },
  // Ô 2 (G)
  {
    rh: [
      { beat: 0, dur: 3, notes: "D5", velocity: 0.9 },
      { beat: 3, dur: 0.5, notes: "E5", velocity: 0.85 },
      { beat: 3.5, dur: 0.5, notes: "D5", velocity: 0.82 },
    ],
    lh: lh112("G2", "D3", "B3"),
  },
  // Ô 3 (Am)
  {
    rh: [
      { beat: 0, dur: 1, notes: "C5", velocity: 0.88 },
      { beat: 1, dur: 0.5, notes: "C5", velocity: 0.82 },
      { beat: 1.5, dur: 0.5, notes: "D5", velocity: 0.85 },
      { beat: 2, dur: 1, notes: "E5", velocity: 0.9 },
      { beat: 3, dur: 1, notes: "C5", velocity: 0.85 },
    ],
    lh: lh112("A2", "E3", "A3"),
  },
  // Ô 4 (Em)
  {
    rh: [{ beat: 0, dur: 4, notes: "G4", velocity: 0.84 }],
    lh: lh112("E2", "B2", "G3"),
  },
  // Ô 5 (F)
  {
    rh: [
      { beat: 0, dur: 2, notes: "A4", velocity: 0.85 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.88 },
      { beat: 3, dur: 1, notes: "D5", velocity: 0.9 },
    ],
    lh: lh112("F2", "C3", "A3"),
  },
  // Ô 6 (C)
  {
    rh: [
      { beat: 0, dur: 2, notes: "G4", velocity: 0.84 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.88 },
      { beat: 3, dur: 1, notes: "E5", velocity: 0.92 },
    ],
    lh: lh112("C3", "G3", "C4"),
  },
  // Ô 7 (Dm)
  {
    rh: [
      { beat: 0, dur: 1, notes: "F5", velocity: 0.92 },
      { beat: 1, dur: 1, notes: "E5", velocity: 0.88 },
      { beat: 2, dur: 1, notes: "D5", velocity: 0.85 },
      { beat: 3, dur: 1, notes: "C5", velocity: 0.84 },
    ],
    lh: [
      { beat: 0, dur: 1, notes: "D2", velocity: 0.85 },
      { beat: 1, dur: 1, notes: "A2", velocity: 0.74 },
      { beat: 2, dur: 1, notes: "F3", velocity: 0.76 },
      { beat: 3, dur: 1, notes: "D3", velocity: 0.7 },
    ],
  },
  // Ô 8 (G) — có nốt hoa mỹ D5 -> E5 ở phách 1
  {
    rh: [
      { beat: 0, dur: 0.14, notes: "D5", velocity: 0.75 },
      { beat: 0.14, dur: 0.86, notes: "E5", velocity: 0.92 },
      { beat: 1, dur: 1, notes: "C5", velocity: 0.84 },
      { beat: 2, dur: 2, notes: "D5", velocity: 0.88 },
    ],
    lh: [
      { beat: 0, dur: 1, notes: "G3", velocity: 0.8 },
      { beat: 1, dur: 1, notes: "D3", velocity: 0.74 },
      { beat: 2, dur: 1, notes: "B2", velocity: 0.72 },
      { beat: 3, dur: 1, notes: "G2", velocity: 0.78 },
    ],
  },
  // Ô 9 (C)
  {
    rh: [
      { beat: 0, dur: 2, notes: "E5", velocity: 0.9 },
      { beat: 2, dur: 1, notes: "G5", velocity: 0.92 },
      { beat: 3, dur: 1, notes: "E5", velocity: 0.86 },
    ],
    lh: lh112("C3", "G3", "C4"),
  },
  // Ô 10 (G)
  {
    rh: [
      { beat: 0, dur: 3, notes: "D5", velocity: 0.9 },
      { beat: 3, dur: 0.5, notes: "E5", velocity: 0.86 },
      { beat: 3.5, dur: 0.5, notes: "D5", velocity: 0.82 },
    ],
    lh: lh112("G2", "D3", "B3"),
  },
  // Ô 11 (Am)
  {
    rh: [
      { beat: 0, dur: 1, notes: "C5", velocity: 0.88 },
      { beat: 1, dur: 0.5, notes: "C5", velocity: 0.82 },
      { beat: 1.5, dur: 0.5, notes: "D5", velocity: 0.86 },
      { beat: 2, dur: 1, notes: "E5", velocity: 0.9 },
      { beat: 3, dur: 1, notes: "A5", velocity: 0.95 },
    ],
    lh: lh112("A2", "E3", "A3"),
  },
  // Ô 12 (Em)
  {
    rh: [{ beat: 0, dur: 4, notes: "G5", velocity: 0.92 }],
    lh: lh112("E2", "B2", ["E3", "G3"]),
  },
  // Ô 13 (F)
  {
    rh: [
      { beat: 0, dur: 1, notes: "A5", velocity: 0.95 },
      { beat: 1, dur: 1, notes: "C5", velocity: 0.84 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.84 },
      { beat: 3, dur: 0.5, notes: "C5", velocity: 0.84 },
      { beat: 3.5, dur: 0.5, notes: "A5", velocity: 0.94 },
    ],
    lh: [{ beat: 0, dur: 4, notes: ["F2", "C3", "F3"], velocity: 0.78 }],
  },
  // Ô 14 (C)
  {
    rh: [
      { beat: 0, dur: 1, notes: "G5", velocity: 0.92 },
      { beat: 1, dur: 1, notes: "A5", velocity: 0.95 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.84 },
      { beat: 3, dur: 0.5, notes: "A4", velocity: 0.82 },
      { beat: 3.5, dur: 0.5, notes: "C5", velocity: 0.86 },
    ],
    lh: [{ beat: 0, dur: 4, notes: ["C2", "G2", "C3"], velocity: 0.78 }],
  },
  // Ô 15 (F -> G)
  {
    rh: [
      { beat: 0, dur: 1, notes: "F5", velocity: 0.92 },
      { beat: 1, dur: 1, notes: "E5", velocity: 0.88 },
      { beat: 2, dur: 1, notes: "D5", velocity: 0.86 },
      { beat: 3, dur: 1, notes: "G4", velocity: 0.84 },
    ],
    lh: [
      {
        beat: 0,
        dur: 2,
        notes: ["F2", "C3", "F3"],
        staccato: true,
        velocity: 0.82,
      },
      {
        beat: 2,
        dur: 2,
        notes: ["G2", "D3", "G3"],
        staccato: true,
        velocity: 0.84,
      },
    ],
  },
  // Ô 16 (C — chốt 3 phách staccato + nghỉ phách 4)
  {
    rh: [
      {
        beat: 0,
        dur: 1,
        notes: ["G4", "C5", "E5"],
        staccato: true,
        velocity: 0.92,
      },
      {
        beat: 1,
        dur: 1,
        notes: ["G4", "C5", "E5"],
        staccato: true,
        velocity: 0.92,
      },
      { beat: 2, dur: 1, notes: ["G4", "C5", "E5"], velocity: 0.9 },
    ],
    lh: [
      {
        beat: 0,
        dur: 1,
        notes: ["C2", "E2", "C3"],
        staccato: true,
        velocity: 0.85,
      },
      {
        beat: 1,
        dur: 1,
        notes: ["C2", "E2", "C3"],
        staccato: true,
        velocity: 0.85,
      },
      {
        beat: 2,
        dur: 1,
        notes: ["C2", "E2", "C3"],
        staccato: true,
        velocity: 0.85,
      },
    ],
  },
];

// ============================================================================
// CHORUS (Ô 19–34) — Late Game dùng cả `rh` + `lh`
// ============================================================================
const CHORUS_MEASURES: MeasureData[] = [
  // Ô 19 (C)
  {
    rh: [
      { beat: 0, dur: 1, notes: "G4", velocity: 0.86 },
      { beat: 1, dur: 1, notes: "G5", velocity: 0.95 },
      { beat: 2, dur: 1, notes: "G5", velocity: 0.95 },
      { beat: 3, dur: 0.5, notes: "E5", velocity: 0.88 },
      { beat: 3.5, dur: 0.5, notes: "F5", velocity: 0.9 },
    ],
    lh: arp8(["C3", "E3", "G3", "C4", "E4", "C4", "G3", "E3"]),
  },
  // Ô 20 (G)
  {
    rh: [
      { beat: 0, dur: 1, notes: "G5", velocity: 0.95 },
      { beat: 1, dur: 1, notes: "D5", velocity: 0.86 },
      { beat: 2, dur: 1, notes: "D5", velocity: 0.86 },
      { beat: 3, dur: 0.5, notes: "E5", velocity: 0.88 },
      { beat: 3.5, dur: 0.5, notes: "D5", velocity: 0.86 },
    ],
    lh: arp8(["G2", "B2", "D3", "G3", "B3", "G3", "D3", "B2"]),
  },
  // Ô 21 (Am)
  {
    rh: [
      { beat: 0, dur: 1, notes: "C5", velocity: 0.88 },
      { beat: 1, dur: 0.5, notes: "C5", velocity: 0.84 },
      { beat: 1.5, dur: 0.5, notes: "D5", velocity: 0.86 },
      { beat: 2, dur: 1, notes: "E5", velocity: 0.9 },
      { beat: 3, dur: 1, notes: "A5", velocity: 0.96 },
    ],
    lh: arp8(["A2", "C3", "E3", "A3", "C4", "A3", "E3", "C3"]),
  },
  // Ô 22 (Em)
  {
    rh: [{ beat: 0, dur: 4, notes: "G5", velocity: 0.94 }],
    lh: arp8(["E2", "G2", "B2", "E3", "G3", "E3", "B2", "G2"]),
  },
  // Ô 23 (F)
  {
    rh: [
      { beat: 0, dur: 1, notes: "A5", velocity: 0.96 },
      { beat: 1, dur: 1, notes: "C5", velocity: 0.86 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.86 },
      { beat: 3, dur: 0.5, notes: "C5", velocity: 0.86 },
      { beat: 3.5, dur: 0.5, notes: "A5", velocity: 0.95 },
    ],
    lh: arp8(["F2", "A2", "C3", "F3", "A3", "F3", "C3", "A2"]),
  },
  // Ô 24 (C)
  {
    rh: [
      { beat: 0, dur: 1, notes: "G5", velocity: 0.94 },
      { beat: 1, dur: 1, notes: "A5", velocity: 0.96 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.86 },
      { beat: 3, dur: 0.5, notes: "A4", velocity: 0.84 },
      { beat: 3.5, dur: 0.5, notes: "C5", velocity: 0.88 },
    ],
    lh: arp8(["C3", "E3", "G3", "C4", "E4", "C4", "G3", "E3"]),
  },
  // Ô 25 (F)
  {
    rh: [
      { beat: 0, dur: 1, notes: "F5", velocity: 0.92 },
      { beat: 1, dur: 1, notes: "E5", velocity: 0.9 },
      { beat: 2, dur: 1, notes: "D5", velocity: 0.88 },
      { beat: 3, dur: 1, notes: "C5", velocity: 0.86 },
    ],
    lh: arp8(["F2", "A2", "C3", "F3", "A3", "F3", "C3", "A2"]),
  },
  // Ô 26 (G)
  {
    rh: [
      { beat: 0, dur: 1, notes: "E5", velocity: 0.92 },
      { beat: 1, dur: 1, notes: "E5", velocity: 0.92 },
      { beat: 2, dur: 2, notes: "D5", velocity: 0.9 },
    ],
    lh: arp8(["G2", "B2", "D3", "G3", "B3", "G3", "D3", "B2"]),
  },
  // Ô 27 (C)
  {
    rh: [
      { beat: 0, dur: 1, notes: "G4", velocity: 0.86 },
      { beat: 1, dur: 1, notes: "G5", velocity: 0.95 },
      { beat: 2, dur: 1, notes: "G5", velocity: 0.95 },
      { beat: 3, dur: 0.5, notes: "E5", velocity: 0.88 },
      { beat: 3.5, dur: 0.5, notes: "F5", velocity: 0.9 },
    ],
    lh: arp8(["C3", "E3", "G3", "C4", "E4", "C4", "G3", "E3"]),
  },
  // Ô 28 (G)
  {
    rh: [
      { beat: 0, dur: 1, notes: "G5", velocity: 0.95 },
      { beat: 1, dur: 1, notes: "D5", velocity: 0.86 },
      { beat: 2, dur: 1, notes: "D5", velocity: 0.86 },
      { beat: 3, dur: 0.5, notes: "E5", velocity: 0.88 },
      { beat: 3.5, dur: 0.5, notes: "D5", velocity: 0.86 },
    ],
    lh: arp8(["G2", "B2", "D3", "G3", "B3", "G3", "D3", "B2"]),
  },
  // Ô 29 (Am — câu luyến 8 nốt móc đơn)
  {
    rh: [
      { beat: 0, dur: 0.5, notes: "C5", velocity: 0.88 },
      { beat: 0.5, dur: 0.5, notes: "B4", velocity: 0.84 },
      { beat: 1, dur: 0.5, notes: "C5", velocity: 0.86 },
      { beat: 1.5, dur: 0.5, notes: "D5", velocity: 0.88 },
      { beat: 2, dur: 0.5, notes: "E5", velocity: 0.92 },
      { beat: 2.5, dur: 0.5, notes: "C5", velocity: 0.86 },
      { beat: 3, dur: 0.5, notes: "E5", velocity: 0.92 },
      { beat: 3.5, dur: 0.5, notes: "A5", velocity: 0.96 },
    ],
    lh: arp8(["A2", "C3", "E3", "A3", "C4", "A3", "E3", "C3"]),
  },
  // Ô 30 (Em)
  {
    rh: [{ beat: 0, dur: 4, notes: "G5", velocity: 0.94 }],
    lh: arp8(["E2", "G2", "B2", "E3", "G3", "E3", "B2", "G2"]),
  },
  // Ô 31 (F — đảo phách A5)
  {
    rh: [
      { beat: 0, dur: 0.5, notes: "A5", velocity: 0.94 },
      { beat: 0.5, dur: 1, notes: "A5", velocity: 0.96 },
      { beat: 1.5, dur: 0.5, notes: "C5", velocity: 0.84 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.86 },
      { beat: 3, dur: 0.5, notes: "C5", velocity: 0.86 },
      { beat: 3.5, dur: 0.5, notes: "A5", velocity: 0.96 },
    ],
    lh: arp8(["F2", "A2", "C3", "F3", "A3", "F3", "C3", "A2"]),
  },
  // Ô 32 (C)
  {
    rh: [
      { beat: 0, dur: 1, notes: "G5", velocity: 0.94 },
      { beat: 1, dur: 1, notes: "A5", velocity: 0.96 },
      { beat: 2, dur: 1, notes: "C5", velocity: 0.86 },
      { beat: 3, dur: 0.5, notes: "A4", velocity: 0.84 },
      { beat: 3.5, dur: 0.5, notes: "C5", velocity: 0.88 },
    ],
    lh: arp8(["C3", "E3", "G3", "C4", "E4", "C4", "G3", "E3"]),
  },
  // Ô 33 (F -> G)
  {
    rh: [
      { beat: 0, dur: 1, notes: "F5", velocity: 0.94 },
      { beat: 1, dur: 1, notes: "E5", velocity: 0.9 },
      { beat: 2, dur: 1, notes: "D5", velocity: 0.88 },
      { beat: 3, dur: 1, notes: "G4", velocity: 0.86 },
    ],
    lh: arp8(["F2", "A2", "C3", "F3", "B3", "G3", "D3", "G2"]),
  },
  // Ô 34 (C — chốt 3 phách + nghịch phách tay trái + chạy bass dẫn vòng lặp về Ô 19)
  {
    rh: [
      {
        beat: 0,
        dur: 1,
        notes: ["G4", "C5", "E5"],
        staccato: true,
        velocity: 0.94,
      },
      {
        beat: 1,
        dur: 1,
        notes: ["G4", "C5", "E5"],
        staccato: true,
        velocity: 0.94,
      },
      { beat: 2, dur: 1, notes: ["G4", "C5", "E5"], velocity: 0.92 },
    ],
    lh: [
      {
        beat: 0.5,
        dur: 0.5,
        notes: ["C2", "E2", "C3"],
        staccato: true,
        velocity: 0.86,
      },
      {
        beat: 1.5,
        dur: 0.5,
        notes: ["C2", "E2", "C3"],
        staccato: true,
        velocity: 0.86,
      },
      { beat: 2.5, dur: 0.5, notes: "C2", velocity: 0.84 },
      { beat: 3, dur: 0.5, notes: "E2", velocity: 0.84 },
      { beat: 3.5, dur: 0.5, notes: "G2", velocity: 0.88 },
    ],
  },
];

export const TET_ZODIAC_TRACK: AdaptiveBgmTrack = {
  id: "tet_zodiac",
  title: "Ngày Xuân Long Phụng Sum Vầy (Chiptune Piano)",
  beatsPerBar: 4,
  tempoByPhase: {
    early: 180,
    mid: 180,
    late: 180,
  },
  verse: VERSE_MEASURES,
  chorus: CHORUS_MEASURES,
};
