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
  boardBorder: string;
  panelBg: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  p1Color: string;
  p2Color: string;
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
}
