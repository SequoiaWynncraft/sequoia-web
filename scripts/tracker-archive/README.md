# Retiring the event tracker

Run [sequoia-archive](https://github.com/SequoiaWynncraft/sequoia-backend/pull/635) on the **stopped** tracker's database. Give it a read-only account. Keep the old database and a private backup until the archive has been checked and backed up. No statement here changes the source.

For each closed UTC month from July 2026 through the last poll or anomaly, set `month` to YYYY-MM and run

```sh
set -e
for dataset in scripts/tracker-archive/*.sql; do
  sequoia-archive "$dataset" "$month" "$archive"
done
```

The writer reads each result again and compares every cell. Rerun to check the seals. Wait for the final month to close. Keep the Parquet files and their seals together, private like the database.

* Polls retain the guild, time, hash and whether a raw response was stored. Within each guild and month, order polls by time and then ID.
* Counters cover every poll from first to last inclusive. A gap starts a new run even when the counters agree. Add the capture offset to each poll time. Compare the sum of observations to the source count. Counter row IDs are unused sequence numbers.
* Payload changes preserve the upstream response separately, including fields the tracker never parsed. Start empty each month. At each poll with a payload, apply the changed [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901) paths parent first. Object and array kinds create empty containers. Replace scalars, distinguish null from absent, and remove absent array indices in descending order. Numbers are unscaled integers divided by ten to the given decimal places. Polls without payloads do not change this baseline.
* Deltas and anomaly records retain their original IDs. Marks are the final high-water table as of each guild's last poll. Check their counts against the source, including marks. Event definitions and the July result move into the website.

Before retiring the source, confirm these queries return no rows. If either returns a row, extend the export before proceeding.

```sql
SELECT DISTINCT key FROM tracker_anomalies CROSS JOIN LATERAL jsonb_object_keys(details) AS key
WHERE key NOT IN ('previous_current_guild_raids','current_guild_raids','guild_prefix',
                  'payload_hash','fetched_at','newest_stored_fetched_at','member_count');

SELECT 'unmatched mark' FROM member_raid_high_water h
WHERE NOT EXISTS (SELECT FROM guild_snapshots s WHERE s.guild_uuid = h.guild_uuid) LIMIT 1;
```
