import type { RequestHandler } from "./$types";
import { cardImage } from "#lib/server/discordCards.js";

export const GET: RequestHandler = ({ params }) => cardImage(params.kind, params.name);
