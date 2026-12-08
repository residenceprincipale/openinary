"use client";

import { Btn, ConfirmModal, Sec, SettingsPage, errText } from "@openinary/dashboard";
import { formatFileSize, useOpeninary } from "@openinary/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

type CacheFile = { name?: string; key?: string; size: number };
type Side = { totalFiles: number; totalSize: number; files: CacheFile[] };
type Stats = { local: Side; cloud: Side & { enabled: boolean } };

const EMPTY: Side = { totalFiles: 0, totalSize: 0, files: [] };
const MAX_ROWS = 200;

export function CacheTab() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const [confirm, setConfirm] = useState(false);
  const stats = useQuery({
    queryKey: ["openinary", "cache-stats"],
    queryFn: async (): Promise<Stats> => {
      const res = await fetch(`${apiBaseUrl}/cache/stats`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).data;
    },
  });

  const call = async (url: string, done: string) => {
    try {
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
      toast.success(done);
    } catch (e) {
      toast.error(errText(e, "Couldn't delete it"));
    } finally {
      await stats.refetch();
    }
  };
  const remove = (f: CacheFile) =>
    call(
      f.name
        ? `${apiBaseUrl}/cache/${encodeURIComponent(f.name)}`
        : `${apiBaseUrl}/cache/cloud/${(f.key ?? "").split("/").map(encodeURIComponent).join("/")}`,
      "Cache entry deleted",
    );

  const s = stats.data;
  const section = (title: string, side: Side) => (
    <>
      <Sec title={title} meta={`${side.totalFiles} files, ${formatFileSize(side.totalSize)}`} />
      <div className="card" style={{ marginBottom: "var(--secgap)" }}>
        {side.files.length === 0 ? (
          <div className="row" style={{ borderTop: 0 }}>
            <span className="f">Empty</span>
          </div>
        ) : (
          side.files.slice(0, MAX_ROWS).map((f, i) => {
            const id = f.name ?? f.key ?? "";
            return (
              <div key={id} className="row" style={i ? undefined : { borderTop: 0 }}>
                <div className="t">
                  <span className="mono trunc" title={id}>
                    {id}
                  </span>
                </div>
                <span className="f">{formatFileSize(f.size)}</span>
                <Btn v="sm ghost" onClick={() => remove(f)}>
                  Delete
                </Btn>
              </div>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <SettingsPage
      title="Cache"
      acts={
        <Btn icon="trash" disabled={!s} onClick={() => setConfirm(true)}>
          Clear all
        </Btn>
      }
    >
      <Skeleton loading={!s && !stats.error} id="cache-stats" label="Loading the cache">
        {section("This server", s?.local ?? EMPTY)}
        {s?.cloud.enabled && section("Bucket", s.cloud)}
      </Skeleton>
      <ConfirmModal
        open={confirm}
        onOpenChange={setConfirm}
        title="Clear the cache?"
        desc="Every transformed image and video is deleted, here and in the bucket. They are rebuilt on the next request, slower that first time."
        action="Clear cache"
        onConfirm={() => call(`${apiBaseUrl}/cache`, "Cache cleared")}
      />
    </SettingsPage>
  );
}
