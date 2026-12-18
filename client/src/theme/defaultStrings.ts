import { ANIMAL_ROLE_IDS, type AnimalRoleId } from "@game/shared";
import type {
  PartialThemeStrings,
  RoleDisplayText,
  ThemeStrings,
} from "./types";

export const DEFAULT_DISPLAY_STRINGS: ThemeStrings = {
  meta: {
    gameTitle: "Beasty Bar — Đấu Trường Hàng Chờ",
    gameSubtitle: "Đấu trí xếp hàng 5 ô · 12 thẻ bài chiến thuật",
    lobbyTagline: "Đấu trí 2–4 người chơi · Tranh suất tiến vào {gateTitle}",
  },
  zones: {
    queueTitle: "Hàng Chờ (5 Ô)",
    gateTitle: "Cổng Ghi Điểm",
    gateRuleHint: "#1–#2 Vào Cổng →",
    banishedTitle: "Khu Bị Loại",
    banishedRuleHint: "← #5 Bị loại",
    slotEnterLabel: "#{pos} Vào",
    slotKickLabel: "#5 Loại",
    slotNeutralLabel: "#{pos}",
    slotEmptyLabel: "Trống",
    stageHint:
      'Di chuột lên bài để xem nhanh chiêu · Bấm "?" hoặc chạm {unit} để xem chi tiết',
    unitSingular: "nhân vật",
  },
  npcs: {
    banishName: "Người Gác Cổng Sau",
    gateLeftName: "Gác Cổng Trái",
    gateRightName: "Gác Cổng Phải",
  },
  stages: {
    midEyebrow: "✦ GIỮA TRẬN · NHỊP ĐẤU TĂNG TỐC ✦",
    midTitle: "Các {unit} đang kéo đến ngày một đông!",
    midSubtitle: "{gateTitle} bắt đầu nhộn nhịp",
    lateEyebrow: "⚡ CHẶNG CUỐI · CAO TRÀO ⚡",
    lateTitle: "Khẩn trương! Không còn nhiều lượt trước {gateTitle}!",
    lateSubtitle: "Từng nước đi cuối sẽ định đoạt thắng thua",
  },
  events: {
    cardPlayed: "{animal} vào cuối hàng chờ!",
    abilityTriggered: "{animal} kích hoạt chiêu {abilityName}!",
    enterGate: "Đủ 5 thẻ! 2 {unit} đầu hàng tiến vào {gateTitle}!",
    kick: "{banishNpc} đưa {animal} xuống {banishedTitle}!",
    queueSlide: "Hàng chờ tiến lên!",
    swap: "{actor} đổi chỗ với {target}!",
    advance: "{actor} tiến lên vị trí mới!",
    pushBack: "{actor} đẩy {target} lùi lại!",
    banishCard: "{actor} loại {count} thẻ khỏi hàng!",
    apexClash: "{actor} gặp đồng loại nên tự rút lui!",
    reverseQueue: "{actor} đảo ngược hoàn toàn đầu - đuôi hàng chờ!",
    sortQueue: "{actor} sắp xếp lại toàn bộ hàng chờ!",
    copyAbility: "{actor} mượn chiêu {abilityName} của {target}!",
    blocked: "{blocker} chặn đứng {actor}!",
    gameOver: "Ván đấu đã kết thúc!",
  },
  ui: {
    cheatsheetTitle: "Cẩm Nang 12 Nhân Vật",
    timingInstant: "Tức thì",
    timingRecurring: "Lặp mỗi lượt",
    requiresTargetTag: "Chọn mục tiêu",
    abilityFormat: "{abilityName} : {description}",
    gameOverEnteredLabel: "{count} {unit} vào {gateTitle}",
    gameOverTitleWin: "🎉 BẠN ĐÃ CHIẾN THẮNG!",
    gameOverTitleDraw: "🤝 ĐỒNG HẠNG NHẤT: {names}",
  },
  roles: {
    "12_apex": {
      name: "Nhân Vật #12",
      shortName: "#12",
      abilityName: "",
      shortDesc: "Đuổi nhóm #4 rồi lên đầu hàng; gặp #12 khác sẽ tự rút lui.",
      detailDesc:
        "Đuổi toàn bộ các thẻ #4 đang ở trong hàng rồi tiến thẳng lên đầu hàng; nếu đã có thẻ #12 trên hàng thì thẻ vừa ra tự rút lui.",
    },
    "11_charger": {
      name: "Nhân Vật #11",
      shortName: "#11",
      abilityName: "",
      shortDesc: "Mỗi lượt vượt mọi thẻ yếu hơn; dừng lại khi gặp #7.",
      detailDesc:
        "Hiệu ứng lặp mỗi lượt: tiến vượt qua tất cả các thẻ có sức mạnh nhỏ hơn cho tới khi gặp thẻ #7 hoặc thẻ mạnh hơn.",
    },
    "10_predator": {
      name: "Nhân Vật #10",
      shortName: "#10",
      abilityName: "",
      shortDesc: "Mỗi lượt loại các thẻ yếu hơn phía trước; dừng khi gặp #7.",
      detailDesc:
        "Hiệu ứng lặp mỗi lượt: loại bỏ các thẻ yếu hơn ngay phía trước và tiến lên cho tới khi gặp #7 hoặc thẻ mạnh hơn.",
    },
    "09_sorter": {
      name: "Nhân Vật #09",
      shortName: "#09",
      abilityName: "",
      shortDesc: "Sắp xếp lại hàng chờ theo sức mạnh giảm dần.",
      detailDesc:
        "Sắp xếp toàn bộ hàng chờ theo thứ tự sức mạnh từ cao xuống thấp (đầu hàng mạnh nhất).",
    },
    "08_stepper": {
      name: "Nhân Vật #08",
      shortName: "#08",
      abilityName: "",
      shortDesc: "Mỗi lượt (kể cả lượt vừa đánh): vượt 1 bậc nếu thẻ trước mặt yếu hơn.",
      detailDesc:
        "Kích hoạt ngay ở lượt vừa đặt xuống và mỗi lượt sau: tiến lên 1 vị trí nếu thẻ phía trước yếu hơn.",
    },
    "07_blocker": {
      name: "Nhân Vật #07",
      shortName: "#07",
      abilityName: "",
      shortDesc: "Nội tại chặn đứng bước tiến của #11 và #10.",
      detailDesc:
        "Kỹ năng nội tại: chặn đứng đường tiến công của cả #11 lẫn #10.",
    },
    "06_reverser": {
      name: "Nhân Vật #06",
      shortName: "#06",
      abilityName: "",
      shortDesc: "Đảo ngược hoàn toàn thứ tự đầu - đuôi hàng chờ.",
      detailDesc:
        "Đảo ngược toàn bộ thứ tự hàng chờ từ đầu đến cuối ngay lập tức.",
    },
    "05_mimic": {
      name: "Nhân Vật #05",
      shortName: "#05",
      abilityName: "",
      shortDesc: "Chọn 1 thẻ trong hàng để sao chép chiêu (giữ sức mạnh 5).",
      detailDesc:
        "Chọn 1 nhân vật khác đang đứng trong hàng để mượn kỹ năng của nó trong lượt vừa đánh (vẫn giữ sức mạnh 5).",
    },
    "04_swarm": {
      name: "Nhân Vật #04",
      shortName: "#04",
      abilityName: "",
      shortDesc: "Có từ 2 thẻ #4 trở lên: đuổi #12 & #11 rồi kéo nhau lên đầu.",
      detailDesc:
        "Khi có ít nhất 2 thẻ #4 trong hàng, cả nhóm hợp lực đuổi hết #12 & #11 rồi cùng tiến lên đầu hàng.",
    },
    "03_jumper": {
      name: "Nhân Vật #03",
      shortName: "#03",
      abilityName: "",
      shortDesc: "Chọn nhảy vượt qua 1 hoặc 2 thẻ đứng trước mặt.",
      detailDesc:
        "Chọn nhảy vọt qua 1 hoặc 2 nhân vật ngay phía trước bất kể sức mạnh.",
    },
    "02_banisher": {
      name: "Nhân Vật #02",
      shortName: "#02",
      abilityName: "",
      shortDesc: "Chọn 1 thẻ bất kỳ trong hàng để đẩy sang khu bị loại.",
      detailDesc:
        "Chọn 1 nhân vật bất kỳ đang đứng trong hàng chờ để loại thẳng xuống khu bị loại.",
    },
    "01_disruptor": {
      name: "Nhân Vật #01",
      shortName: "#01",
      abilityName: "",
      shortDesc: "Loại bỏ 2 nhóm sức mạnh cao nhất đang có trong hàng.",
      detailDesc:
        "Khi vừa vào hàng, loại ngay tất cả nhân vật thuộc 2 mức sức mạnh cao nhất hiện có (trừ chính nó).",
    },
  },
};

export function formatTemplate(
  template: string,
  vars?: Record<string, string | number | undefined>,
): string {
  if (!vars) return template;
  const formatted = template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : match;
  });
  // Thu gọn khoảng trắng thừa nếu biến tùy chọn (như {abilityName}) đang rỗng
  return formatted.replace(/ {2,}/g, " ").replace(/ +([!?.:,])/g, "$1").trim();
}

export function resolveStringByPath(
  source: unknown,
  path: string,
): string | undefined {
  const parts = path.split(".");
  let current: unknown = source;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" && current.trim().length > 0
    ? current
    : undefined;
}

function mergeSection<T extends { [K in keyof T]: string }>(
  base: T,
  override?: Partial<T>,
): T {
  if (!override) return { ...base };
  const result = { ...base };
  for (const key of Object.keys(base) as Array<keyof T>) {
    const candidate = override[key];
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      result[key] = candidate as T[keyof T];
    }
  }
  return result;
}

export function mergeThemeStrings(partial?: PartialThemeStrings): ThemeStrings {
  const roles = {} as Record<AnimalRoleId, RoleDisplayText>;
  for (const roleId of ANIMAL_ROLE_IDS) {
    roles[roleId] = mergeSection(
      DEFAULT_DISPLAY_STRINGS.roles[roleId],
      partial?.roles?.[roleId],
    );
  }

  return {
    meta: mergeSection(DEFAULT_DISPLAY_STRINGS.meta, partial?.meta),
    zones: mergeSection(DEFAULT_DISPLAY_STRINGS.zones, partial?.zones),
    npcs: mergeSection(DEFAULT_DISPLAY_STRINGS.npcs, partial?.npcs),
    stages: mergeSection(DEFAULT_DISPLAY_STRINGS.stages, partial?.stages),
    events: mergeSection(DEFAULT_DISPLAY_STRINGS.events, partial?.events),
    ui: mergeSection(DEFAULT_DISPLAY_STRINGS.ui, partial?.ui),
    roles,
  };
}

export function resolveDisplayText(
  rawStrings: PartialThemeStrings | undefined,
  key: string,
  vars?: Record<string, string | number | undefined>,
  onMissing?: (missingKey: string) => void,
): string {
  const fromTheme = resolveStringByPath(rawStrings, key);
  if (fromTheme !== undefined) {
    return formatTemplate(fromTheme, vars);
  }

  onMissing?.(key);

  const fromDefault = resolveStringByPath(DEFAULT_DISPLAY_STRINGS, key);
  if (fromDefault !== undefined) {
    return formatTemplate(fromDefault, vars);
  }

  return key;
}
