import { execFileSync } from "node:child_process";

export interface WindowsPathOptions {
  /** WSL distribution name, used for paths that live on the Linux root. */
  distro?: string;
  /**
   * Resolver for `wslpath -w`. Return null (or throw) to fall back to the
   * built-in translation. Defaults to invoking the real `wslpath`.
   */
  runWslpath?: (file: string) => string | null;
}

function defaultRunWslpath(file: string): string | null {
  try {
    const out = execFileSync("wslpath", ["-w", file], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

/**
 * Translate a WSL/Linux path into the form Windows needs (`C:\...` or
 * `\\wsl.localhost\<distro>\...`).
 *
 * The extension used to hand PowerShell a Linux path with its slashes flipped
 * (`\home\tino\...`), which is neither a Win32 nor a UNC path, so
 * `MediaPlayer.Open` silently failed to load the audio.
 */
export function convertPathToWindows(
  file: string,
  options: WindowsPathOptions = {},
): string {
  if (!file) return file;
  if (/^[a-zA-Z]:[\\/]/.test(file) || file.startsWith("\\\\")) return file;

  const runWslpath = options.runWslpath ?? defaultRunWslpath;
  let translated: string | null = null;
  try {
    translated = runWslpath(file);
  } catch {
    translated = null;
  }
  if (translated) return translated;

  const distro = options.distro ?? process.env.WSL_DISTRO_NAME ?? "";
  const mount = /^\/mnt\/([a-zA-Z])(\/.*)?$/.exec(file);
  if (mount) {
    const drive = mount[1].toUpperCase();
    const rest = (mount[2] ?? "").replace(/\//g, "\\");
    return `${drive}:${rest || "\\"}`;
  }

  const relative = file.replace(/^\//, "").replace(/\//g, "\\");
  return distro ? `\\\\wsl.localhost\\${distro}\\${relative}` : `\\\\wsl.localhost\\${relative}`;
}

/** Escape text for a PowerShell single-quoted literal. */
export function escapePowerShellLiteral(text: string): string {
  return text.replace(/'/g, "''");
}

/** Build the `file:///` URI MediaPlayer needs from a translated Windows path. */
export function toFileUri(winPath: string): string {
  return `file:///${winPath.replace(/\\/g, "/")}`;
}
