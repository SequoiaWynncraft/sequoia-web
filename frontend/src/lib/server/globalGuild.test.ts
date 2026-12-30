import { expect, it } from "vitest";

import { getGuildStatsByName } from "#lib/server/globalGuild.js";

it("shows a guild that never fought a war", async () => {
  const guild = {
    name: "Quiet Orchard",
    prefix: "QOR",
    level: 3,
    xpPercent: 10,
    territories: 0,
    wars: null,
    raids: 0,
    online: 0,
    members: { total: 0 },
  };

  const stats = await getGuildStatsByName(async () => Response.json(guild), "Quiet Orchard");

  expect(stats?.guild).toMatchObject({ name: "Quiet Orchard", wars: 0, raids: 0 });
});
