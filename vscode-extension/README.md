# CarpeShot for VS Code

Send the current selection to CarpeShot as a code card.

## Usage

1. Run the extension from this folder: `code --extensionDevelopmentPath=<path-to-this-folder>`.
2. Set `carpeshot.editorUrl` in Settings to your editor URL (default `http://localhost:3000`).
3. Select code (or open a whole file) and run **CarpeShot: Open selection as code card** from the Command Palette.

The selection is base64-encoded into the editor URL; the editor turns it into an editable code block with line numbers. Nothing is uploaded to a server.
