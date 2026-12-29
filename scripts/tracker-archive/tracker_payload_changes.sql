SELECT * FROM tracker_payload_changes
WHERE at >= $1 AND at < $2
ORDER BY guild_uuid, path COLLATE "C", at, id
