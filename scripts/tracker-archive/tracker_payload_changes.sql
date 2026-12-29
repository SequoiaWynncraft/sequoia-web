WITH polls AS (
    SELECT guild_uuid, id, fetched_at, raw_payload,
           lag(raw_payload) OVER (PARTITION BY guild_uuid ORDER BY fetched_at, id) AS prior
    FROM guild_snapshots
    WHERE fetched_at >= $1 AND fetched_at < $2 AND raw_payload IS NOT NULL
)
SELECT guild_uuid, fetched_at AS at, id, path, kind,
       CASE WHEN kind = 'string' THEN value #>> '{}' END AS string_value,
       CASE WHEN kind = 'boolean' THEN value::boolean END AS boolean_value,
       CASE WHEN kind = 'number' THEN replace(value::text, '.', '')::bigint END AS unscaled,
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
    SELECT path, coalesce(jsonb_typeof(value), 'absent') AS kind, value
    FROM changes
    WHERE jsonb_typeof(old) IS DISTINCT FROM jsonb_typeof(value)
       OR jsonb_typeof(value) NOT IN ('array', 'object')
) fields
ORDER BY guild_uuid, path COLLATE "C", fetched_at, id
