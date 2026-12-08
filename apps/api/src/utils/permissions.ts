import crypto from "crypto";
import type { Context } from "hono";
import { getDatabase } from "shared";
import type { StorageAccess } from "@openinary/core";
import type { AuthVariables } from "../middleware/auth";

export interface FolderPermission {
  id: string;
  folder_path: string;
  user_id: string;
  permission: string;
  created_by: string;
  created_at: number;
  email?: string | null;
  name?: string | null;
}

function selfAndParents(path: string): string[] {
  const segments = path.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  const prefixes = [""];
  for (const segment of segments) {
    const previous = prefixes[prefixes.length - 1];
    prefixes.push(previous ? `${previous}/${segment}` : segment);
  }
  return prefixes;
}

/** True when `userId` has a grant on `path` or on one of its parents. */
export async function hasPermission(path: string, userId: string): Promise<boolean> {
  const row = await (await getDatabase())
    .selectFrom("folder_permissions")
    .select("id")
    .where("user_id", "=", userId)
    .where("folder_path", "in", selfAndParents(path))
    .executeTakeFirst();
  return !!row;
}

export async function getUserAccessiblePaths(userId: string): Promise<string[]> {
  const rows = await (await getDatabase())
    .selectFrom("folder_permissions")
    .select("folder_path")
    .distinct()
    .where("user_id", "=", userId)
    .execute();
  return rows.map((row) => row.folder_path);
}

export async function grantPermission(
  folderPath: string,
  userId: string,
  grantedBy: string,
  permission: "view" | "edit" | "admin" = "edit",
): Promise<void> {
  await (await getDatabase())
    .insertInto("folder_permissions")
    .values({
      id: crypto.randomUUID(),
      folder_path: folderPath,
      user_id: userId,
      permission,
      created_by: grantedBy,
      created_at: Date.now(),
    })
    .onConflict((oc) =>
      oc.columns(["folder_path", "user_id"]).doUpdateSet({ permission }),
    )
    .execute();
}

export async function revokePermission(folderPath: string, userId: string): Promise<void> {
  await (await getDatabase())
    .deleteFrom("folder_permissions")
    .where("folder_path", "=", folderPath)
    .where("user_id", "=", userId)
    .execute();
}

/** Grants on one folder, with the users' names for the share dialog. */
export async function listPermissions(folderPath: string): Promise<FolderPermission[]> {
  return (await getDatabase())
    .selectFrom("folder_permissions as p")
    .leftJoin("user as u", "u.id", "p.user_id")
    .selectAll("p")
    .select(["u.email", "u.name"])
    .where("p.folder_path", "=", folderPath)
    .orderBy("u.email", "asc")
    .execute();
}

export async function userIdByEmail(email: string): Promise<string | undefined> {
  const row = await (await getDatabase())
    .selectFrom("user")
    .select("id")
    .where("email", "=", email)
    .executeTakeFirst();
  return row?.id;
}

export const folderAccess: StorageAccess = {
  async visiblePaths(c) {
    const user = (c as Context<AuthVariables>).get("user");
    if (!user) return [];
    if (user.role === "admin") return null;
    const granted = await getUserAccessiblePaths(user.id);
    return granted.length === 0 ? null : granted;
  },
  async canWrite(c, folder) {
    const user = (c as Context<AuthVariables>).get("user");
    if (!user || user.role === "admin") return true;
    if ((await getUserAccessiblePaths(user.id)).length === 0) return true;
    return hasPermission(folder, user.id);
  },
};
