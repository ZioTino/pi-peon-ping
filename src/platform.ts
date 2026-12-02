import { accessSync, constants, existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { platform as osPlatform } from "node:os";

export type Platform = "mac" | "linux" | "wsl" | "unknown";

/** Players that can render audio through a PulseAudio/PipeWire server, including WSLg. */
export const PULSE_PLAYERS = ["pw-play", "paplay", "ffplay", "mpv", "play"] as const;

/** Full Linux fallback chain; `aplay` is ALSA-only, so it is useless in WSL without a sound server. */
export const LINUX_PLAYERS = [...PULSE_PLAYERS, "aplay"] as const;

export function detectPlatform(): Platform {
  const p = osPlatform();
  if (p === "darwin") return "mac";
  if (p === "linux") {
    try {
      const version = readFileSync("/proc/version", "utf8");
      if (/microsoft/i.test(version)) return "wsl";
    } catch {}
    return "linux";
  }
  return "unknown";
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve an executable the way a shell would, without spawning one.
 * Returns the absolute path, or null when the command is not on PATH.
 */
export function findExecutable(
  cmd: string,
  pathEnv: string = process.env.PATH ?? "",
): string | null {
  if (cmd.includes("/")) return isExecutable(cmd) ? cmd : null;
  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, cmd);
    if (isExecutable(candidate)) return candidate;
  }
  return null;
}

export function commandExists(cmd: string, pathEnv?: string): boolean {
  return findExecutable(cmd, pathEnv) !== null;
}

/** First available command from `candidates`, mirroring shell PATH lookup order. */
export function detectPlayer(
  candidates: readonly string[],
  pathEnv?: string,
): string | null {
  for (const cmd of candidates) {
    if (commandExists(cmd, pathEnv)) return cmd;
  }
  return null;
}

let cachedLinuxPlayer: string | null | undefined;

export function detectLinuxPlayer(): string | null {
  if (cachedLinuxPlayer !== undefined) return cachedLinuxPlayer;
  cachedLinuxPlayer = detectPlayer(LINUX_PLAYERS);
  return cachedLinuxPlayer;
}

/**
 * WSLg exposes the Windows audio stack through a PulseAudio server
 * (`PULSE_SERVER=unix:/mnt/wslg/PulseServer`, or a socket in `XDG_RUNTIME_DIR`).
 * When it is reachable, a Linux player can play sound directly and spawning
 * `powershell.exe` is unnecessary.
 */
export function detectWslgAudio(
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync,
): boolean {
  const pulseServer = env.PULSE_SERVER?.trim();
  if (pulseServer) {
    const unix = /^unix:(.+)$/i.exec(pulseServer);
    if (unix) return exists(unix[1]);
    return true;
  }

  const runtimeDir = env.XDG_RUNTIME_DIR?.trim();
  if (runtimeDir) {
    if (exists(join(runtimeDir, "pulse", "native"))) return true;
    if (exists(join(runtimeDir, "pipewire-0"))) return true;
  }

  return exists("/mnt/wslg/PulseServer");
}

/**
 * Linux player usable inside WSL, or null when WSLg audio is unavailable and
 * playback has to fall back to PowerShell.
 */
export function detectWslPlayer(
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync,
  pathEnv?: string,
): string | null {
  if (!detectWslgAudio(env, exists)) return null;
  return detectPlayer(PULSE_PLAYERS, pathEnv);
}
