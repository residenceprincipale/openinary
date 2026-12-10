#!/usr/bin/env node
import { closeDatabase, getDatabase } from "shared";
import { getAuth } from "shared/auth";

const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith("--"));
const [email, password, name] = args.filter((a) => !a.startsWith("--"));

if (!email || !password) {
  console.error("Usage: add-user <email> <password> [name] [--admin]");
  process.exit(1);
}

const role = flags.includes("--admin") ? "admin" : "member";

try {
  const auth = await getAuth();
  const { user } = await auth.api.signUpEmail({
    body: { email, password, name: name || email.split("@")[0] },
  });
  await (await getDatabase())
    .updateTable("user")
    .set({ role })
    .where("id", "=", user.id)
    .execute();
  console.log(`User created: ${email} (${role})`);
} catch (error) {
  console.error("Failed:", error.message || error);
  process.exitCode = 1;
} finally {
  await closeDatabase().catch(() => {});
}
