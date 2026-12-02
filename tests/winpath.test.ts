import { describe, it, expect } from "bun:test";
import {
  convertPathToWindows,
  escapePowerShellLiteral,
  toFileUri,
  type WindowsPathOptions,
} from "../src/winpath";

const noWslpath: WindowsPathOptions = { runWslpath: () => null };

describe("convertPathToWindows", () => {
  it("translates a WSL home path to the \\\\wsl.localhost UNC form", () => {
    const out = convertPathToWindows(
      "/home/tino/.config/peon-ping/packs/sc_marine/sounds/StandinBy.mp3",
      { ...noWslpath, distro: "archlinux" },
    );
    expect(out).toBe(
      "\\\\wsl.localhost\\archlinux\\home\\tino\\.config\\peon-ping\\packs\\sc_marine\\sounds\\StandinBy.mp3",
    );
  });

  it("uses the distro from WSL_DISTRO_NAME when none is passed", () => {
    const previous = process.env.WSL_DISTRO_NAME;
    process.env.WSL_DISTRO_NAME = "Ubuntu-24.04";
    try {
      const out = convertPathToWindows("/opt/sound.mp3", noWslpath);
      expect(out).toBe("\\\\wsl.localhost\\Ubuntu-24.04\\opt\\sound.mp3");
    } finally {
      if (previous === undefined) delete process.env.WSL_DISTRO_NAME;
      else process.env.WSL_DISTRO_NAME = previous;
    }
  });

  it("maps /mnt/<drive> to a drive letter path", () => {
    expect(convertPathToWindows("/mnt/c/Users/Public/beep.wav", noWslpath)).toBe(
      "C:\\Users\\Public\\beep.wav",
    );
    expect(convertPathToWindows("/mnt/d", noWslpath)).toBe("D:\\");
  });

  it("leaves Windows paths untouched", () => {
    expect(convertPathToWindows("C:\\Windows\\Media\\ding.wav", noWslpath)).toBe(
      "C:\\Windows\\Media\\ding.wav",
    );
    expect(convertPathToWindows("\\\\server\\share\\a.wav", noWslpath)).toBe(
      "\\\\server\\share\\a.wav",
    );
  });

  it("prefers wslpath output when available", () => {
    const out = convertPathToWindows("/home/tino/a.mp3", {
      runWslpath: () => "\\\\wsl.localhost\\Custom\\home\\tino\\a.mp3",
    });
    expect(out).toBe("\\\\wsl.localhost\\Custom\\home\\tino\\a.mp3");
  });

  it("falls back when wslpath throws", () => {
    const out = convertPathToWindows("/mnt/c/x.mp3", {
      runWslpath: () => {
        throw new Error("wslpath exploded");
      },
    });
    expect(out).toBe("C:\\x.mp3");
  });

  it("does not produce the broken \\home\\... form the old code emitted", () => {
    const out = convertPathToWindows("/home/tino/a.mp3", { ...noWslpath, distro: "d" });
    expect(out.startsWith("\\home")).toBe(false);
    expect(out).toContain("\\\\wsl.localhost\\d\\home\\tino\\a.mp3");
  });
});

describe("toFileUri", () => {
  it("builds a file:/// URI with forward slashes", () => {
    expect(toFileUri("C:\\Users\\Public\\beep.wav")).toBe("file:///C:/Users/Public/beep.wav");
  });

  it("keeps the UNC prefix so MediaPlayer can resolve it", () => {
    expect(toFileUri("\\\\wsl.localhost\\archlinux\\home\\tino\\a.mp3")).toBe(
      "file://///wsl.localhost/archlinux/home/tino/a.mp3",
    );
  });
});

describe("escapePowerShellLiteral", () => {
  it("doubles single quotes", () => {
    expect(escapePowerShellLiteral("it's")).toBe("it''s");
  });

  it("leaves double quotes alone", () => {
    expect(escapePowerShellLiteral('say "hi"')).toBe('say "hi"');
  });
});
