WITH final AS (
    SELECT guild_uuid, max(fetched_at) AS at FROM guild_snapshots GROUP BY guild_uuid
)
SELECT guild_uuid, player_uuid, at, current_guild_raids
FROM member_raid_high_water JOIN final USING (guild_uuid)
WHERE at >= $1 AND at < $2
ORDER BY guild_uuid, player_uuid
