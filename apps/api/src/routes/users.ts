import { Hono } from "hono";
import { getDatabase } from "shared";
import { logger, serializeError } from "@openinary/core";
import { apiKeyAuth, type AuthVariables } from "../middleware/auth";

const usersRoute = new Hono<AuthVariables>();
usersRoute.use("/*", apiKeyAuth);

/** id/name/email of shareable users, for the admin-only share dialog. */
usersRoute.get("/list", async (c) => {
  try {
    const user = c.get("user");
    if (!user) return c.json({ error: "Authentication required" }, 401);
    if (user.role !== "admin") return c.json({ error: "Admin access required" }, 403);
    const users = await (await getDatabase())
      .selectFrom("user")
      .select(["id", "name", "email"])
      .where("role", "!=", "admin")
      .orderBy("name", "asc")
      .execute();
    return c.json(users);
  } catch (error) {
    logger.error({ error: serializeError(error) }, "Failed to list users");
    return c.json({ error: "Failed to list users" }, 500);
  }
});

export default usersRoute;
