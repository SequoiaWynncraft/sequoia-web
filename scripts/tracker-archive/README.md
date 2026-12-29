# Retiring the event tracker

Bring the website up on its own copy first, including its event definitions and the July result. Stop the tracker and take a final backup that includes its last poll and anomaly. Restore that backup to a private, disposable PostgreSQL database. Keep the stopped source and backup until every file is checked and backed up.

The last January polls exist only in the stopped database and its backup until 1 February 2027 UTC. Keep both through that date and until January’s archive and backup have been verified.

## Prepare the restore

Run this once as the owner **only on the disposable restore**. Allow space for sorting the counters and storing two materialized views. The transaction verifies the counter observation count, rejects unknown anomaly keys and checks that every high-water mark has a guild poll.

```sh
psql "$RESTORE_URL" -X -v ON_ERROR_STOP=1 -f scripts/tracker-archive/prepare/changes.sql
```

## Write and verify

Use [sequoia-archive](https://github.com/SequoiaWynncraft/sequoia-backend/pull/635) with `DATABASE_URL` pointing to the restore. Use an account with read access to the source tables and both views. The writer compares every cell on readback. For each closed UTC month from July 2026 through the last poll or anomaly, set `month` to YYYY-MM and run

```sh
set -e
for dataset in scripts/tracker-archive/*.sql; do
  sequoia-archive "$dataset" "$month" "$archive"
done
```

After the last month closes, finish the export and check every dataset against the full restore.

```sh
set -e
for dataset in scripts/tracker-archive/*.sql; do
  sequoia-archive "$dataset" check "$archive"
done
```

Check the totals against the stopped source, including the sum of counter observations. Keep the Parquet files, seals, queries and preparation script together and private. The writer reports source columns absent by name. The expected ones are `fetched_at`, `observed_at` and `created_at` renamed to `at`, `details` split into anomaly fields and `raw_payload` represented by the payload changes. Investigate any others before retiring the source.

## Reading the files

* Polls retain the guild, time, hash and whether a raw response was stored. Within each guild and month, order polls by time and then ID.
* Counters cover every poll from first to last inclusive. A gap or month boundary starts a new run even when the counters agree. Add the capture offset to each poll time. Counter row IDs are unused sequence numbers.
* Payload changes preserve upstream responses separately, including fields the tracker never parsed. Start empty each UTC month. At each poll with a payload, apply changed [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) paths parent first. Object and array kinds create empty containers. Replace scalars, distinguish null from absent, and remove absent array indices in descending order. Divide `unscaled` (or the exact digits in `wide_unscaled`) by ten to the given decimal places. Polls without payloads do not change this baseline.
* Deltas and anomaly records retain their original IDs. Marks are the final high-water table as of each guild’s last poll.
