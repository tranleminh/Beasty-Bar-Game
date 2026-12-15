import type { AnimalRoleId, NpcRoleId } from "@game/shared";

export const AVAILABLE_THEMES = ["placeholder", "tet_zodiac"] as const;
export type ThemeId = (typeof AVAILABLE_THEMES)[number];

export const VFX_IDS = [
  "firecracker",
  "dust_spark",
  "blocked",
  "mask",
] as const;
export type VfxId = (typeof VFX_IDS)[number];

export interface ThemePalette {
  boardBg: string;
  stageBg?: string;
  stageBgMid?: string;
  stageBgBottom?: string;
  panelBg: string;
  cardBg?: string;
  modalPaperBg?: string;
  surfaceMuted?: string;
  boardBorder: string;
  accent: string;
  accentText?: string;
  textPrimary: string;
  textMuted: string;
  inkDark?: string;
  inkMuted?: string;
  headerBg?: string;
  headerText?: string;
  danger?: string;
  success?: string;
  info?: string;
  isLight?: boolean;
  p1Color: string;
  p2Color: string;
  teamColors?: {
    p1: string;
    p2: string;
    p3?: string;
    p4?: string;
  };
}

export interface ThemeZones {
  gate: string;
  queue: string;
  banished: string;
}

export interface AnimalThemeMeta {
  name: string;
  shortLabel: string;
  abilitySummary: string;
  color: string;
  spriteFile?: string;
}

export interface NpcThemeMeta {
  name: string;
  shortLabel: string;
  roleDescription: string;
  color: string;
  spriteFile?: string;
}

export interface VfxThemeMeta {
  name: string;
  description: string;
  color: string;
  spriteFile?: string;
}

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  subtitle: string;
  spriteMode: "placeholder" | "spritesheet";
  frameSize: number;
  frameWidth?: number; // Dành cho nâng cấp sprite chữ nhật (Early Access)
  frameHeight?: number; // Dành cho nâng cấp sprite chữ nhật (Early Access)
  palette: ThemePalette;
  zones: ThemeZones;
  animals: Record<AnimalRoleId, AnimalThemeMeta>;
  npcs: Record<NpcRoleId, NpcThemeMeta>;
  vfx?: Record<VfxId, VfxThemeMeta>;
  boardAssets?: BoardAssetsConfig;
  audio?: ThemeAudioConfig;
}

export interface BoardAssetsConfig {
  gate?: string;
  queuePath?: string;
  banished?: string;
  cardBack?: string;
}

export const SFX_IDS = [
  "card_play",
  "jump",
  "impact",
  "firecracker",
  "rooster_banish",
  "kick_thunder",
  "enter_gate",
  "victory",
] as const;
export type SfxId = (typeof SFX_IDS)[number];

export interface SfxThemeMeta {
  name: string;
  description: string;
  file?: string;
}

export interface ThemeAudioConfig {
  sfx: Record<SfxId, SfxThemeMeta>;
  bgm?: string; // Chừa sẵn cho nhạc nền ở giai đoạn Early Access
}
