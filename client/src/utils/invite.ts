const ROOM_CODE_LENGTH = 4;

/**
 * Chuẩn hóa chuỗi người dùng nhập hoặc dán (kể cả dán nguyên URL mời) thành mã phòng tối đa 4 ký tự in hoa.
 */
export function extractRoomCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (trimmed.includes("room=")) {
    try {
      const parsed = new URL(trimmed, window.location.origin);
      const fromParam = parsed.searchParams.get("room");
      if (fromParam) {
        return fromParam
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, ROOM_CODE_LENGTH);
      }
    } catch {
      // Nếu không phải URL hoàn chỉnh thì tách bằng regex phía dưới
      const match = /[?&]room=([a-zA-Z0-9]+)/i.exec(trimmed);
      if (match?.[1]) {
        return match[1].toUpperCase().slice(0, ROOM_CODE_LENGTH);
      }
    }
  }

  return trimmed
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, ROOM_CODE_LENGTH);
}

/**
 * Đọc mã phòng từ tham số ?room=XXXX trên URL hiện tại.
 */
export function getRoomCodeFromUrl(
  search: string = typeof window !== "undefined" ? window.location.search : "",
): string {
  const params = new URLSearchParams(search);
  const raw = params.get("room");
  return raw ? extractRoomCode(raw) : "";
}

/**
 * Tạo link mời chuẩn dạng https://ten-game.vercel.app/?room=TET8
 */
export function buildInviteUrl(roomCode: string): string {
  const cleanCode = extractRoomCode(roomCode);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/?room=${encodeURIComponent(cleanCode)}`;
}

/**
 * Xóa tham số ?room=... khỏi URL trình duyệt mà không tải lại trang.
 */
export function clearRoomParamFromUrl(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (url.searchParams.has("room")) {
    url.searchParams.delete("room");
    const nextSearch = url.searchParams.toString();
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
    window.history.replaceState({}, "", nextUrl);
  }
}

/**
 * Sao chép chuỗi vào Clipboard (có fallback cho môi trường HTTP / Safari cũ).
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Chuyển xuống fallback textarea
    }
  }

  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
