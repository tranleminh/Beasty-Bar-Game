import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(clientRoot, "..");

const SEMITONE_MAP = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const DRUM_INSTRUMENT_MAP = {
  "P1-I36": "kick",
  "P1-I37": "kick",
  "P1-I39": "snare",
  "P1-I43": "hihat",
  "P1-I46": "tomLow",
  "P1-I48": "tomMid",
  "P1-I49": "tomHigh",
  "P1-I50": "crash1",
  "P1-I58": "crash2",
};

function resolveInputPath() {
  const argPath = process.argv[2];
  const candidates = argPath
    ? [path.resolve(process.cwd(), argPath)]
    : [
        path.join(clientRoot, "scripts", "sheets", "doan-xuan-ca.musicxml"),
        path.join(clientRoot, "scripts", "sheets", "doan-xuan-ca..musicxml"),
        path.join(repoRoot, "scripts", "sheets", "doan-xuan-ca.musicxml"),
        path.join(repoRoot, "scripts", "sheets", "doan-xuan-ca..musicxml"),
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Khong tim thay file MusicXML. Da kiem tra:\n${candidates.join("\n")}`,
  );
}

function getTagText(xml, tagName) {
  const re = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`);
  const match = re.exec(xml);
  return match ? match[1].trim() : null;
}

function extractPartXml(xml, partId) {
  const re = new RegExp(
    `<part\\s+id="${partId}"[^>]*>([\\s\\S]*?)<\\/part>`,
  );
  const match = re.exec(xml);
  if (!match) {
    throw new Error(`Khong tim thay <part id="${partId}"> trong file MusicXML.`);
  }
  return match[1];
}

function parsePartMeasures(partXml, partId) {
  const measures = new Map();
  const measureRe = /<measure\s+number="(\d+)"[^>]*>([\s\S]*?)<\/measure>/g;
  let divisions = 4;
  let mMatch;

  while ((mMatch = measureRe.exec(partXml)) !== null) {
    const measureNumber = Number(mMatch[1]);
    const body = mMatch[2];

    const divStr = getTagText(body, "divisions");
    if (divStr) {
      const parsedDiv = Number(divStr);
      if (Number.isFinite(parsedDiv) && parsedDiv > 0) {
        divisions = parsedDiv;
      }
    }

    const rh = [];
    const lh = [];
    const drums = [];
    const seenDrumHits = new Set();

    let cursor = 0;
    let lastNoteStart = 0;

    const eventRe =
      /<(note|backup|forward)(?:\s+[^>]*)?>([\s\S]*?)<\/\1>/g;
    let eMatch;

    while ((eMatch = eventRe.exec(body)) !== null) {
      const tag = eMatch[1];
      const inner = eMatch[2];

      if (tag === "backup") {
        const dur = Number(getTagText(inner, "duration") ?? 0);
        cursor = Math.max(0, cursor - dur);
        continue;
      }

      if (tag === "forward") {
        const dur = Number(getTagText(inner, "duration") ?? 0);
        cursor += dur;
        continue;
      }

      // tag === "note"
      const isChord = /<chord\s*\/>/.test(inner);
      const durTicks = Number(getTagText(inner, "duration") ?? 0);
      const startTicks = isChord ? lastNoteStart : cursor;

      if (!isChord) {
        lastNoteStart = startTicks;
        cursor += durTicks;
      }

      const isRest = /<rest(?:\s+[^>]*)?\s*\/>/.test(inner);
      if (isRest) continue;

      const stepRatio = 4 / divisions;
      const step = Math.round(startTicks * stepRatio);
      const durationSteps = Math.max(1, Math.round(durTicks * stepRatio));

      if (partId === "P2") {
        const pitchXml = getTagText(inner, "pitch");
        if (!pitchXml) continue;

        const pitchStep = getTagText(pitchXml, "step");
        const octave = Number(getTagText(pitchXml, "octave"));
        const alter = Number(getTagText(pitchXml, "alter") ?? 0);
        if (!pitchStep || !Number.isFinite(octave)) continue;

        const semitone = SEMITONE_MAP[pitchStep];
        const midi = (octave + 1) * 12 + semitone + alter;
        const staff = Number(getTagText(inner, "staff") ?? 1);
        const arpeggiate = /<arpeggiate(?:\s+[^>]*)?\s*\/>/.test(inner);

        const noteObj = arpeggiate
          ? { step, midi, durationSteps, arpeggiate: true }
          : { step, midi, durationSteps };

        if (staff === 2) {
          lh.push(noteObj);
        } else {
          rh.push(noteObj);
        }
      } else if (partId === "P1") {
        const instMatch = /<instrument\s+id="([^"]+)"\s*\/>/.exec(inner);
        if (!instMatch) continue;
        const instId = instMatch[1];
        const drum = DRUM_INSTRUMENT_MAP[instId];
        if (!drum) {
          console.warn(
            `[parse-musicxml] Bo qua instrument chua map o o ${measureNumber}: ${instId}`,
          );
          continue;
        }
        const dedupKey = `${step}:${drum}`;
        if (!seenDrumHits.has(dedupKey)) {
          seenDrumHits.add(dedupKey);
          drums.push({ step, drum });
        }
      }
    }

    rh.sort((a, b) => a.step - b.step || a.midi - b.midi);
    lh.sort((a, b) => a.step - b.step || a.midi - b.midi);
    drums.sort((a, b) => a.step - b.step || a.drum.localeCompare(b.drum));

    measures.set(measureNumber, { measureNumber, rh, lh, drums });
  }

  return measures;
}

function main() {
  const inputPath = resolveInputPath();
  const outputPath = path.join(
    clientRoot,
    "src",
    "audio",
    "tracks",
    "doanXuanCa.ts",
  );

  const xml = fs.readFileSync(inputPath, "utf8");
  const p1Measures = parsePartMeasures(extractPartXml(xml, "P1"), "P1");
  const p2Measures = parsePartMeasures(extractPartXml(xml, "P2"), "P2");

  const earlyBars = [];
  for (let m = 1; m <= 24; m++) {
    const p2 = p2Measures.get(m);
    if (!p2) {
      throw new Error(`Thieu o nhip P2 so ${m} cho earlyBars`);
    }
    earlyBars.push({
      measure: m,
      rh: p2.rh,
      lh: p2.lh,
    });
  }

  // Bo hoan toan o 25 va cac o 50-55; lay dung o 26 -> 49
  const midLateBars = [];
  for (let m = 26; m <= 49; m++) {
    const p2 = p2Measures.get(m);
    const p1 = p1Measures.get(m);
    if (!p2 || !p1) {
      throw new Error(`Thieu o nhip so ${m} cho midLateBars`);
    }
    midLateBars.push({
      measure: m,
      rh: p2.rh,
      lh: p2.lh,
      drums: p1.drums,
    });
  }

  const tsContent = `// Auto-generated by client/scripts/parse-musicxml.mjs from ${path.basename(inputPath)}
// Khong sua tay mang du lieu nhip; chinh DEFAULT_BPM tai day neu can doi tempo mac dinh.

export const DEFAULT_BPM = 110;

export type DrumKind =
  | "kick"
  | "snare"
  | "hihat"
  | "tomLow"
  | "tomMid"
  | "tomHigh"
  | "crash1"
  | "crash2";

export interface DoanXuanCaNote {
  step: number;
  midi: number;
  durationSteps: number;
  arpeggiate?: true;
}

export interface DrumHit {
  step: number;
  drum: DrumKind;
}

export interface EarlyMeasureData {
  measure: number;
  rh: DoanXuanCaNote[];
  lh: DoanXuanCaNote[];
}

export interface MidLateMeasureData {
  measure: number;
  rh: DoanXuanCaNote[];
  lh: DoanXuanCaNote[];
  drums: DrumHit[];
}

export const earlyBars: EarlyMeasureData[] = ${JSON.stringify(earlyBars, null, 2)};

export const midLateBars: MidLateMeasureData[] = ${JSON.stringify(midLateBars, null, 2)};
`;

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, tsContent, "utf8");

  const earlyRhCount = earlyBars.reduce((sum, b) => sum + b.rh.length, 0);
  const earlyLhCount = earlyBars.reduce((sum, b) => sum + b.lh.length, 0);
  const midLateRhCount = midLateBars.reduce((sum, b) => sum + b.rh.length, 0);
  const midLateLhCount = midLateBars.reduce((sum, b) => sum + b.lh.length, 0);
  const midLateDrumCount = midLateBars.reduce(
    (sum, b) => sum + b.drums.length,
    0,
  );
  const arpCount = earlyBars.reduce(
    (sum, b) =>
      sum +
      b.rh.filter((n) => n.arpeggiate).length +
      b.lh.filter((n) => n.arpeggiate).length,
    0,
  );

  console.log(`[parse-musicxml] Input: ${inputPath}`);
  console.log(`[parse-musicxml] Output: ${outputPath}`);
  console.log(
    `[parse-musicxml] So o nhip: earlyBars=${earlyBars.length} (1->24), midLateBars=${midLateBars.length} (26->49) [Tong=${earlyBars.length + midLateBars.length}]`,
  );
  console.log(
    `[parse-musicxml] Early notes: rh=${earlyRhCount}, lh=${earlyLhCount}, arpeggiateNotes=${arpCount}`,
  );
  console.log(
    `[parse-musicxml] Mid/Late notes: rh=${midLateRhCount}, lh=${midLateLhCount}, drums=${midLateDrumCount}`,
  );
  console.log(
    `[parse-musicxml] Tong cong: rh=${earlyRhCount + midLateRhCount}, lh=${earlyLhCount + midLateLhCount}, drums=${midLateDrumCount}`,
  );
}

main();
