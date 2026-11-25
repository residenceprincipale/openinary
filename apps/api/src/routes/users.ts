import { Hono } from "hono";
import { getDb } from "shared";
import { logger, serializeError } from "@openinary/core/light";
import { apiKeyAuth, type AuthVariables } from "../middleware/auth";

const usersRoute = new Hono<AuthVariables>();
usersRoute.use("/*", apiKeyAuth);

/** id/name/email of shareable users; any authenticated user may call it. */
usersRoute.get("/list", (c) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Authentication required" }, 401);
    const users = getDb()
      .prepare(
        "SELECT id, name, email FROM user WHERE role != 'admin' ORDER BY name ASC",
      )
      .all();
    return c.json(users);
  } catch (error) {
    logger.error({ error: serializeError(error) }, "Failed to list users");
    return c.json({ error: "Failed to list users" }, 500);
  }
});

export default usersRoute;
