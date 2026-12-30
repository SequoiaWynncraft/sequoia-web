export type AreaAccess = "granted" | "signin" | "unverified" | "denied";

export type ManageBranchKey =
  | "events"
  | "treasury"
  | "community"
  | "development"
  | "military"
  | "end_game";

export interface ManageCapabilities {
  events: AreaAccess;
  treasury: AreaAccess;
  community: AreaAccess;
  development: AreaAccess;
  military: AreaAccess;
  endGame: AreaAccess;
  discord: AreaAccess;
}

export type ManageAreaId = keyof ManageCapabilities;
