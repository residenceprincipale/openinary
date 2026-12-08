"use client";

import { Btn, I, Menu, MenuItem, Sec, SettingsPage, TextField, Toggle, errText } from "@openinary/dashboard";
import { useOpeninary } from "@openinary/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

type Defaults = {
  image: { quality: number | null; crop: string | null; gravity: string | null };
  video: { quality: number; autoDownscale: boolean };
};

const CROPS = ["fill", "fit", "scale", "crop", "pad"];
const GRAVITIES = ["center", "north", "south", "east", "west", "face", "auto"];
const SAMPLE: Defaults = { image: { quality: null, crop: null, gravity: null }, video: { quality: 60, autoDownscale: true } };
const AUTO = "Auto";
const KEY = ["openinary", "transform-defaults"];

function Pick({ label, value, options, onPick }: { label: string; value: string | null; options: string[]; onPick: (v: string | null) => void }) {
  return (
    <div className="row">
      <div className="t">
        <b>{label}</b>
      </div>
      <Menu
        width={180}
        trigger={
          <Btn>
            {value ?? AUTO}
            <I n="updown" s="xs" />
          </Btn>
        }
      >
        <MenuItem checked={value === null} onSelect={() => onPick(null)}>
          {AUTO}
        </MenuItem>
        {options.map((o) => (
          <MenuItem key={o} checked={o === value} onSelect={() => onPick(o)}>
            {o}
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
}

export function TransformsTab() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const qc = useQueryClient();
  const saved = useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<Defaults> => {
      const res = await fetch(`${apiBaseUrl}/config/transforms`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).data;
    },
  });
  const [draft, setDraft] = useState<Defaults | null>(null);
  const [saving, setSaving] = useState(false);
  const d = draft ?? saved.data ?? SAMPLE;
  const set = <K extends keyof Defaults>(k: K, patch: Partial<Defaults[K]>) => setDraft({ ...d, [k]: { ...d[k], ...patch } });
  const quality = (n: number | null) => n === null || (Number.isInteger(n) && n >= 1 && n <= 100);
  const valid = quality(d.image.quality) && quality(d.video.quality);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch(`${apiBaseUrl}/config/transforms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: d.image, video: d.video }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
      await qc.invalidateQueries({ queryKey: KEY });
      setDraft(null);
      toast.success("Defaults saved");
    } catch (e) {
      toast.error(errText(e, "Couldn't save the defaults"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsPage
      title="Transforms"
      form
      className="sa"
      acts={
        <Btn v="pri" icon="check" loading={saving} disabled={!draft || !valid} onClick={save}>
          Save
        </Btn>
      }
    >
      <Skeleton loading={!saved.data && !saved.error} id="transform-defaults" label="Loading the defaults">
        <Sec title="Images" meta="Used when a URL sets no q_, c_ or g_. Auto keeps the built-in choice per format." />
        <div className="card" style={{ marginBottom: "var(--secgap)" }}>
          <div className="row sa-block" style={{ borderTop: 0 }}>
            <TextField
              label="Quality (1-100)"
              type="number"
              min={1}
              max={100}
              placeholder="Auto (AVIF 80, WebP 85, JPEG 90)"
              value={d.image.quality ?? ""}
              onChange={(e) => set("image", { quality: e.target.value === "" ? null : Number(e.target.value) })}
              error={quality(d.image.quality) ? undefined : "Between 1 and 100."}
            />
          </div>
          <Pick label="Crop mode" value={d.image.crop} options={CROPS} onPick={(crop) => set("image", { crop })} />
          <Pick label="Gravity" value={d.image.gravity} options={GRAVITIES} onPick={(gravity) => set("image", { gravity })} />
        </div>
        <Sec title="Videos" meta="Used when a transcode sets no q_." />
        <div className="card">
          <div className="row sa-block" style={{ borderTop: 0 }}>
            <TextField
              label="Quality (1-100)"
              type="number"
              min={1}
              max={100}
              value={d.video.quality}
              onChange={(e) => set("video", { quality: Number(e.target.value) })}
              error={quality(d.video.quality) ? undefined : "Between 1 and 100."}
            />
          </div>
          <div className="row">
            <div className="t">
              <b>Downscale to 720p</b>
              <span className="f">Large videos shrink before encoding unless the URL sets w_ or h_.</span>
            </div>
            <Toggle label="Downscale to 720p" on={d.video.autoDownscale} onChange={(autoDownscale) => set("video", { autoDownscale })} />
          </div>
        </div>
      </Skeleton>
    </SettingsPage>
  );
}
