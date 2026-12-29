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
2. Pause website and tracker edits. Keep the existing poller running. Back up both databases. Set `TRACKER_DATABASE_URL` to a read-only connection to the PostgreSQL database used by the **dev** tracker. Set the website’s private `SEQUOIA_BACKEND_URL` and `SEQUOIA_BACKEND_INTERNAL_TOKEN` to read the mod and war boards. From the checkout, pass the existing SQLite file and a new path in a private directory.

   ```sh
   umask 077
   bun scripts/import-trackers.ts "$site_db" "$new_site_db"
   ```

3. Use only a successful output. The importer takes a compact SQLite copy and adds the event definitions and final leaderboard in one transaction. It refuses a different API event or a result other than 98 rows and 6,280 raids. Each line reports a board’s row count, total and SHA-256 over ordered contributions before roster filtering. The importer compares the original and copied windows and scores before publishing the copy. A changed upstream result also stops the import. Repeating the command verifies an existing destination without modifying it. Use a fresh path for the final copy after a rehearsal. Compare the reported tracker count with the source, expected 14 at the rehearsal. Confirm the new file passes `PRAGMA integrity_check`. Never publish either database.
4. Start the new website on the copy. Before reopening writes, check the event list, the July export, both December standings and the internal award feed. If a check fails, route back to the old site on the untouched file with its existing tracker. Once writes resume, preserve them before any rollback.
5. Once the new site is live on its own data, stop the tracker. Export all months including the last poll and anomaly with the monthly archive datasets when each UTC month has closed. Verify every seal against the stopped database. Keep the original databases until the files and backups have been verified and retirement is approved.

## Previews

For `dev.seqwawa.com`, route the existing hostname to one on-demand instance of the frontend image for the dev commit. Use a disposable SQLite volume and test services, without production credentials. Scale it to zero after the preview session. No separate tracker or preview PostgreSQL is needed.
