import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import type { TransformDefaults } from "@openinary/core";

/**
 * Where the config page persists its settings. Sits beside the auth database
 * so it lands on the same mounted volume in Docker.
 */
export const DATA_DIR =
  process.env.DATA_DIR ??
  (process.env.DB_PATH
    ? dirname(process.env.DB_PATH)
    : join(process.cwd(), "data"));
export const CONFIG_PATH = join(DATA_DIR, "transforms.json");

export interface AppConfig {
  image: { quality: number | null; crop: string | null; gravity: string | null };
  video: { quality: number; autoDownscale: boolean };
}

export const DEFAULT_CONFIG: AppConfig = {
  image: { quality: null, crop: null, gravity: null },
  video: { quality: 60, autoDownscale: true },
};

type SavedConfig = { image?: Partial<AppConfig["image"]>; video?: Partial<AppConfig["video"]> };

/** Keeps only the settings the engine applies, so stray keys never persist. */
export function mergeConfig(base: AppConfig, patch: SavedConfig): AppConfig {
  const image = { ...base.image, ...patch.image };
  const video = { ...base.video, ...patch.video };
  return {
    image: { quality: image.quality, crop: image.crop, gravity: image.gravity },
    video: { quality: video.quality, autoDownscale: video.autoDownscale },
  };
}

export function readConfig(): AppConfig {
  try {
    if (existsSync(CONFIG_PATH)) {
      return mergeConfig(DEFAULT_CONFIG, JSON.parse(readFileSync(CONFIG_PATH, "utf-8")));
    }
  } catch {
    // Unreadable config falls back to defaults rather than failing startup.
  }
  return DEFAULT_CONFIG;
}

export function writeConfig(config: AppConfig): void {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

export function getTransformDefaults(): TransformDefaults {
  let saved: SavedConfig;
  try {
    if (!existsSync(CONFIG_PATH)) return {};
    saved = JSON.parse(readFileSync(CONFIG_PATH, "utf-8"));
  } catch {
    return {};
  }
  return {
    image: {
      quality: saved.image?.quality ?? undefined,
      crop: (saved.image?.crop ?? undefined) as NonNullable<TransformDefaults["image"]>["crop"],
      gravity: (saved.image?.gravity ?? undefined) as NonNullable<TransformDefaults["image"]>["gravity"],
    },
    video: {
      quality: saved.video?.quality,
      autoDownscale: saved.video?.autoDownscale,
    },
  };
}
