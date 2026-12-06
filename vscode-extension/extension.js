const vscode = require("vscode");

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand("carpeshot.openSelection", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showWarningMessage("CarpeShot: open a file first.");
        return;
      }
      const selection = editor.selection;
      const code = selection.isEmpty
        ? editor.document.getText()
        : editor.document.getText(selection);
      if (!code.trim()) {
        vscode.window.showWarningMessage("CarpeShot: nothing to send.");
        return;
      }
      if (code.length > 20000) {
        vscode.window.showWarningMessage("CarpeShot: selection is too long (20,000 characters max).");
        return;
      }
      const base =
        vscode.workspace.getConfiguration("carpeshot").get("editorUrl") || "http://localhost:3000";
      const lang = editor.document.languageId || "ts";
      const encoded = Buffer.from(code, "utf8").toString("base64");
      const url = `${base.replace(/\/$/, "")}/?code=${encodeURIComponent(encoded)}&lang=${encodeURIComponent(lang)}`;
      await vscode.env.openExternal(vscode.Uri.parse(url));
    }),
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
