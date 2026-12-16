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
    border: "#FB7185",
    badgeBg: "#E11D48",
    badgeText: "#FFF5F7",
    softBg: "rgba(225, 29, 72, 0.16)",
    accentText: "#FDA4AF",
  },
  p2: {
    id: "p2",
    shortLabel: "P2",
    colorName: "Xanh ngọc",
    border: "#34D399",
    badgeBg: "#059669",
    badgeText: "#ECFDF5",
    softBg: "rgba(5, 150, 105, 0.16)",
    accentText: "#6EE7B7",
  },
  p3: {
    id: "p3",
    shortLabel: "P3",
    colorName: "Vàng cam",
    border: "#FBBF24",
    badgeBg: "#F59E0B",
    badgeText: "#1C0F06",
    softBg: "rgba(245, 158, 11, 0.16)",
    accentText: "#FDE68A",
  },
  p4: {
    id: "p4",
    shortLabel: "P4",
    colorName: "Tím mộng",
    border: "#C084FC",
    badgeBg: "#9333EA",
    badgeText: "#FAF5FF",
    softBg: "rgba(147, 51, 234, 0.18)",
    accentText: "#D8B4FE",
  },
};

export function getPlayerColor(playerId: PlayerId): PlayerColorTheme {
  return PLAYER_COLORS[playerId] ?? PLAYER_COLORS.p1;
}
