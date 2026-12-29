SELECT player_uuid, observed_at AS at, id, from_snapshot_id, to_snapshot_id,
       username, rank, raid_delta, previous_current_guild_raids, current_guild_raids
FROM member_raid_deltas
WHERE observed_at >= $1 AND observed_at < $2
ORDER BY player_uuid, observed_at, id
