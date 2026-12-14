import { describe, expect, it } from "vitest";
import { GAME_TITLE, GAME_VERSION } from "./index";

describe("Shared smoke test", () => {
  it("exports valid game metadata", () => {
    expect(GAME_TITLE).toBe("Đường Lên Thiên Đình");
    expect(GAME_VERSION).toBe("0.1.0");
  });
});
