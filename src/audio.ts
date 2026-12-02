import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import {
  detectLinuxPlayer,
  detectPlatform,
  detectWslPlayer,
  type Platform,
} from "./platform";
import { saveState } from "./config";
import { resolveIcon, sendDesktopNotification } from "./notification";
import { getPacksDir, pickSound } from "./packs";
import { getRelayUrl, relayPlayCategory, relayNotify } from "./relay";
import type { PeonConfig, PeonState } from "./types";
import { convertPathToWindows, escapePowerShellLiteral, toFileUri } from "./winpath";

const PLATFORM: Platform = detectPlatform();

let currentSoundPid: number | null = null;

export function killPreviousSound(): void {
  if (currentSoundPid !== null) {
    try {
      process.kill(currentSoundPid);
    } catch {}
    currentSoundPid = null;
  }
}

/**
 * Build the PowerShell `MediaPlayer` script. `file` is a Linux/WSL path; it is
 * translated to a Windows path first, otherwise `MediaPlayer.Open` cannot load it.
 */
export function buildWslPlaybackScript(file: string, volume: number): string {
  const uri = toFileUri(convertPathToWindows(file));
  return [
    "Add-Type -AssemblyName PresentationCore",
    "$p = New-Object System.Windows.Media.MediaPlayer",
    `$p.Open([Uri]::new('${escapePowerShellLiteral(uri)}'))`,
    `$p.Volume = ${volume}`,
    "Start-Sleep -Milliseconds 200",
    "$p.Play()",
    "Start-Sleep -Seconds 3",
    "$p.Close()",
  ].join("\n");
}

function spawnPlayer(cmd: string, args: string[], detached = true): ChildProcess {
  return spawn(cmd, args, { stdio: "ignore", detached });
}

export interface PlaybackCommand {
  bin: string;
  args: string[];
}

/**
 * Resolve how to play `file` on `platform`, or null when nothing can.
 * In WSL, WSLg's PulseAudio server wins; PowerShell is only a fallback.
 */
export function resolvePlayback(
  platform: Platform,
  file: string,
  volume: number,
): PlaybackCommand | null {
  switch (platform) {
    case "mac":
      return { bin: "afplay", args: ["-v", String(volume), file] };

    case "wsl": {
      const player = detectWslPlayer();
      if (player) {
        const cmd = linuxPlaybackCommand(player, file, volume);
        if (cmd) return cmd;
      }
      return {
        bin: "powershell.exe",
        args: ["-NoProfile", "-NonInteractive", "-Command", buildWslPlaybackScript(file, volume)],
      };
    }

    case "linux": {
      const player = detectLinuxPlayer();
      if (!player) return null;
      return linuxPlaybackCommand(player, file, volume);
    }

    default:
      return null;
  }
}

function linuxPlaybackCommand(
  player: string,
  file: string,
  volume: number,
): PlaybackCommand | null {
  const args: Record<string, string[]> = {
    "pw-play": ["--volume", String(volume), file],
    paplay: [`--volume=${Math.max(0, Math.min(65536, Math.round(volume * 65536)))}`, file],
    ffplay: ["-nodisp", "-autoexit", "-volume", String(Math.max(0, Math.min(100, Math.round(volume * 100)))), file],
    mpv: ["--no-video", `--volume=${Math.max(0, Math.min(100, Math.round(volume * 100)))}`, file],
    play: ["-v", String(volume), file],
    aplay: ["-q", file],
  };
  const a = args[player];
  return a ? { bin: player, args: a } : null;
}

export function playSound(file: string, volume: number): void {
  killPreviousSound();

  const cmd = resolvePlayback(PLATFORM, file, volume);
  if (!cmd) return;

  const child = spawnPlayer(cmd.bin, cmd.args);
  child.unref();
  currentSoundPid = child.pid ?? null;
  child.on("error", () => {
    // A missing player must never take pi down with an uncaughtException.
    if (currentSoundPid === child.pid) currentSoundPid = null;
  });
  child.on("exit", () => {
    if (currentSoundPid === child.pid) currentSoundPid = null;
  });
}

export type UiNotify = (message: string, type?: "info" | "warning" | "error") => void;

export function sendNotification(
  title: string,
  body: string,
  config: PeonConfig,
  uiNotify?: UiNotify,
): void {
  if (!config.desktop_notifications) return;

  const relayUrl = getRelayUrl(config.relay_mode);
  if (relayUrl) {
    relayNotify(relayUrl, title, body).catch(() => {});
    return;
  }

  const packPath = join(getPacksDir(), config.default_pack);
  const iconPath = resolveIcon(packPath);
  const sent = sendDesktopNotification(title, body, { iconPath });
  if (!sent && uiNotify) {
    uiNotify(`${title}: ${body}`, "info");
  }
}

export function playCategorySound(category: string, config: PeonConfig, state: PeonState): void {
  if (!config.enabled || state.paused) return;
  if (!config.categories[category]) return;

  const relayUrl = getRelayUrl(config.relay_mode);
  if (relayUrl) {
    relayPlayCategory(relayUrl, category).catch(() => {});
    return;
  }

  const sound = pickSound(category, config, state);
  if (sound) {
    playSound(sound.file, config.volume);
    saveState(state);
  }
}
