SELECT guild_uuid, fetched_at AS at, id, guild_name, guild_prefix, payload_hash,
       raw_payload IS NOT NULL AS has_payload
FROM guild_snapshots
WHERE fetched_at >= $1 AND fetched_at < $2
ORDER BY guild_uuid, fetched_at, id
