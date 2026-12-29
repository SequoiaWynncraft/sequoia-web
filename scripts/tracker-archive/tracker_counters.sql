WITH polls AS (
    SELECT id, guild_uuid, fetched_at,
           lag(id) OVER (PARTITION BY guild_uuid ORDER BY fetched_at, id) AS prior
    FROM guild_snapshots
    WHERE fetched_at >= $1 AND fetched_at < $2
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
         current_guild_raids, total_guild_raids, captured_at - fetched_at
ORDER BY guild_uuid, player_uuid, at, first_poll
