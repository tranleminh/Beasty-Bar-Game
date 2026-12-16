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
  separator,
}: AbilityDescriptionProps) {
  const { theme, t } = useTheme();
  const cleanAbility = abilityName?.trim();

  if (!cleanAbility) {
    return <span className={descriptionClassName}>{description}</span>;
  }

  if (separator !== undefined) {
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

  const template = t("ui.abilityFormat");
  if (!template.includes("{abilityName}")) {
    return <span className={descriptionClassName}>{description}</span>;
  }

  const [before, after = " : {description}"] = template.split("{abilityName}");
  const resolvedAfter = after.replace("{description}", description);

  return (
    <>
      {before && <span className={descriptionClassName}>{before}</span>}
      <span
        style={theme ? { color: theme.palette.accent } : undefined}
        className={abilityClassName}
      >
        {cleanAbility}
      </span>
      <span className={descriptionClassName}>{resolvedAfter}</span>
    </>
  );
}
