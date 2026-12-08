"use client";

import { AssetsView, Btn, Menu, MenuItem, Meter, Modal, errText } from "@openinary/dashboard";
import { encodePath, invalidateStorage, type StorageFile, useOpeninary } from "@openinary/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useRole } from "@/lib/auth-client";

type Grant = { user_id: string; email: string | null; name: string | null; permission: string };
type Person = { id: string; email: string; name: string };

const PERMISSIONS: Record<string, string> = { view: "Can view", edit: "Can edit", admin: "Can manage" };

async function ok(res: Response, fallback: string) {
  if (res.ok) return res;
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? body?.message ?? fallback);
}

function ShareModal({ folder, onClose }: { folder: { path: string; name: string } | null; onClose: () => void }) {
  const { apiBaseUrl, fetch } = useOpeninary();
  const [permission, setPermission] = useState("edit");
  const grants = useQuery({
    queryKey: ["openinary", "folder-grants", apiBaseUrl, folder?.path],
    enabled: !!folder,
    queryFn: async (): Promise<Grant[]> => {
      const res = await ok(await fetch(`${apiBaseUrl}/storage/permissions?path=${encodeURIComponent(folder!.path)}`), "Couldn't load who has access");
      return (await res.json()).data ?? [];
    },
  });
  const people = useQuery({
    queryKey: ["openinary", "shareable-users", apiBaseUrl],
    enabled: !!folder,
    queryFn: async (): Promise<Person[]> => (await (await ok(await fetch(`${apiBaseUrl}/users/list`), "Couldn't load people")).json()) ?? [],
  });

  const change = async (method: "POST" | "DELETE", body: object, done: string) => {
    try {
      await ok(
        await fetch(`${apiBaseUrl}/storage/permissions`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folderPath: folder!.path, ...body }),
        }),
        "Couldn't change access",
      );
      toast.success(done);
    } catch (e) {
      toast.error(errText(e, "Couldn't change access"));
    } finally {
      await grants.refetch();
    }
  };

  const available = (people.data ?? []).filter((p) => !grants.data?.some((g) => g.user_id === p.id));
  return (
    <Modal
      open={!!folder}
      onOpenChange={(o) => !o && onClose()}
      title={`Share “${folder?.name || "All assets"}”`}
      desc="Someone given a folder sees only their folders. Everyone else keeps seeing everything."
      foot={<Btn onClick={onClose}>Done</Btn>}
    >
      <div className="card" style={{ marginBottom: 16 }}>
        {(grants.data ?? []).length === 0 ? (
          <div className="row" style={{ borderTop: 0 }}>
            <span className="f">{grants.isLoading ? "Loading…" : "Nobody has been given this folder yet."}</span>
          </div>
        ) : (
          grants.data!.map((g, i) => (
            <div key={g.user_id} className="row" style={i ? undefined : { borderTop: 0 }}>
              <div className="t">
                <b className="trunc">{g.name || g.email}</b>
                <span className="f">{PERMISSIONS[g.permission] ?? g.permission}</span>
              </div>
              <Btn v="sm ghost" onClick={() => change("DELETE", { userId: g.user_id }, "Access removed")}>
                Remove
              </Btn>
            </div>
          ))
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <Menu
          align="start"
          width={280}
          trigger={
            <Btn icon="plus" disabled={!available.length}>
              {available.length ? "Add someone" : "Everyone already has it"}
            </Btn>
          }
        >
          {available.map((p) => (
            <MenuItem key={p.id} onSelect={() => change("POST", { userId: p.id, permission }, `Shared with ${p.name || p.email}`)}>
              {p.name || p.email}
            </MenuItem>
          ))}
        </Menu>
        <Menu align="start" width={180} trigger={<Btn>{PERMISSIONS[permission]}</Btn>}>
          {Object.entries(PERMISSIONS).map(([value, label]) => (
            <MenuItem key={value} checked={value === permission} onSelect={() => setPermission(value)}>
              {label}
            </MenuItem>
          ))}
        </Menu>
      </div>
    </Modal>
  );
}

function useReplace() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<StorageFile | null>(null);
  const ext = target?.name.slice(target.name.lastIndexOf(".")).toLowerCase() ?? "";

  const upload = async (file: File) => {
    if (!target) return;
    const form = new FormData();
    form.append("file", file);
    await toast
      .promise(
        (async () => {
          await ok(await fetch(`${apiBaseUrl}/storage/replace/${encodePath(target.path)}`, { method: "PUT", body: form }), `Couldn't replace "${target.name}"`);
          await invalidateStorage(qc);
        })(),
        { loading: `Replacing "${target.name}"…`, success: `Replaced "${target.name}"`, error: (e) => errText(e, "Replace failed") },
      )
      .unwrap()
      .catch(() => {});
  };

  const picker = (
    <input
      ref={input}
      type="file"
      hidden
      accept={ext}
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        if (!file.name.toLowerCase().endsWith(ext)) return toast.error(`Pick a ${ext} file: the URL keeps its extension.`);
        void upload(file);
      }}
    />
  );
  const open = (file: StorageFile) => {
    setTarget(file);
    setTimeout(() => input.current?.click());
  };
  return { picker, open };
}

type ServerInfo = { maxFileSizeMB: number; storageLimitMB: number; storageUsedMB: number; transformsDisabled?: boolean };

function StatusLine() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const { data } = useQuery({
    queryKey: ["openinary", "server-config", apiBaseUrl],
    queryFn: async (): Promise<ServerInfo> => (await (await ok(await fetch(`${apiBaseUrl}/config/server`), "")).json()).data,
    staleTime: 30_000,
  });
  if (!data) return null;
  return (
    <div className="f" style={{ display: "flex", gap: 16, alignItems: "center", padding: "12px 0", fontSize: 12 }}>
      <span>Up to {data.maxFileSizeMB} MB per file</span>
      {data.storageLimitMB > 0 && (
        <span style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 180 }}>
          <Meter p={Math.min(100, (data.storageUsedMB / data.storageLimitMB) * 100)} />
          {data.storageUsedMB} / {data.storageLimitMB} MB
        </span>
      )}
      {data.transformsDisabled && <span>Transforms off</span>}
    </div>
  );
}

export function Assets() {
  const { readOnly } = useOpeninary();
  const admin = useRole() === "admin";
  const [share, setShare] = useState<{ path: string; name: string } | null>(null);
  const replace = useReplace();
  return (
    <>
      <AssetsView
        guides={false}
        fileItems={(f) => (
          <MenuItem icon="upload" onSelect={() => replace.open(f)}>
            Replace file…
          </MenuItem>
        )}
        folderItems={(f) =>
          admin && (
            <MenuItem icon="users" onSelect={() => setShare(f)}>
              Share…
            </MenuItem>
          )
        }
        after={<StatusLine />}
      />
      {!readOnly && replace.picker}
      <ShareModal folder={share} onClose={() => setShare(null)} />
    </>
  );
}
