import { describe, it, expect } from "bun:test";
import { detectPlatform, type Platform } from "../src/platform";
import { platform as osPlatform } from "node:os";

describe("detectPlatform", () => {
  it("returns a valid platform string", () => {
    const result = detectPlatform();
    const valid: Platform[] = ["mac", "linux", "wsl", "unknown"];
    expect(valid).toContain(result);
  });

  it("matches the current os.platform()", () => {
    const result = detectPlatform();
    const p = osPlatform();

    if (p === "darwin") {
      expect(result).toBe("mac");
    } else if (p === "linux") {
      // Could be "linux" or "wsl"
      expect(["linux", "wsl"]).toContain(result);
    } else {
      expect(result).toBe("unknown");
    }
  });
});

describe("executable lookup", () => {
  it("finds an executable on PATH without spawning a shell", () => {
    const { findExecutable } = require("../src/platform");
    const found = findExecutable("sh", "/bin:/usr/bin");
    expect(found).toBeString();
    expect(found).toMatch(/\/sh$/);
  });

  it("returns null for a missing executable", () => {
    const { findExecutable } = require("../src/platform");
    expect(findExecutable("definitely-not-a-real-binary-xyz", "/bin:/usr/bin")).toBeNull();
  });

  it("does not treat metacharacters in the name as shell syntax", () => {
    const { findExecutable } = require("../src/platform");
    // The old `execSync(\`command -v ${cmd}\`)` would have run `sh -c "touch /tmp/pwned"`.
    expect(findExecutable("sh; touch /tmp/peon-pwned", "/bin:/usr/bin")).toBeNull();
  });

  it("detectPlayer returns the first available candidate", () => {
    const { detectPlayer } = require("../src/platform");
    const players = ["definitely-not-real-a", "sh", "definitely-not-real-b"];
    expect(detectPlayer(players, "/bin:/usr/bin")).toBe("sh");
  });

  it("detectPlayer returns null when no candidate exists", () => {
    const { detectPlayer } = require("../src/platform");
    expect(detectPlayer(["nope-a", "nope-b"], "/bin:/usr/bin")).toBeNull();
  });
});

describe("WSLg audio detection", () => {
  it("accepts an existing unix socket from PULSE_SERVER", async () => {
    const { detectWslgAudio } = await import("../src/platform");
    const env = { PULSE_SERVER: "unix:/mnt/wslg/PulseServer" };
    expect(detectWslgAudio(env, () => true)).toBe(true);
    expect(detectWslgAudio(env, () => false)).toBe(false);
  });

  it("accepts a reachable non-unix PULSE_SERVER", async () => {
    const { detectWslgAudio } = await import("../src/platform");
    expect(detectWslgAudio({ PULSE_SERVER: "tcp:localhost:4713" }, () => false)).toBe(true);
  });

  it("falls back to XDG_RUNTIME_DIR sockets", async () => {
    const { detectWslgAudio } = await import("../src/platform");
    const env = { XDG_RUNTIME_DIR: "/run/user/1000" };
    expect(detectWslgAudio(env, (p: string) => p === "/run/user/1000/pulse/native")).toBe(true);
    expect(detectWslgAudio(env, (p: string) => p === "/run/user/1000/pipewire-0")).toBe(true);
    expect(detectWslgAudio(env, () => false)).toBe(false);
  });

  it("falls back to the default WSLg socket path", async () => {
    const { detectWslgAudio } = await import("../src/platform");
    expect(detectWslgAudio({}, (p: string) => p === "/mnt/wslg/PulseServer")).toBe(true);
  });
});

describe("WSL player selection", () => {
  it("uses a Linux player when WSLg audio is available", async () => {
    const { detectWslPlayer } = await import("../src/platform");
    const env = { PULSE_SERVER: "unix:/run/user/1000/pulse/native" };
    expect(detectWslPlayer(env, () => true, "/usr/bin")).toBe("paplay");
  });

  it("returns null without WSLg audio, so playback falls back to PowerShell", async () => {
    const { detectWslPlayer } = await import("../src/platform");
    expect(detectWslPlayer({}, () => false, "/usr/bin")).toBeNull();
  });

  it("skips pulse players that are not installed", async () => {
    const { detectWslPlayer } = await import("../src/platform");
    const env = { PULSE_SERVER: "unix:/run/peon-ping/does-not-exist.sock" };
    // Nothing on this deliberately empty PATH resolves, so there is no player.
    expect(detectWslPlayer(env, () => true, "/tmp/peon-ping-empty-path")).toBeNull();
  });
});
