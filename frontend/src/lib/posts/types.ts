import type { GuildRankName } from "#lib/api/guildStats.js";
import type { EventTheme } from "#lib/events/types.js";
import type { ManageBranchKey } from "#lib/manage/types.js";

export type PostFeed = "news" | "announcements";

export type PostTier = "everyone" | "signedIn" | "members" | "managers";

export interface PostAudience {
  tier: PostTier;
  guildRanks?: GuildRankName[];
  seqRanks?: string[];
  branches?: ManageBranchKey[];
}

export interface GuildPost {
  slug: string;
  feed: PostFeed;
  title: string;
  summary: string;
  body: string;
  audience: PostAudience;
  theme: EventTheme;
  pinned?: boolean;
  publishAt?: string;
  expiresAt?: string;
  author?: string;
}

export type PostStatus = "draft" | "scheduled" | "live" | "expired";

export const POST_FEEDS: Record<PostFeed, { label: string; href: string }> = {
  news: { label: "News", href: "/news" },
  announcements: { label: "Announcements", href: "/services/announcements" },
};

export function postHref(post: Pick<GuildPost, "feed" | "slug">): string {
  return `${POST_FEEDS[post.feed].href}/${post.slug}`;
}
