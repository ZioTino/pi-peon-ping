# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project attempts to adhere to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<!--
## [${version}]

### Added - for new features
### Changed - for changes in existing functionality
### Deprecated - for soon-to-be removed features
### Removed - for now removed features
### Fixed - for any bug fixes
### Security - in case of vulnerabilities

[${version}]: https://github.com/joshuadavidthomas/pi-peon-ping/releases/tag/${tag}
-->

## [Unreleased]

### Added

- WSL playback now uses the WSLg PulseAudio server via a Linux player (`pw-play`, `paplay`, `ffplay`, `mpv`, or `play`), so no Windows process is spawned for audio

### Fixed

- **WSL: no sound and `spawn powershell.exe ENOENT` crash** — a missing `powershell.exe` (for example with `appendWindowsPath=false` in `/etc/wsl.conf`) crashed pi with an uncaught exception, and even when PowerShell was available the audio path was handed over as `file:///\home\...`, which `MediaPlayer` silently failed to load. Sound paths and notification icons are now translated with `wslpath -w` into `\\wsl.localhost\<distro>\...` or `C:\...` form, and `powershell.exe` is only a fallback
- Missing players and notifiers no longer crash pi: spawn failures are handled as `error` events instead of becoming uncaught exceptions
- Executable lookup no longer shells out (`command -v ${cmd}`), so a command name from config can no longer be interpreted by a shell

## [0.3.0]

### Added

- Added `/peon install defaults` to install the original 10 starter packs, which `/peon install` used to do

### Changed

- **Breaking:** Requires pi 1.0 or newer. The extension now imports from `@earendil-works/pi-coding-agent` and `@earendil-works/pi-tui`, which replace the deprecated `@mariozechner/*` packages
- `task.complete` now plays once when pi has finished all automatic work (`agent_settled`) instead of on every `agent_end`, and no longer plays when you interrupt a run with Escape
- `task.acknowledge` and spam detection now trigger once per prompt (`before_agent_start`) instead of on every agent run, so retries and compaction no longer replay "Work, work" or count as rapid prompts
- `task.error` no longer plays for failures of tool calls nested inside another tool
- `/peon install` now opens a searchable, multi-select browser for the whole OpenPeon registry, with packs in your system language listed first

## [0.2.0]

### Added

- Added `task.error` sound on tool execution failures — listens for `tool_execution_end` events where `isError` is true
- Added [remote relay](https://github.com/PeonPing/peon-ping#remote-development-ssh--devcontainers--codespaces) support — sounds play on your local machine when pi runs over SSH, in a devcontainer, or in Codespaces
- Added `relay_mode` setting to `/peon` settings panel (`auto` / `local` / `relay`)
- Added `silent_window_seconds` config — suppress `task.complete` for tasks shorter than N seconds (default `0`)

### Changed

- Renamed `active_pack` config field to `default_pack` to match upstream peon-ping — existing configs are automatically migrated

## [0.1.0]

### Added

- Added pi extension for peon-ping sound notifications on lifecycle events (session start, task acknowledge, task complete, rapid prompt spam)
- Added `/peon` command with settings panel for toggling sounds, switching packs, adjusting volume, and enabling/disabling individual categories
- Added `/peon install` command to download sound packs from the peon-ping registry
- Added cross-platform audio playback (macOS `afplay`, Linux `pw-play`/`paplay`/`ffplay`/`mpv`/`play`/`aplay`, WSL PowerShell `MediaPlayer`)
- Added desktop notifications via OSC 777 on task completion
- Added pack preview when browsing packs in the settings panel
- Added spam detection (annoyed voice lines on ≥3 rapid prompts within 10s)
- Added legacy pack support from `~/.claude/hooks/peon-ping/`

### New Contributors

- Josh Thomas <josh@joshthomas.dev> (maintainer)

[unreleased]: https://github.com/joshuadavidthomas/pi-peon-ping/compare/v0.3.0...HEAD
[0.1.0]: https://github.com/joshuadavidthomas/pi-peon-ping/releases/tag/v0.1.0
[0.2.0]: https://github.com/joshuadavidthomas/pi-peon-ping/releases/tag/v0.2.0
[0.3.0]: https://github.com/joshuadavidthomas/pi-peon-ping/releases/tag/v0.3.0
