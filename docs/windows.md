# Glassine on Windows

The desktop app runs on Windows 10 (1809) and 11, x64 (Arm PCs run it through Windows' own
emulation). It's the same Electron shell, engine and Studio as on the Mac; what differs is listed
below, with how to build, check, release and sign it.

## Build

    npm run desktop:build:win          # build/win-x64/Glassine/ and build/Glassine-Setup-<version>-x64.exe

It builds on a Mac too (Electron's Windows build is downloaded and checked; `brew install makensis`
for the installer). `--stage` and `--installer` run each half, so the app's .exe can be signed in
between. The installer (NSIS, `scripts/windows/installer.nsi`) installs for one person in
`%LOCALAPPDATA%\Programs\Glassine` with no administrator prompt; `/S` installs silently and
`/relaunch` opens the app afterwards (both used by the updater).

## Check

`.github/workflows/windows.yml` runs on every push to `glassine-windows` and `glassine`: it builds
on a Windows runner, runs `scripts/desktop-check.ts` against the built app and again against the
installed one, installs, reinstalls over itself and uninstalls, and keeps the installer and
pictures of the window (`scripts/window-shot.ts`) with the run.

`.github/workflows/windows-perf.yml` runs every performance check on Windows (a push whose message
has `[perf]`, or by hand once the file is on the default branch): `desktop-perf`, `canvas-bench`
(Chromium and the desktop app, and its stress board), `lod-probe`, `virt-check`, `mip-check` and
`canvas-edge-test`. The runner has no graphics card, so frame rates there are for comparing runs.

## What's different on Windows

| | macOS | Windows |
|---|---|---|
| Keys (Unsplash, Figma, session) | Keychain | `%APPDATA%\Glassine\keys.json`, sealed with DPAPI (safeStorage) |
| Settings, logs | `~/Library/Application Support`, `~/Library/Logs` | `%APPDATA%\Glassine`, `…\logs\engine.log` |
| Window | traffic lights in the top bar | Windows' buttons over its right end; a menu button at its start |
| Menus | the menu bar | the menu button (no menu bar); Ctrl for ⌘; Ctrl+Alt+M for Use as Mask |
| Closing the window | the app stays | the app quits (after the page saves) |
| Pictures (thumbnails, canvas copies) | `sips` | the engine's headless browser (no HEIC or TIFF) |
| Headless browser | Chrome, Edge, Brave, Arc… | Chrome, Brave or Edge (always there) |
| Agents' `.cmd` launchers | — | read, and their program run directly (cmd.exe can't pass a prompt) |
| Updates | Squirrel.Mac (Screenshotter only) | the installer from `downloads/manifest.json`, checked by SHA-256 and signer |

## Release

    node scripts/release-windows.mjs --ci     # the Windows workflow's latest installer (signed, once signing is set up)
    node scripts/deploy-site.mjs              # puts it in the bucket, with the list the Downloads pages read

`release-windows` copies the installer to `site/downloads/Glassine-Setup.exe` and writes its own
entry in `manifest.json` (`builds["win-x64"]`: version, size, SHA-256, signed). The Windows app's
updater reads that entry once a day: a newer version is downloaded, checked, and installed when the
app quits (or at once, if the person says so). The server sends `/downloads/*.exe` into the
project's bucket (`downloads/`, a link that works for an hour) as it does the disk images.

## Signing (Azure Artifact Signing) — not set up

Glassine for Windows ships unsigned for now (decided 2026-11-30: Azure's signing service costs about
$10 a month). SmartScreen says "Windows protected your PC" and people choose More info › Run anyway;
the Windows page says so while the manifest says unsigned. Nothing else changes: the updater checks
the publisher only once the running app is signed.

The workflow is ready to sign both the app and its installer, and does as soon as these repository
secrets exist:

| Secret | What |
|---|---|
| `AZURE_TENANT_ID` | the Entra ID tenant |
| `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` | an app registration and a secret for it |
| `AZURE_SIGNING_ENDPOINT` | the signing account's region, e.g. `https://eus.codesigning.azure.net/` |
| `AZURE_SIGNING_ACCOUNT` | the signing account's name |
| `AZURE_SIGNING_PROFILE` | the certificate profile's name |

To get them (Azure portal):

1. In an Azure subscription, register the `Microsoft.CodeSigning` resource provider.
2. Create an **Artifact Signing account** (formerly Trusted Signing; Basic tier), in a region near
   you; its endpoint is that region's.
3. Under **Identity validation**, validate your identity (Public Trust): an organisation, or an
   individual where Microsoft offers it. Microsoft takes from a few hours to a few days.
4. Create a **certificate profile** (Public Trust) from that identity.
5. In Entra ID, create an **app registration** and a client secret; on the signing account, give it
   the **Artifact Signing Certificate Profile Signer** role.
6. Add the six secrets above to the repository, and push.

Once a build is signed, the app only takes updates signed by the same publisher.
