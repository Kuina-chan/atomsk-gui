# Linux build

Electron build, packaged with electron-builder (config in the root `package.json`, `build` section). Linux builds are distributed as an AppImage only; there is no .deb, .rpm or Flatpak target. The AppImage contains only `atomsk-gui`. Atomsk is not bundled: install it from https://atomsk.univ-lille.fr/ (or put it on `PATH` / set `ATOMSK_PATH`), or let the GUI download it on first start (the download needs `tar`, which the AppImage does not control, so it must be present on the host).

```
npm ci
npm run dist:linux   # AppImage into release/
```

## Prerequisites

- Node.js 22+ and npm.

## Notes

- `io.github.kuina_chan.AtomskGui.metainfo.xml` (AppStream) is kept for a future .deb/.rpm/Flatpak target; the AppImage target does not install it.
- `icon.png` in the root is rendered from `icon.svg`; regenerate it when the SVG changes.
- The repository on a Windows drive under WSL (`/mnt/…`) cannot run Electron (`Couldn't mmap icu data file`): run it from the Linux filesystem or from Windows.
