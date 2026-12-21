import type { PlayerId } from "@game/shared";

export interface PlayerColorTheme {
  id: PlayerId;
  shortLabel: string;
  colorName: string;
  /** Màu viền khung sprite / khung đến lượt */
  border: string;
  /** Màu nền nhãn nhỏ (badge P1..P4) */
  badgeBg: string;
  /** Màu chữ trên badge */
  badgeText: string;
  /** Nền mờ nhẹ cho thẻ đối thủ / thẻ tổng kết */
  softBg: string;
  /** Màu chữ tên phe nổi bật trên nền tối */
  accentText: string;
}

export const PLAYER_COLORS: Record<PlayerId, PlayerColorTheme> = {
  p1: {
    id: "p1",
    shortLabel: "P1",
    colorName: "Đỏ son",
    border: "#E14D55",
    badgeBg: "#C8232C",
    badgeText: "#FFF5F7",
    softBg: "rgba(200, 35, 44, 0.2)",
    accentText: "#FDA4AF",
  },
  p2: {
    id: "p2",
    shortLabel: "P2",
    colorName: "Xanh ngọc",
    border: "#2FB38F",
    badgeBg: "#148F6E",
    badgeText: "#ECFDF5",
    softBg: "rgba(20, 143, 110, 0.2)",
    accentText: "#6EE7B7",
  },
  p3: {
    id: "p3",
    shortLabel: "P3",
    colorName: "Cam hổ phách",
    border: "#F59E0B",
    badgeBg: "#D97706",
    badgeText: "#1C0F06",
    softBg: "rgba(217, 119, 6, 0.2)",
    accentText: "#FDE68A",
  },
  p4: {
    id: "p4",
    shortLabel: "P4",
    colorName: "Tím hoàng gia",
    border: "#A78BFA",
    badgeBg: "#7E3AF2",
    badgeText: "#FAF5FF",
    softBg: "rgba(126, 58, 242, 0.22)",
    accentText: "#DDD6FE",
  },
};

export function getPlayerColor(playerId: PlayerId): PlayerColorTheme {
  return PLAYER_COLORS[playerId] ?? PLAYER_COLORS.p1;
}
