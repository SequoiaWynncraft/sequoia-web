SELECT * FROM tracker_counters
WHERE at >= $1 AND at < $2
ORDER BY guild_uuid, player_uuid, at, first_poll
