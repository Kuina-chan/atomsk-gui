# Atomsk-gui

## Structure of the program.
Atomsk is a CLI-based program, the backend of the whole atomsk-gui. Atomsk-gui is the front end of it. All interaction of the front end must be send to the Atomsk backend for processing, the gui only provide necessary and visualized option to execute the back end
Atomsk-gui is an Electron app written in TypeScript (`src/`, compiled with `tsc` into `dist/`, no bundler). The main process (`main.ts`) owns the window, menu, native dialogs and every atomsk call; the sandboxed renderer (`renderer.ts`, `index.html`) builds the form and reaches the main process only through the `window.atomsk` bridge from `preload.ts`. `command.ts`, `install.ts` and `mcp.ts` are plain Node with no Electron dependency. `npm start` runs it, `npm test` runs the tests.
Atomsk-gui has three version available. A Linux based version, a Windows based version, and a MacOS **M-series** version; Intel MacOS version will not be available due to lack of hardware to test. The MacOS build is only compatible with M-series silicon for now. All files that are used by all platform will stay at the root directory. Packaging for both is configured in the `build` section of `package.json` (electron-builder); platform-specific notes stay in `./linux-build`, `./windows-build`, `./macos-m-build` respectively

## About the function and UI/UX choices
The program always open to main screen to have the user input fields. The first field are always available: a drop down for the user to choose which type of crystal lattice. After the user has chosen the lattice, show necessary lattice parameter that needed to be filled in, and only once those has been filled in, open up the other options below it. All the options will be in the same way: a drop down to choose, follow by the option to fill in necessary data.

If the user decide to load a pre-made file for the program to use, skip the lattice crystal selection and open all the options

Below the lattice/file area the main screen has a `Mode` dropdown. It holds every documented Atomsk mode except `interactive` (the GUI is the interactive form), plus two synthetic entries at the top: `Create from lattice` and `Normal (convert or modify)`. Choosing a mode shows its arguments; the options section unlocks once the required arguments are filled. A mode that writes no file replaces the `Save` button with `Run`.

The main screen has `Save` and `Save as…` buttons at the bottom, equivalent to the File menu entries `Save structure` and `Save structure as…`.

## About the modes
The mode definitions live in `modes` in `catalog.json` (id, flag, label, description, args, output). `args` reuse the option-parameter shape (`file`, `files` and `list` for paths; `list` fields are one path per line and are materialized into a temporary list file). `output` is one of:

- `file`: one output file; the chosen extension picks the format. `outputExtension` forces one format (`ddplot` → `.dd`).
- `prefix`: a series of files under the chosen prefix (`interpolate` → `<prefix>_img0`, `<prefix>_img1`, …).
- `numbered`: a series of numbered files. Atomsk 0.13.1 `--unfold` writes `<outputfile><n><ext>`, so the app renames them to `<prefix><n><ext>`.
- `folder`: several analysis files written into a folder chosen with a directory dialog (`difference`, `density`, `rdf`, `edm`, `electronic-polarization`).
- `none`: no output file (`list` converts next to each input, `help` prints to the log).

Modes that check wrapped coordinates (`density`, `rdf`, `local-symmetry`, `nye`, `edm`) list `-wrap` in `autoOptions`; without it Atomsk prompts on stdin and the captured run fails. Atomsk's merge mode rejects absolute output paths and gather rejects absolute paths inside a list file, so the app runs in the destination/output directory and passes basenames or relative paths.

The menu bar now only contain the `File`, `View` and `About` Button:

### File button
Contain the standard commands:
- New structure(shortcut: Ctrl-N): create a new tab for the user to interact. Never close the old one without a confirmation prompt
- Open(shortcut: Ctrl-O): open supported file format for modification. Supported files is available in the documentation.
- Save structure(shortcut: Ctrl-S): by default, when a file is being open, save back to the directory that the user pointed to. If there's not a file opened, open the dialog for saving.
- Save structure as...(shortcut: Ctrl-Shift-S): always open the dialog for saving. When a file is being open, the input stays unchanged and the chosen output extension picks the format, so this is also how the user converts between formats. After saving, the tab points to the new file.
- Exit: exit the program

### View button
- Theme: radio choice between `System` (default, follows the OS light/dark preference), `Light` and `Dark`. The choice is saved and restored on the next start.

### About button
- `About atomsk`: open `https://atomsk.univ-lille.fr/` with the user's default browser
- `About atomsk-gui`: open `https://github.com/Kuina-chan/atomsk-gui`

## About the dropdown selection
The dropdown need to contain all of the options and argument that available and the box itself need to act as a search box, which in turn narrow down the options available to select. The suggestion list must scroll (mouse wheel, trackpad and keyboard) when it is taller than its popup.

## About re-ordering options
Every added option row has `↑` and `↓` buttons that move it one place earlier or later. The rows are kept in a single ordered list, because Atomsk applies options in command-line order; moving an option changes the command that is built.

## About quick selection (beta)
The options section can add one quick-selection row. It accepts a composition formula made of `<species><decimal percentage>` pairs, e.g. `Al80Cu20` or `Fe50Ni30Cr20`, and every character must belong to a pair so no species is silently dropped. After parsing, the GUI asks which species the atoms are taken from (or whether to use a normal option instead), counts the atoms produced by the source and the options placed before the row (so `-duplicate` is taken into account), and turns the formula into `-select random <N> <source>` + `-substitute <source> <species>` pairs. Without a preceding `-duplicate` it warns that rounding in a small cell can change the composition a lot. Applying the formula locks only the quick-selection row (keeping it visible and showing the generated commands) while the other options stay editable; `Edit` unlocks it and invalidates the plan. Before running Atomsk, a confirmation dialog warns that quick selection is still in beta and points bug reports at the project issue tracker (https://github.com/Kuina-chan/atomsk-gui/issues).

## About the Linux build
Linux build uses Electron for the user interface. Linux builds are distributed as an AppImage only (`npm run dist:linux`).

## About the Windows build
Windows build will contain everything it need in a zip folder (`npm run dist:windows`). The installer method where provide a single .exe or .msi for the user to run and self install everything is not viable at the moment.

## About the MacOS build
The macOS build targets Apple silicon only (arm64; there is no Intel build). `npm run dist:mac` builds the arm64 `.app` bundle and packages it as a zip on Linux, Windows or macOS. There is no DMG target, because DMG creation needs macOS tooling. The app is unsigned unless signing credentials are provided. Build notes are in `./macos-m-build`.

## Documentation
All of the atomsk documentation is available at the entry point `https://atomsk.univ-lille.fr/doc/en/index.html`. Strictly follow this documentation for the command needed between the backend and the frontend

## Agent control (MCP)
`atomsk-gui --mcp` runs a Model Context Protocol server over stdio (newline-delimited JSON-RPC) with no window: it reruns itself as plain Node (`ELECTRON_RUN_AS_NODE`), so it also works without a display, and AI agents can drive atomsk through the same catalog and argument building as the GUI. Tools: `list_lattices`, `list_options` (optional `query` filter), `list_formats`, `list_modes`, `create_structure` (lattice, params, optional orient/options, output), `transform_file` (input, optional options, output; converting a format is a transform with no options and a different output extension) and `run_mode` (mode, named `args`, optional options, output; `files`/`list` arguments are arrays of paths). Calls are validated against the catalog, and an existing output file is never overwritten unless `overwrite` is true; for `prefix`/`numbered` modes the check also covers the generated snapshot files. Register it with `claude mcp add atomsk -- atomsk-gui --mcp`.

## During actions, writing codes or debugging
Temporary files only allow to be placed inside the source code directory (under ./tmp). Never write outside of the source code directory.
