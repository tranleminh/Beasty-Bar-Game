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

export interface RoleDisplayText {
  /** Tên đầy đủ trên thẻ bài & Bí Kíp (VD: "Thìn (Rồng)") */
  name: string;
  /** Tên ngắn hiển thị dưới ô hàng chờ (VD: "THÌN") */
  shortName: string;
  /** Tên kỹ năng riêng của nhân vật (có thể để rỗng nếu theme chưa đặt) */
  abilityName: string;
  /** Tóm tắt 1 dòng khi rê chuột / thanh gợi ý (chỉ chứa mô tả, không lặp tên chiêu) */
  shortDesc: string;
  /** Mô tả chi tiết trong Bí Kíp (?) & Popup thẻ bài (chỉ chứa mô tả) */
  detailDesc: string;
}

export interface ThemeStrings {
  meta: {
    gameTitle: string;
    gameSubtitle: string;
    lobbyTagline: string;
  };
  zones: {
    queueTitle: string;
    gateTitle: string;
    gateRuleHint: string;
    banishedTitle: string;
    banishedRuleHint: string;
    slotEnterLabel: string;
    slotKickLabel: string;
    slotNeutralLabel: string;
    slotEmptyLabel: string;
    stageHint: string;
    unitSingular: string;
  };
  npcs: {
    banishName: string;
    gateLeftName: string;
    gateRightName: string;
  };
  stages: {
    midEyebrow: string;
    midTitle: string;
    midSubtitle: string;
    lateEyebrow: string;
    lateTitle: string;
    lateSubtitle: string;
  };
  events: {
    cardPlayed: string;
    abilityTriggered: string;
    enterGate: string;
    kick: string;
    queueSlide: string;
    swap: string;
    advance: string;
    pushBack: string;
    banishCard: string;
    apexClash: string;
    reverseQueue: string;
    sortQueue: string;
    copyAbility: string;
    blocked: string;
    gameOver: string;
  };
  ui: {
    cheatsheetTitle: string;
    timingInstant: string;
    timingRecurring: string;
    requiresTargetTag: string;
    abilityFormat: string;
    gameOverEnteredLabel: string;
    gameOverTitleWin: string;
    gameOverTitleDraw: string;
  };
  roles: Record<AnimalRoleId, RoleDisplayText>;
}

/** Cho phép file theme.json / strings.json chỉ ghi đè một phần mà không cần đủ 100% key */
export type PartialThemeStrings = {
  meta?: Partial<ThemeStrings["meta"]>;
  zones?: Partial<ThemeStrings["zones"]>;
  npcs?: Partial<ThemeStrings["npcs"]>;
  stages?: Partial<ThemeStrings["stages"]>;
  events?: Partial<ThemeStrings["events"]>;
  ui?: Partial<ThemeStrings["ui"]>;
  roles?: Partial<Record<AnimalRoleId, Partial<RoleDisplayText>>>;
};

export interface ThemeConfig {
  id: ThemeId;
  name: string;
  subtitle: string;
  spriteMode: "placeholder" | "spritesheet";
  frameSize: number;
  frameWidth?: number; // Dành cho nâng cấp sprite chữ nhật (Early Access)
  frameHeight?: number; // Dành cho nâng cấp sprite chữ nhật (Early Access)
  stringsFile?: string;
  strings?: PartialThemeStrings;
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
