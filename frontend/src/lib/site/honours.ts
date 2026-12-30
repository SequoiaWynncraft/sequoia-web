export type BadgeType = "WTP" | "NOL" | "INSIGNIA";
export type BadgeTier = "BRONZE" | "SILVER" | "GOLD" | "DIAMOND";

const INSIGNIA_LABELS: Record<BadgeTier, string> = {
  BRONZE: "Bronze Insignia",
  SILVER: "Silver Insignia",
  GOLD: "Gold Insignia",
  DIAMOND: "Diamond Insignia",
};

export function insigniaLabel(tier: BadgeTier): string {
  return INSIGNIA_LABELS[tier];
}

export interface HonourBadge {
  playerUuid: string;
  type: BadgeType;
  tier: BadgeTier;
  assetUrl: string;
}

export interface PlayerHonours {
  rank: string | null;
  rankColor: string | null;
  insignia: { tier: BadgeTier; assetUrl: string | null } | null;
  leadership: string | null;
  branches: string[];
  warHonours: { tier: BadgeTier }[];
  badges: HonourBadge[];
}

export const EMPTY_HONOURS: PlayerHonours = {
  rank: null,
  rankColor: null,
  insignia: null,
  leadership: null,
  branches: [],
  warHonours: [],
  badges: [],
};
