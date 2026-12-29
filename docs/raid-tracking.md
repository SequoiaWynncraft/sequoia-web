# Event standings

The website keeps tracker definitions in its own SQLite database. The editor still creates and updates them under the event manager permission and records each change in the audit log. Existing tracker UUIDs and slugs stay the same.

| Source | Count |
|---|---|
| Wynncraft API | Credited raids observed from the exact start through the exact end, including both instants. Maximum window 400 days. The July 4–18 result is final and never recomputed. |
| Mod | Mod completions in the existing window, optionally scoped to a raid. |
| Wars | War points in the existing window, including the existing pending-price rules. |

All live boards use the private sequoia-backend origin and its internal token. Keep the existing website settings for that backend, Leaf and Bagshop. Only the site container needs a volume, mounted at `/app/frontend/.data` with owner `10001:10001`.

## Cutover

1. Deploy the backend's `/internal/credited-raids/leaderboard` first. Wait until both December mod events have ended. Keep the old image, tracker and databases available for rollback.
2. Pause writes to the website and tracker. Back up both databases. Set `TRACKER_DATABASE_URL` to a read-only connection to the PostgreSQL database used by the **dev** tracker. Run the following in a private directory with the checkout available, passing the existing SQLite file and a new filename.

   ```sh
   umask 077
   bun scripts/import-trackers.ts "$site_db" "$new_site_db"
   ```

3. Use only a successful output. The importer takes a compact SQLite copy and adds the event definitions and final leaderboard in one transaction. It refuses a different API event or a result other than 98 rows and 6,280 raids. Compare the reported tracker count with the source, expected 14 at the rehearsal. Confirm the new file passes `PRAGMA integrity_check`. Never publish either database.
4. Start the new website on the copy. Before reopening writes, check the event list, the July export, both December standings and the internal award feed. If a check fails, route back to the old site on the untouched file and restart the old tracker. Once writes resume, preserve them before any rollback.
5. Stop the tracker and export its history with the monthly archive datasets. Keep the original databases until the files and backups have been verified and retirement is approved.

## Edge and previews

Use Cloudflare Cache Rules on the proxied public host for GET and HEAD under `/_app/immutable/` and `/assets/` only. Respect the adapter's one-year immutable policy on hashed assets. Give public pictures and fonts under `/assets/` a one-day edge TTL on successful responses and purge changed paths at deploy. Keep query strings in the cache key. Bypass caching elsewhere, including HTML, SvelteKit data, private images, API responses and streams. Verify a repeated public picture request is a HIT and a signed-in event request is never a HIT.

For `dev.seqwawa.com`, route the existing hostname to one on-demand instance of the frontend image for the dev commit. Use a disposable SQLite volume and test services, without production credentials. Scale it to zero after the preview session. No separate tracker or preview PostgreSQL is needed.
