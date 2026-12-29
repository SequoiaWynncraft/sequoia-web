SELECT player_uuid, created_at AS at, id, snapshot_id, username, anomaly_type,
       (details->>'previous_current_guild_raids')::bigint AS previous_current_guild_raids,
       (details->>'current_guild_raids')::bigint AS current_guild_raids,
       details->>'guild_prefix' AS guild_prefix, details->>'payload_hash' AS payload_hash,
       details->>'fetched_at' AS fetched_at, details->>'newest_stored_fetched_at' AS newest_stored_fetched_at,
       (details->>'member_count')::integer AS member_count
FROM tracker_anomalies
WHERE created_at >= $1 AND created_at < $2
ORDER BY player_uuid, created_at, id
