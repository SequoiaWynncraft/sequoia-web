# Event standings

The website keeps tracker definitions in its own SQLite database. The editor still creates and updates them under the event manager permission and records each change in the audit log. Existing tracker UUIDs and slugs stay the same.

| Source | Count |
|---|---|
| Wynncraft API | Credited raids observed from the exact start through the exact end, including both instants. Maximum window 400 days. The July 4–18 result is final and never recomputed. |
| Mod | Mod completions in the existing window, optionally scoped to a raid. |
| Wars | War points in the existing window, including the existing pending-price rules. |

All live boards use the private sequoia-backend origin and its internal token. Keep the existing website settings for that backend, Leaf and Bagshop. Only the site container needs a volume, mounted at `/app/frontend/.data` with owner `10001:10001`.

## Cutover

1. **Keep the website PR open. Merging deploys it immediately.** Deploy the backend’s `/internal/credited-raids/leaderboard` first. Wait until 5 January, after both December mod events have ended. Keep the old image, tracker and databases for rollback.
2. Pause all website writes and tracker edits through the cutover. Keep the poller running. Back up both databases. From the PR checkout, set `TRACKER_DATABASE_URL` to a read-only connection to the **dev** tracker’s PostgreSQL database. Set `SEQUOIA_BACKEND_URL` and `SEQUOIA_BACKEND_INTERNAL_TOKEN` to read the mod and war boards. Set `site_db` to the live SQLite path and `volume` to the host directory mounted at `/app/frontend/.data`. Use a fresh path for each run, including after a rehearsal.
3. Give the site user a private directory on that volume. Run the importer as the same user with read access to the checkout and live file. The copy inherits that ownership. Run these commands where the volume’s numeric IDs match the container’s.

   ```sh
   set -eu
   umask 077
   mkdir "$volume/cutover"
   chown 10001:10001 "$volume/cutover"
   new_site_db="$volume/cutover/site.db"
   setpriv --reuid=10001 --regid=10001 --clear-groups bun scripts/import-trackers.ts "$site_db" "$new_site_db"
   ```

4. Use only a successful output. The importer refuses an existing destination. It checks the compact copy, the event definitions, the July result (98 rows and 6,280 raids), and the ordered count and SHA-256 of every board before roster filtering. It compares all events, posts and raffle rolls to the live file at the end. Any difference stops publication. Compare the reported tracker count with the source, expected 14 at rehearsal. Never publish either database.
5. **Before merging**, set `SEQUOIA_WEB_DB_URL=file:/app/frontend/.data/cutover/site.db` in the website deployment and unset `TURSO_DATABASE_URL`, which takes precedence. Confirm the next deployment will use that mount and path. Only then merge. Wait for `/healthz` to return 200 and check the event list, July export, both December standings and internal award feed before reopening writes. If a check fails, restore the old image and file setting with the existing tracker. Once writes resume, preserve them before any rollback.
6. Once the new site is live on its own data, stop the tracker. Export all months including the last poll and anomaly with the monthly archive datasets when each UTC month has closed. Verify every seal against the stopped database. Keep the original databases until the files and backups have been verified and retirement is approved.

## Previews

For `dev.seqwawa.com`, route the existing hostname to one on-demand instance of the frontend image for the dev commit. Use a disposable SQLite volume and test services, without production credentials. Scale it to zero after the preview session. No separate tracker or preview PostgreSQL is needed.
