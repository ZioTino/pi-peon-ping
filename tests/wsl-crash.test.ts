import { describe, it, expect } from "bun:test";

/**
 * Regression tests for "spawn powershell.exe ENOENT" killing pi.
 *
 * Node reports a missing binary as an asynchronous 'error' event rather than a
 * synchronous throw, so try/catch around spawn() is not enough: without a
 * listener the error becomes an uncaughtException and pi exits.
 */
describe("missing player/notifier must not crash pi", () => {
  it("sendDesktopNotification survives a missing notifier binary", async () => {
    const { sendDesktopNotification } = await import("../src/notification");
    const errors: unknown[] = [];
    const onUncaught = (err: unknown) => errors.push(err);
    process.on("uncaughtException", onUncaught);

    try {
      const previousPath = process.env.PATH;
      process.env.PATH = "/definitely/not/a/real/path";
      try {
        // wsl -> powershell.exe, which cannot be resolved on this PATH.
        const sent = sendDesktopNotification("t", "b", { platform: "wsl" });
        // Fire-and-forget: the process must still be alive after the spawn fails.
        await new Promise((resolve) => setTimeout(resolve, 250));
        expect(typeof sent).toBe("boolean");
        expect(errors).toHaveLength(0);
      } finally {
        process.env.PATH = previousPath;
      }
    } finally {
      process.off("uncaughtException", onUncaught);
    }
  });

  it("playSound survives a missing PowerShell fallback", async () => {
    const { playSound } = await import("../src/audio");
    const errors: unknown[] = [];
    const onUncaught = (err: unknown) => errors.push(err);
    process.on("uncaughtException", onUncaught);

    const previousPath = process.env.PATH;
    const previousPulse = process.env.PULSE_SERVER;
    try {
      // Empty PATH forces the PowerShell fallback, which then fails to spawn.
      process.env.PATH = "/definitely/not/a/real/path";
      process.env.PULSE_SERVER = "unix:/definitely/not/a/real/socket";
      playSound("/tmp/does-not-matter.mp3", 0.5);
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(errors).toHaveLength(0);
    } finally {
      process.env.PATH = previousPath;
      if (previousPulse === undefined) delete process.env.PULSE_SERVER;
      else process.env.PULSE_SERVER = previousPulse;
      process.off("uncaughtException", onUncaught);
    }
  });
});
