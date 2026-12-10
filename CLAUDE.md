# CLAUDE.md: restore the REA reverse-engineering setup

Purpose: if a session is lost, give this file to a new Claude Code session and say
"Follow CLAUDE.md to restore the REA setup." It rebuilds the toolchain and the
working method used so far. Everything below was run and verified in a cloud
session (Linux x64, Ubuntu 24.04, Node 22), except where marked UNVERIFIED.

## Standing request

When asked "Study how this works, then build a version for my project":
1. Use REA (MCP server `rea`, skill `reverse-engineer-anything`) to investigate the
   target (native binary, Electron/JS, .NET, APK, firmware, website).
2. Show the evidence and limits behind each conclusion.
3. Build a version for the user's project from that evidence.
Only analyze targets the user is entitled to analyze (their own, interoperability,
security research, or a stated lawful purpose). Ask if that is unclear.

## Fastest restore: saved environment

A personal cloud environment named `rea-reverse-engineering-full` holds the complete
setup script (section "Setup script"). Start the session on it. Its network allows:
github.com, objects.githubusercontent.com, release-assets.githubusercontent.com,
codeload.github.com, www.7-zip.org, downloads.openwrt.org, nodejs.org, api.nuget.org,
www.nuget.org, globalcdn.nuget.org, dotnetcli.azureedge.net, builds.dotnet.microsoft.com,
plus package registries. Older environments `rea-reverse-engineering` (no allowed
hosts, fails at startup) and `rea-reverse-engineering-net` (verified working, but has
no Node 24 or extra tools) can be deleted. If environments are lost, recreate one with these hosts
(create_environment) and paste the setup script below.

## Layout (all under /home/user)

- `morluto/rea`: clone of https://github.com/morluto/rea (shallow, read-only from a
  session; it cannot push there). Needs Node ^22.23.4 or ^24.22.1.
- `rea-tools/jdk25`: Temurin JDK 25 (Ghidra 12.2 needs JDK 25+; system JDK 21 is too old).
- `rea-tools/ghidra_12.2_PUBLIC`: Ghidra 12.2.
- `rea-tools/jadx-headless-mcp-0.8.0-all.jar`: SHA-256
  `4b9a01c23845c123c217840182d2b5f2c26a7ca20dec3d08810b310fc80a2372`.
- `morluto/rea/third_party/*`: submodules binwalk, unblob, wakaru,
  ghidra-nativeaot, jadx-headless-mcp (`git submodule update --init --recursive --depth 1`).

## Manual restore steps (what the setup script does)

1. Clone: `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/morluto/rea /home/user/morluto/rea`
   (in a session, call `add_repo` for morluto/rea first; public reads are served by the git proxy).
2. `cd /home/user/morluto/rea && npm ci && npm run build:cached`
3. Submodules: `git submodule update --init --recursive --depth 1`
4. Engines:
   - JDK 25: `https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_x64_linux_hotspot_25.0.5.1_2.tar.gz`
     (extract with `--strip-components=1` into `rea-tools/jdk25`; newer versions may exist).
   - Ghidra: `https://github.com/NationalSecurityAgency/ghidra/releases/download/Ghidra_12.2_build/ghidra_12.2_PUBLIC_20261016.zip`
   - jadx jar: `https://github.com/1013503897/jadx-headless-mcp/releases/download/v0.8.0/jadx-headless-mcp-0.8.0-all.jar`
5. Persist provider settings:
   `JAVA_HOME=/home/user/rea-tools/jdk25 node scripts/rea.mjs config --set GHIDRA_INSTALL_DIR=/home/user/rea-tools/ghidra_12.2_PUBLIC --set JAVA_HOME=/home/user/rea-tools/jdk25 --set REA_JADX_MCP_JAR=/home/user/rea-tools/jadx-headless-mcp-0.8.0-all.jar`
   (stored in ~/.config/rea/rea.json).
6. Firmware engines:
   - `cd third_party/binwalk && cargo build --release`
   - `cd third_party/unblob && uv sync`
   - extractors: apt `android-sdk-libsparse-utils erofs-utils lz4 lziprecover lzop partclone unar upx xz-utils libmagic1 zstd unzip`;
     7-Zip from `https://www.7-zip.org/a/7z2600-linux-x64.tar.xz` (install `7zz 7zzs` to /usr/local/bin, link `7z`);
     sasquatch `.deb` from `https://github.com/onekey-sec/sasquatch/releases/download/sasquatch-v4.5.1-6/sasquatch_1.0_amd64.deb`;
     symlink `jefferson`, `ubireader_extract_files`, `ubireader_extract_images` from
     `third_party/unblob/.venv/bin` into /usr/local/bin.
   - Check: `third_party/unblob/.venv/bin/unblob --show-external-dependencies` shows all ✓.
   - Skipped on purpose: unblob's custom e2fsprogs debs (system `debugfs` is enough).
7. Register MCP and skill: `JAVA_HOME=/home/user/rea-tools/jdk25 node scripts/rea.mjs setup --client claude_code --yes`
   (writes the `rea` entry to ~/.claude.json, backs it up, installs the skill).
8. `REA_BINWALK_COMMAND` and `REA_UNBLOB_COMMAND` are NOT persistable via `rea config`.
   Add them to the `rea` server's `env` in ~/.claude.json:
   - `REA_BINWALK_COMMAND=/home/user/morluto/rea/third_party/binwalk/target/release/binwalk`
   - `REA_UNBLOB_COMMAND=/home/user/morluto/rea/third_party/unblob/.venv/bin/unblob`
9. Restart the Claude Code session so the MCP server loads. Check with
   `node scripts/rea.mjs doctor --provider ghidra --provider jadx` (expect `healthy: true`).
   Hopper, IDA and Kuna are not installed (Hopper is macOS; IDA/Kuna are proprietary/caller-supplied).

## Extra tools added later (all installed and doctor-checked in the first session)

- Node 24.22.1 at `rea-tools/node24` (needed by REA's SQLite inspection; Node 22 lacks it). The MCP
  command points at this node. Put `rea-tools/node24/bin` first on PATH before `npm ci` and `rea setup`.
- apt: `apktool adb tshark sigrok-cli yara ltrace wabt dotnet-sdk-8.0 gdb binutils`.
- Rizin 0.9.1 static build at `rea-tools/rizin/bin/rizin` (not in Ubuntu apt).
- mitmproxy 12.3 via `uv tool install mitmproxy==12.3.0` (`/root/.local/bin/mitmdump`).
- ilspycmd 8.2.0.7535 via `dotnet tool install -g`; needs `DOTNET_ROLL_FORWARD=Major` on .NET 8,
  so `rea-tools/ilspycmd` is a wrapper script and `REA_ILSPY_CMD_PATH` points at it.
- pwntools 4.15.0 + pyelftools 0.33 + unicorn 2.1.2 in `rea-tools/pwntools-venv`; pwndbg commit
  55596aa6 in `rea-tools/pwndbg` (`uv sync`).
- Kuna built from source at tag v1.1000 (`make all` in `rea-tools/kuna-src`). It reports version
  0.1.0, so REA warns its project layout is unverified; GitHub release assets were not reachable.
  Needs `REA_KUNA_COMMAND` and `KUNA_SPECS=.../kuna-src/specs`.
- All of these are `REA_*` variables in the `rea` entry of ~/.claude.json (same mechanism as step 8).
  `REA_ILSPY_CMD_PATH` and `REA_WABT_BIN_DIRECTORY` go through `rea config --set`.
- Not installable here: Hopper (macOS), IDA (proprietary), native macOS/Windows providers.
  Expected `doctor` failures: `hopper`, `ida-registration`.
- Before running the `rea` CLI by hand, `export JAVA_HOME=/home/user/rea-tools/jdk25`; the shell's
  system JAVA_HOME is JDK 21 and makes `ghidra-java` fail (the MCP registration already sets it).

## Gotchas learned

- Do not run `npx rea-agents` inside the checkout; use `node /home/user/morluto/rea/scripts/rea.mjs` or the linked `rea`.
- wakaru is a Rust project: `cd third_party/wakaru && cargo build --release` (about 13 min). pnpm does not apply.
- ghidra-nativeaot: system Gradle 8.14.3 cannot run on JDK 25. Use Gradle 9.x
  (the jadx wrapper downloads 9.8.1 into ~/.gradle/wrapper/dists), with
  `JAVA_HOME=.../jdk25 GHIDRA_INSTALL_DIR=.../ghidra_12.2_PUBLIC gradle --no-daemon buildExtension`.
  Output is a zip in `third_party/ghidra-nativeaot/dist/` (not installed into Ghidra).
- REA raw-binary mode supports only x86, x86_64, arm, arm64, 6502, m68k, 8051, NOT MIPS.
  For raw MIPS images use Ghidra directly:
  `JAVA_HOME=.../jdk25 .../ghidra_12.2_PUBLIC/support/analyzeHeadless <projdir> <name> -import <file> -loader BinaryLoader -loader-baseAddr 0x80060000 -processor "MIPS:BE:32:default" -cspec default -noanalysis -overwrite`
  Full auto-analysis of a raw 6.7 MB kernel ran over 50 minutes without finishing
  (it disassembles data as code). Import with `-noanalysis`, then analyze selected ranges.
- Firmware flow that worked on OpenWrt 24.10.0 DAP-1720 (ath79):
  `rea inspect-firmware-regions fw.bin` (3 regions: seama@0, lzma@64, squashfs@2031616),
  `rea extract-firmware fw.bin <new-dir>` (1043 files), and
  `rea extract-firmware fw.bin <new-dir> --offset 64 --length 1999311` for the kernel
  (Linux 6.6.73, 6,728,923 bytes). The output dir must not exist yet.
- Environments cannot be edited from outside a session running on them; get hosts right at creation.
- Container disk and installs are ephemeral. Anything worth keeping must be committed/pushed or live in the saved environment.

## Setup script

The full script is stored on the `rea-reverse-engineering-full` environment
(Settings, Environments). It repeats steps 1 to 8 plus the extra tools, idempotently.
STATUS: the earlier `-net` script (steps 1 to 8 only) ran end to end in a fresh session and
passed: doctor ok, binwalk/unblob ok, MCP registration ok, OpenWrt firmware test ok (3 regions,
about 1048 files extracted). The `-full` script is being verified in
`session_01PyiNNDDvrRPoGA2oQCRH8c`; treat it as UNVERIFIED until a report says it passed.

## Working rules for Claude

- Report outcomes faithfully (failures, skipped steps) and say plainly what is unverified.
- Ask before destructive or outward-facing actions; do not push or publish unrequested.
- Never put secrets in environment variables, scripts or this file.
- Commit and push only when asked, on the branch named in the session instructions.
