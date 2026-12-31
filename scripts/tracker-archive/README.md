# Retiring the event tracker

Bring the website up on its own copy first, including its event definitions and the July result. Stop the tracker and take a final backup that includes its last poll and anomaly. Restore that backup to a private, disposable PostgreSQL database. Keep the stopped source and backup until every file is checked and backed up.

The last January polls exist only in the stopped database and its backup until 1 February 2027 UTC. Keep both through that date and until January’s archive and backup have been verified.

## Prepare the restore

Run this once as the owner **only on the disposable restore**. Allow space for sorting the counters and storing two materialized views. The transaction verifies the counter observation count, rejects unknown anomaly keys and checks that every high-water mark has a guild poll.

```sh
psql "$RESTORE_URL" -X -v ON_ERROR_STOP=1 -f scripts/tracker-archive/prepare/changes.sql
```

## Write and verify

Install DuckDB CLI v1.4.4 and its matching PostgreSQL extension. Export `RESTORE_URL` for a read-only account on the disposable restore. Give it access to the source tables and both materialized views. Run on a private filesystem with space for one month of temporary data.

```sh
duckdb -c 'INSTALL postgres'
scripts/tracker-archive/archive 2026-07 "$archive"
```

Repeat for each closed UTC month through the last poll or anomaly. Each query runs in PostgreSQL. DuckDB compares the row count, each column's checksum and the rows with duplicates after reading back the Parquet file. A successful export publishes a SHA-256 seal. Repeating an export verifies the existing file.

Once the last month closes, check every month against the restore, including the files already on disk.

```sh
scripts/tracker-archive/archive check "$archive"
```

Check the totals against the stopped source, including the sum of counter observations. Keep the Parquet files, seals, queries and preparation script together and private. Keep the restore and backups until all checks pass.

## Reading the files

* Polls retain the guild, time, hash and whether a raw response was stored. Within each guild and month, order polls by time and then ID.
* Counters cover every poll from first to last inclusive. A gap or month boundary starts a new run even when the counters agree. Add the capture offset to each poll time. Counter row IDs are unused sequence numbers.
* Payload changes preserve upstream responses separately, including fields the tracker never parsed. Start empty each UTC month. At each poll with a payload, apply changed [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) paths parent first. Object and array kinds create empty containers. Replace scalars, distinguish null from absent, and remove absent array indices in descending order. Divide `unscaled` (or the exact digits in `wide_unscaled`) by ten to the given decimal places. Polls without payloads do not change this baseline.
* Deltas and anomaly records retain their original IDs. Marks are the final high-water table as of each guild’s last poll.
