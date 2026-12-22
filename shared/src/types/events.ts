import type { AnimalRoleId, NpcRoleId } from "./roles";
import type { CardInstance, PlayerId, PlayerScore } from "./game";

export type MoveStyle = "fly" | "charge" | "swarm" | "shift";
export type SkipStyle = "jump" | "step";
export type BanishStyle =
  | "chase" // Dần (Hổ) đuổi con yếu hơn phía trước
  | "firecracker" // Tí (Chuột) đốt pháo làm nhóm mạnh nhất chạy mất
  | "crow" // Dậu (Gà) gáy đuổi 1 mục tiêu bất kỳ
  | "swarm_scare" // Thân (Khỉ) hợp sức đuổi Sửu (11) & Dần (10); Thìn (12) miễn nhiễm
  | "apex_scare" // Thìn (Rồng) xuất hiện làm bầy Khỉ chạy tán loạn
  | "apex_clash"; // Thìn gặp Thìn -> con mới ra tự rút lui

export type GameEvent =
  | {
      type: "CARD_PLAYED";
      playerId: PlayerId;
      card: CardInstance;
      toIndex: number;
    }
  | {
      type: "MOVE_POSITION";
      cardId: string;
      fromIndex: number;
      toIndex: number;
      style: MoveStyle;
    }
  | {
      type: "SKIP_OVER";
      cardId: string;
      fromIndex: number;
      toIndex: number;
      skippedCardIds: string[];
      style: SkipStyle;
    }
  | {
      type: "BANISH";
      actorCardId: string;
      targetCardIds: string[];
      style: BanishStyle;
    }
  | {
      type: "BLOCKED";
      actorCardId: string;
      blockerCardId: string;
    }
  | {
      type: "REVERSE_QUEUE";
      actorCardId: string;
      newQueueOrder: string[]; // Danh sách cardId theo thứ tự mới từ đầu -> cuối
    }
  | {
      type: "SORT_QUEUE";
      actorCardId: string;
      newQueueOrder: string[];
    }
  | {
      type: "MIMIC_TRANSFORM";
      mimicCardId: string;
      targetCardId: string;
      copiedRoleId: AnimalRoleId;
    }
  | {
      type: "ENTER_GATE";
      cardIds: string[]; // 2 con đầu hàng vào cổng
      npcIds: [
        Extract<NpcRoleId, "npc_gate_left">,
        Extract<NpcRoleId, "npc_gate_right">,
      ];
    }
  | {
      type: "KICK";
      cardId: string; // Con cuối hàng bị enforcer bế ra ngoài
      npcId: Extract<NpcRoleId, "npc_enforcer">;
    }
  | {
      type: "DRAW_CARD";
      playerId: PlayerId;
      remainingDeckCount: number;
    }
  | {
      type: "GAME_OVER";
      winner: PlayerId | "draw";
      winners?: PlayerId[];
      scores: Partial<Record<PlayerId, PlayerScore>>;
    };
