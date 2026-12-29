BEGIN;
SET LOCAL TIME ZONE 'UTC';

CREATE MATERIALIZED VIEW tracker_counters AS
WITH polls AS (
    SELECT id, guild_uuid, fetched_at,
           lag(id) OVER (PARTITION BY guild_uuid, date_trunc('month', fetched_at) ORDER BY fetched_at, id) AS prior
    FROM guild_snapshots
), samples AS (
    SELECT p.guild_uuid, p.fetched_at, c.*,
           p.prior IS DISTINCT FROM lag(c.snapshot_id) OVER history OR
           ROW(c.username, c.rank, c.online, c.joined_at, c.current_guild_raids, c.total_guild_raids,
               c.captured_at - p.fetched_at) IS DISTINCT FROM
           lag(ROW(c.username, c.rank, c.online, c.joined_at, c.current_guild_raids, c.total_guild_raids,
                   c.captured_at - p.fetched_at)) OVER history AS changed
    FROM polls p JOIN member_raid_counters c ON c.snapshot_id = p.id
    WINDOW history AS (PARTITION BY p.guild_uuid, c.player_uuid ORDER BY p.fetched_at, p.id)
), runs AS (
    SELECT *, sum(changed::integer) OVER (
        PARTITION BY guild_uuid, player_uuid ORDER BY fetched_at, snapshot_id
    ) AS run
    FROM samples
)
SELECT guild_uuid, player_uuid, min(fetched_at) AS at,
       (array_agg(snapshot_id ORDER BY fetched_at, snapshot_id))[1] AS first_poll,
       (array_agg(snapshot_id ORDER BY fetched_at DESC, snapshot_id DESC))[1] AS last_poll,
       count(*) AS observations, username, rank, online, joined_at,
       current_guild_raids, total_guild_raids,
       (extract(epoch FROM captured_at - fetched_at) * 1000000)::bigint AS capture_offset_us
FROM runs
GROUP BY guild_uuid, player_uuid, run, username, rank, online, joined_at,
         current_guild_raids, total_guild_raids, captured_at - fetched_at;

CREATE MATERIALIZED VIEW tracker_payload_changes AS
WITH polls AS (
    SELECT guild_uuid, id, fetched_at, raw_payload,
           lag(raw_payload) OVER (PARTITION BY guild_uuid, date_trunc('month', fetched_at) ORDER BY fetched_at, id) AS prior
    FROM guild_snapshots
    WHERE raw_payload IS NOT NULL
)
SELECT guild_uuid, fetched_at AS at, id, path, kind,
       CASE WHEN kind = 'string' THEN value #>> '{}' END AS string_value,
       CASE WHEN kind = 'boolean' THEN value::boolean END AS boolean_value,
       CASE WHEN kind = 'number' AND length(digits) <= 18 THEN digits::bigint END AS unscaled,
       CASE WHEN kind = 'number' AND length(digits) > 18 THEN digits END AS wide_unscaled,
       CASE WHEN kind = 'number' THEN scale(value::numeric) END AS decimal_places
FROM polls
CROSS JOIN LATERAL (
    WITH RECURSIVE changes(path, old, value) AS (
        SELECT ''::text, prior, raw_payload WHERE prior IS DISTINCT FROM raw_payload
        UNION ALL
        SELECT path || '/' || replace(replace(child.key, '~', '~0'), '/', '~1'),
               child.before, child.after
        FROM changes
        CROSS JOIN LATERAL (
            SELECT key, a.value AS before, b.value AS after
            FROM jsonb_each(CASE WHEN jsonb_typeof(old) = 'object' THEN old END) a
            FULL JOIN jsonb_each(CASE WHEN jsonb_typeof(changes.value) = 'object' THEN changes.value END) b USING (key)
            WHERE jsonb_typeof(changes.value) = 'object'
            UNION ALL
            SELECT (ordinality - 1)::text, a.value, b.value
            FROM jsonb_array_elements(CASE WHEN jsonb_typeof(old) = 'array' THEN old END) WITH ORDINALITY a
            FULL JOIN jsonb_array_elements(CASE WHEN jsonb_typeof(changes.value) = 'array' THEN changes.value END) WITH ORDINALITY b
                USING (ordinality)
            WHERE jsonb_typeof(changes.value) = 'array'
        ) child
        WHERE child.before IS DISTINCT FROM child.after
    )
    SELECT path, coalesce(jsonb_typeof(value), 'absent') AS kind, value,
           CASE WHEN jsonb_typeof(value) = 'number' THEN replace(value::text, '.', '') END AS digits
    FROM changes
    WHERE jsonb_typeof(old) IS DISTINCT FROM jsonb_typeof(value)
       OR jsonb_typeof(value) NOT IN ('array', 'object')
) fields;


DO $$
BEGIN
    IF (SELECT sum(observations) FROM tracker_counters) IS DISTINCT FROM (SELECT count(*) FROM member_raid_counters) THEN
        RAISE EXCEPTION 'Counter observation count changed';
    END IF;
    IF EXISTS (
        SELECT FROM tracker_anomalies CROSS JOIN LATERAL jsonb_object_keys(details) AS key
        WHERE key NOT IN ('previous_current_guild_raids','current_guild_raids','guild_prefix',
                          'payload_hash','fetched_at','newest_stored_fetched_at','member_count')
    ) THEN
        RAISE EXCEPTION 'Unmapped anomaly details';
    END IF;
    IF EXISTS (
        SELECT FROM member_raid_high_water h
        WHERE NOT EXISTS (SELECT FROM guild_snapshots s WHERE s.guild_uuid = h.guild_uuid)
    ) THEN
        RAISE EXCEPTION 'Unmatched high-water mark';
    END IF;
END $$;

COMMIT;
