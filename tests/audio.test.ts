import { describe, it, expect } from "bun:test";
import { buildWslPlaybackScript, resolvePlayback, type PlaybackCommand } from "../src/audio";

const SOUND = "/home/tino/.config/peon-ping/packs/sc_marine/sounds/StandinBy.mp3";

describe("resolvePlayback", () => {
  it("uses afplay on mac", () => {
    expect(resolvePlayback("mac", SOUND, 0.5)).toEqual({
      bin: "afplay",
      args: ["-v", "0.5", SOUND],
    });
  });

  it("returns null on unknown platforms", () => {
    expect(resolvePlayback("unknown", SOUND, 0.5)).toBeNull();
  });

  it("returns a command or null on linux, never a powershell fallback", () => {
    const cmd = resolvePlayback("linux", SOUND, 0.5);
    if (cmd) expect(cmd.bin).not.toBe("powershell.exe");
  });

  it("prefers a WSLg pulse player over powershell when audio is available", () => {
    const cmd = resolvePlayback("wsl", SOUND, 0.5);
    // On a WSL host with WSLg this must be a Linux player; without WSLg it is PowerShell.
    if (cmd?.bin !== "powershell.exe") {
      expect(["pw-play", "paplay", "ffplay", "mpv", "play"]).toContain(cmd!.bin);
    }
  });

  it("never spawns a shell for playback", () => {
    for (const platform of ["mac", "linux", "wsl"] as const) {
      const cmd: PlaybackCommand | null = resolvePlayback(platform, SOUND, 0.5);
      if (!cmd) continue;
      expect(cmd.bin).not.toContain(" ");
      expect(cmd.bin).not.toMatch(/[;&|`$]/);
    }
  });

  it("clamps paplay volume to the 0-65536 range", () => {
    // paplay is the first pulse player on most WSL/Arch setups; skip when absent.
    const cmd = resolvePlayback("linux", SOUND, 2);
    if (cmd?.bin === "paplay") {
      const vol = cmd.args.find((a: string) => a.startsWith("--volume="));
      expect(vol).toBe("--volume=65536");
    }
  });
});

describe("buildWslPlaybackScript", () => {
  it("translates the sound path instead of flipping slashes on a Linux path", () => {
    const script = buildWslPlaybackScript(SOUND, 0.5);
    expect(script).toContain("wsl.localhost");
    expect(script).not.toContain("\\home\\tino");
    expect(script).toContain("file://///wsl.localhost/");
  });

  it("sets the requested volume", () => {
    expect(buildWslPlaybackScript(SOUND, 0.8)).toContain("$p.Volume = 0.8");
  });

  it("quotes the URI so single quotes cannot break out of the literal", () => {
    const script = buildWslPlaybackScript("/home/tino/it's a sound.mp3", 0.5);
    expect(script).toContain("it''s a sound.mp3");
  });
});
