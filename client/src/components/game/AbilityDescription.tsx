import { useTheme } from "../../theme/ThemeContext";

interface AbilityDescriptionProps {
  abilityName?: string;
  description: string;
  abilityClassName?: string;
  descriptionClassName?: string;
  separator?: string;
}

export function formatAbilityText(
  abilityName: string | undefined,
  description: string,
  separator = " : ",
): string {
  const cleanName = abilityName?.trim();
  return cleanName ? `${cleanName}${separator}${description}` : description;
}

export function AbilityDescription({
  abilityName,
  description,
  abilityClassName = "font-bold",
  descriptionClassName,
  separator = " : ",
}: AbilityDescriptionProps) {
  const { theme } = useTheme();
  const cleanAbility = abilityName?.trim();

  if (!cleanAbility) {
    return <span className={descriptionClassName}>{description}</span>;
  }

  return (
    <>
      <span
        style={theme ? { color: theme.palette.accent } : undefined}
        className={abilityClassName}
      >
        {cleanAbility}
      </span>
      <span className={descriptionClassName}>
        {separator}
        {description}
      </span>
    </>
  );
}
