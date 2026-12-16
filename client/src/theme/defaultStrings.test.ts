import { ANIMAL_ROLE_IDS } from "@game/shared";
import { describe, expect, it, vi } from "vitest";
import tetStrings from "../../public/themes/tet_zodiac/strings.json";
import { formatAbilityText } from "../components/game/AbilityDescription";
import {
  DEFAULT_DISPLAY_STRINGS,
  formatTemplate,
  mergeThemeStrings,
  resolveDisplayText,
  resolveStringByPath,
} from "./defaultStrings";

describe("formatTemplate", () => {
  it("replaces provided placeholders and preserves unknown placeholders", () => {
    expect(
      formatTemplate("{actor} đổi chỗ với {target} (#{pos})", {
        actor: "Khỉ",
        target: "Rồng",
        pos: 2,
      }),
    ).toBe("Khỉ đổi chỗ với Rồng (#2)");

    expect(
      formatTemplate("{gateTitle} — {missing}", { gateTitle: "Cổng" }),
    ).toBe("Cổng — {missing}");

    expect(
      formatTemplate("{animal} tung chiêu {abilityName}!", {
        animal: "Thìn (Rồng)",
        abilityName: "",
      }),
    ).toBe("Thìn (Rồng) tung chiêu!");

    expect(
      formatTemplate("{actor} mượn chiêu {abilityName} của {target}!", {
        actor: "Mão (Mèo)",
        target: "Thìn (Rồng)",
        abilityName: "Long Đằng",
      }),
    ).toBe("Mão (Mèo) mượn chiêu Long Đằng của Thìn (Rồng)!");
  });
});

describe("formatAbilityText", () => {
  it("omits colon separator when abilityName is empty or whitespace", () => {
    expect(formatAbilityText("", "Đuổi hết Khỉ rồi bay lên đầu hàng.")).toBe(
      "Đuổi hết Khỉ rồi bay lên đầu hàng.",
    );
    expect(
      formatAbilityText("   ", "Đuổi hết Khỉ rồi bay lên đầu hàng."),
    ).toBe("Đuổi hết Khỉ rồi bay lên đầu hàng.");
  });

  it("joins abilityName and description with clean separator when abilityName is present", () => {
    expect(
      formatAbilityText("Long Đằng", "Đuổi hết Khỉ rồi bay lên đầu hàng."),
    ).toBe("Long Đằng : Đuổi hết Khỉ rồi bay lên đầu hàng.");
  });
});

describe("mergeThemeStrings", () => {
  it("returns defaults when partial is omitted", () => {
    const merged = mergeThemeStrings();
    expect(merged.zones.gateTitle).toBe(DEFAULT_DISPLAY_STRINGS.zones.gateTitle);
    expect(merged.roles["12_apex"].name).toBe(
      DEFAULT_DISPLAY_STRINGS.roles["12_apex"].name,
    );
  });

  it("deep-merges partial overrides without wiping sibling fields or sibling roles", () => {
    const merged = mergeThemeStrings({
      zones: {
        gateTitle: "Cổng Thiên Đàng",
      },
      roles: {
        "12_apex": {
          name: "Thìn (Rồng)",
          shortName: "THÌN",
          abilityName: "Long Đằng",
        },
      },
    });

    expect(merged.zones.gateTitle).toBe("Cổng Thiên Đàng");
    expect(merged.zones.banishedTitle).toBe(
      DEFAULT_DISPLAY_STRINGS.zones.banishedTitle,
    );
    expect(merged.roles["12_apex"].name).toBe("Thìn (Rồng)");
    expect(merged.roles["12_apex"].shortName).toBe("THÌN");
    expect(merged.roles["12_apex"].abilityName).toBe("Long Đằng");
    expect(merged.roles["12_apex"].shortDesc).toBe(
      DEFAULT_DISPLAY_STRINGS.roles["12_apex"].shortDesc,
    );
    expect(merged.roles["01_disruptor"].name).toBe(
      DEFAULT_DISPLAY_STRINGS.roles["01_disruptor"].name,
    );
  });
});

describe("resolveDisplayText", () => {
  it("resolves overridden nested keys and interpolates variables", () => {
    const onMissing = vi.fn();
    const text = resolveDisplayText(
      {
        zones: {
          slotEnterLabel: "#{pos} Vào Bar",
        },
      },
      "zones.slotEnterLabel",
      { pos: 1 },
      onMissing,
    );

    expect(text).toBe("#1 Vào Bar");
    expect(onMissing).not.toHaveBeenCalled();
  });

  it("falls back to DEFAULT_DISPLAY_STRINGS and calls onMissing when key is absent in active theme", () => {
    const onMissing = vi.fn();
    const text = resolveDisplayText(
      {
        zones: {
          gateTitle: "Quán Bar",
        },
      },
      "zones.banishedTitle",
      undefined,
      onMissing,
    );

    expect(text).toBe(DEFAULT_DISPLAY_STRINGS.zones.banishedTitle);
    expect(onMissing).toHaveBeenCalledTimes(1);
    expect(onMissing).toHaveBeenCalledWith("zones.banishedTitle");
  });

  it("never throws on unknown/typo keys and returns key string as safe fallback", () => {
    const onMissing = vi.fn();
    const text = resolveDisplayText(
      undefined,
      "zones.nonExistentKeyTypo",
      { pos: 5 },
      onMissing,
    );

    expect(text).toBe("zones.nonExistentKeyTypo");
    expect(onMissing).toHaveBeenCalledTimes(1);
    expect(onMissing).toHaveBeenCalledWith("zones.nonExistentKeyTypo");
  });

  it("resolveStringByPath ignores non-string objects cleanly", () => {
    expect(resolveStringByPath(DEFAULT_DISPLAY_STRINGS, "zones")).toBeUndefined();
    expect(
      resolveStringByPath(DEFAULT_DISPLAY_STRINGS, "roles.12_apex.name"),
    ).toBe(DEFAULT_DISPLAY_STRINGS.roles["12_apex"].name);
  });

  it("validates tet_zodiac strings.json completeness and event templates", () => {
    const merged = mergeThemeStrings(tetStrings);
    expect(merged.meta.gameTitle).toBe("Đường Lên Thiên Đình");
    expect(merged.ui.abilityFormat).toBe("{abilityName} : {description}");

    for (const roleId of ANIMAL_ROLE_IDS) {
      expect(merged.roles[roleId].name.trim().length).toBeGreaterThan(0);
      expect(merged.roles[roleId].shortName.trim().length).toBeGreaterThan(0);
      expect(merged.roles[roleId].abilityName.trim().length).toBeGreaterThan(0);
      expect(merged.roles[roleId].shortDesc.trim().length).toBeGreaterThan(0);
      expect(merged.roles[roleId].detailDesc.trim().length).toBeGreaterThan(0);
    }

    expect(
      resolveDisplayText(tetStrings, "events.cardPlayed", {
        player: "P1",
        animal: merged.roles["12_apex"].name,
      }),
    ).toBe("P1 tung Thìn (Rồng) vào cuối hàng!");

    expect(
      resolveDisplayText(tetStrings, "events.banishCard", {
        actor: merged.roles["10_predator"].name,
        target: merged.roles["04_swarm"].name,
      }),
    ).toBe("Dần (Hổ) loại Thân (Khỉ) khỏi hàng!");
  });
});
