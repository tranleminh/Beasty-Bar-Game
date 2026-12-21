import { memo, useEffect, useState } from "react";
import type { AnimalRoleId } from "@game/shared";
import { useTheme } from "../theme/ThemeContext";
import { AnimalSprite } from "./AnimalSprite";

interface AnimalAvatarProps {
  roleId: AnimalRoleId;
  /** Kích thước pixel cố định của khung tròn (bỏ qua nếu muốn ảnh phủ kín parent h-full w-full). */
  size?: number;
  /** Kích thước sprite fallback khi chưa có ảnh avatarFile. */
  fallbackSize?: number;
  className?: string;
}

export const AnimalAvatar = memo(function AnimalAvatar({
  roleId,
  size,
  fallbackSize,
  className = "",
}: AnimalAvatarProps) {
  const { getAvatarUrl, getRoleText } = useTheme();
  const avatarUrl = getAvatarUrl(roleId);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [avatarUrl]);

  const roleName = getRoleText(roleId).name;
  const resolvedFallbackSize =
    fallbackSize ?? (size ? Math.max(28, Math.round(size * 0.88)) : 48);

  return (
    <div
      style={size ? { width: size, height: size } : undefined}
      className={`relative flex aspect-square h-full w-full items-center justify-center overflow-hidden rounded-full select-none ${className}`}
    >
      {avatarUrl && !hasError ? (
        <img
          src={avatarUrl}
          alt={roleName}
          draggable={false}
          decoding="async"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <AnimalSprite
          roleId={roleId}
          animated={false}
          size={resolvedFallbackSize}
          className="!border-0 !bg-transparent !shadow-none"
        />
      )}
    </div>
  );
});
