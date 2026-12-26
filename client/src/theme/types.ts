import type { AnimalRoleId, NpcRoleId } from "@game/shared";

export const AVAILABLE_THEMES = ["placeholder", "tet_zodiac"] as const;
export type ThemeId = (typeof AVAILABLE_THEMES)[number];

export const VFX_IDS = [
  "firecracker",
  "dust_spark",
  "blocked",
  "mask",
  "crow_hit",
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

export type SpriteVariant = "legacy-square" | "portrait-32bit";

export type CardArtMode = "full-baked" | "art-only";

export interface ResolvedCardArt {
  url: string | null;
  mode: CardArtMode;
}

export type SpriteAnimClip =
  | "idle"
  | "move"
  | "dash"
  | "flee"
  | "skill"
  | "roar_front"
  | "roar_rear"
  | "blocked"
  | "block"
  | "jump"
  | "copy"
  | "crow";

export const SPRITE_ANIM_CLIPS: readonly SpriteAnimClip[] = [
  "idle",
  "move",
  "dash",
  "flee",
  "skill",
  "roar_front",
  "roar_rear",
  "blocked",
  "block",
  "jump",
  "copy",
  "crow",
] as const;

export interface SpriteClipMeta {
  /** Tên file riêng trong thư mục role (mặc định "{clip}.webp") */
  file?: string;
  frames: number;
  fps?: number;
  loop?: boolean;
  flipX?: boolean;
  /** Kích thước khung riêng cho clip này (VD dash ngang 300x240); fallback về meta.frameWidth/frameHeight */
  frameWidth?: number;
  frameHeight?: number;
}

export interface ResolvedSpriteClip {
  requestedClip: SpriteAnimClip;
  /** null nếu loài chưa có clip 32-bit nào (fallback về legacy-square / placeholder) */
  resolvedClip: SpriteAnimClip | null;
  url: string | null;
  fallbackUrl: string | null;
  isPlayerColored: boolean;
  variant: SpriteVariant;
  frames: number;
  fps: number;
  loop: boolean;
  flipX: boolean;
  frameWidth: number;
  frameHeight: number;
  /** Kích thước khung gốc của nhân vật (thường 180x240) để giữ ô hàng chờ cố định khi clip rộng hơn */
  baseFrameWidth: number;
  baseFrameHeight: number;
  scaleAdjust: number;
}

export interface ResolvedSpriteAsset {
  /** URL ưu tiên (sprite theo màu phe nếu có trong spriteArtRoles & truyền ownerId) */
  url: string | null;
  /** URL fallback mặc định (spriteFile cũ) */
  fallbackUrl: string | null;
  /** true khi đang dùng bộ ảnh đổi màu trang phục theo phe p1..p4 */
  isPlayerColored: boolean;
  variant: SpriteVariant;
  frameWidth: number;
  frameHeight: number;
  idleFrames: number;
  actionFrames: number;
  fps: number;
  scaleAdjust: number;
}

export interface AnimalHeadAnchor {
  /** Tọa độ ngang tâm đầu theo % khung slot (mặc định 50) */
  xPct?: number;
  /** Tọa độ dọc tâm đầu theo % khung slot (mặc định 22) */
  yPct?: number;
}

export interface AnimalThemeMeta {
  name: string;
  shortLabel: string;
  abilitySummary: string;
  color: string;
  /** Neo tọa độ tâm đầu khi đứng yên (`idle`, hướng gốc quay PHẢI) */
  headAnchor?: AnimalHeadAnchor;
  /** Neo tọa độ tâm đầu khi chạy trốn (`flee`, hướng gốc quay PHẢI) */
  fleeHeadAnchor?: AnimalHeadAnchor;
  /** Spritesheet 4 frame dùng trên hàng chờ */
  spriteFile?: string;
  /** Chân dung cận mặt riêng cho HandCard & Modal (VD: "avatars/12_apex.webp", tối đa 160x160px) */
  avatarFile?: string;
  /** Biến thể hiển thị sprite: vuông cũ 4 frame hoặc chữ nhật đứng 32-bit 3:4 */
  spriteVariant?: SpriteVariant;
  frameWidth?: number;
  frameHeight?: number;
  idleFrames?: number;
  actionFrames?: number;
  fps?: number;
  /** Hệ số tinh chỉnh nhanh tỷ lệ chiều cao/bề rộng trên hàng chờ (mặc định 1) */
  scaleAdjust?: number;
  /** Mẫu đường dẫn clip riêng cho loài này (ưu tiên hơn ThemeConfig.clipArtPattern) */
  clipArtPattern?: string;
  /** Khai báo từng animation clip 32-bit (idle, move, dash, flee, roar_front, ...) */
  clips?: Partial<Record<SpriteAnimClip, SpriteClipMeta>>;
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
  /** Số frame ngang trong spritesheet VFX (mặc định 4 cho VFX legacy) */
  frames?: number;
  /** Kích thước khung gốc 1 frame (để giữ nguyên tỷ lệ chữ nhật, không ép vuông) */
  frameWidth?: number;
  frameHeight?: number;
  /** FPS mặc định khi phát vòng lặp */
  fps?: number;
  /** true = phủ chính giữa thân/đầu mục tiêu thay vì neo đáy chân */
  centered?: boolean;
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
  /** Mẫu đường dẫn ảnh Full Card theo phe & loài (VD: "cards/{playerId}/{roleId}.webp") */
  cardArtPattern?: string;
  /** Danh sách số sức mạnh (1..12) đã có đủ bộ ảnh Full Card p1..p4 (tránh 404 hàng loạt) */
  cardArtRoles?: number[];
  /** Chế độ hiển thị ảnh lá bài pre-baked: full-baked (đã in sẵn khung/số/chữ) hoặc art-only (chỉ tranh nền) */
  cardArtMode?: CardArtMode;
  /** Mẫu đường dẫn sprite 32-bit theo phe & loài (VD: "sprites/{playerId}/{roleId}.webp") */
  spriteArtPattern?: string;
  /** Danh sách số sức mạnh (1..12) đã có đủ bộ sprite đổi màu p1..p4 (mặc định [] để tránh 404) */
  spriteArtRoles?: number[];
  /** Mẫu đường dẫn mặc định cho từng animation clip 32-bit (VD: "sprites/{playerId}/{roleId}/{clip}.webp") */
  clipArtPattern?: string;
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
  /** Ảnh khung thẻ hoa văn dùng chung phủ lên HandCard (VD: "ui/card-frame.webp") */
  cardFrameFile?: string;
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
  "dragon_roar_front",
  "dragon_roar_rear",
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
