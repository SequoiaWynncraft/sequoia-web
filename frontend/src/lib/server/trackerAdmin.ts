import { fail } from "@sveltejs/kit";
import type { Cookies } from "@sveltejs/kit";

import { parseInstant } from "#lib/events/instant.js";
import type { TrackerKind } from "#lib/events/types.js";
import type { Viewer } from "#lib/site/viewer.js";

import { recordAudit } from "./auditLog";
import { trackerOption } from "./eventFormContext";
import { requireEventManager } from "./eventManagers";
import { saveTracker } from "./trackerStore";

interface TrackerRequest {
  id?: string;
  name: string;
  startsAt: string;
  endsAt: string;
  tracking: TrackerKind;
  raid?: string;
}

type ManageRequest = {
  request: Request;
  cookies: Cookies;
  fetch: typeof fetch;
  locals: App.Locals;
};

export function createTrackerAction(event: ManageRequest) {
  return submitTracker(event, true);
}

export function updateTrackerAction(event: ManageRequest) {
  return submitTracker(event, false);
}

async function submitTracker(event: ManageRequest, create: boolean) {
  const manager = await requireEventManager(event);
  const parsed = parseTrackerRequest((await event.request.formData()).get("trackerPayload"));
  if (typeof parsed === "string") return fail(400, { trackerError: parsed });
  const id = create ? crypto.randomUUID() : parsed.id;
  if (!id) return fail(400, { trackerError: "Malformed submission." });
  const tracker = {
    id, slug: trackerSlug(parsed.name), name: parsed.name,
    starts_at: parsed.startsAt, ends_at: parsed.endsAt,
    tracking: parsed.tracking, raid: parsed.raid,
  };
  try {
    const error = await saveTracker(tracker, create);
    if (error) return fail(400, { trackerError: error });
  } catch {
    return fail(503, { trackerError: "The tracker could not be saved." });
  }
  const audited = await recordAudit(manager, create ? "tracker.create" : "tracker.update", id, parsed.name);
  return create
    ? { trackerCreated: trackerOption(tracker), auditWarning: !audited }
    : { trackerUpdated: trackerOption(tracker), auditWarning: !audited };
}

function parseTrackerRequest(raw: FormDataEntryValue | null): TrackerRequest | string {
  if (typeof raw !== "string" || raw.length > 4096) return "Malformed submission.";
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return "Malformed submission.";
  }
  if (typeof json !== "object" || json === null) return "Malformed submission.";
  const record = json as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  if (!name || name.length > 80) return "the tracker needs a name";
  const startsAt = parseInstant(record.startsAt);
  const endsAt = parseInstant(record.endsAt);
  if (!startsAt || !endsAt) return "the tracker needs a start and an end";
  if (Date.parse(startsAt) >= Date.parse(endsAt)) return "the tracker must end after it starts";
  if (record.tracking !== "api" && record.tracking !== "mod" && record.tracking !== "wars") {
    return "tracking must be api, mod or wars";
  }
  if (record.tracking === "api" && Date.parse(endsAt) - Date.parse(startsAt) > 400 * 86_400_000) {
    return "API events must span at most 400 days";
  }
  const request: TrackerRequest = { name, startsAt, endsAt, tracking: record.tracking };
  if (typeof record.id === "string" && record.id.trim()) request.id = record.id.trim();
  const raid = typeof record.raid === "string" ? record.raid.trim() : "";
  if (raid) {
    if (record.tracking !== "mod") return "raid scoping needs mod tracking";
    request.raid = raid;
  }
  return request;
}

function trackerSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${base || "tracker"}-${Date.now().toString(36)}`;
}
