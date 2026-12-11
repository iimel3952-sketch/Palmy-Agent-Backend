// PalmyLang VS Code extension — publisher: palmy
// Run/Check commands for .palmy files. No build step: plain CommonJS.
const vscode = require("vscode");
const fs = require("fs");
const path = require("path");

function quote(p) {
  return '"' + String(p).replace(/"/g, '\\"') + '"';
}

// How to invoke the PalmyLang CLI, in order:
// 1. palmylang.commandPath setting
// 2. <workspace>/Programs/palmy.js  (CPython-style repo layout, run with Node)
// 3. <workspace>/bin/palmy.js       (older layout, run with Node)
// 4. "palmy" on PATH (after `npm link` / `make install` in the repo)
function palmyCommand(documentUri) {
  const configured = vscode.workspace
    .getConfiguration("palmylang", documentUri)
    .get("commandPath");
  if (configured && configured.trim()) return quote(configured.trim());

  const folder = vscode.workspace.getWorkspaceFolder(documentUri);
  const roots = [];
  if (folder) roots.push(folder.uri.fsPath);
  // Also walk up from the file itself, so it works with no folder open.
  let dir = path.dirname(documentUri.fsPath);
  for (let i = 0; i < 6; i++) {
    roots.push(dir);
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  for (const root of roots) {
    for (const rel of [["Programs", "palmy.js"], ["bin", "palmy.js"]]) {
      const candidate = path.join(root, ...rel);
      if (fs.existsSync(candidate)) return "node " + quote(candidate);
    }
  }
  return "palmy";
}

async function runPalmy(subcommand, uri) {
  const target =
    uri && uri.fsPath
      ? uri
      : vscode.window.activeTextEditor &&
        vscode.window.activeTextEditor.document.uri;
  if (!target || !target.fsPath.endsWith(".palmy")) {
    vscode.window.showWarningMessage(
      "PalmyLang: open a .palmy file first, then run this command."
    );
    return;
  }
  const doc = await vscode.workspace.openTextDocument(target);
  if (doc.isDirty) await doc.save();

  const terminal =
    vscode.window.terminals.find((t) => t.name === "PalmyLang") ||
    vscode.window.createTerminal("PalmyLang");
  terminal.show(true);
  terminal.sendText(
    palmyCommand(target) + " " + subcommand + " " + quote(target.fsPath)
  );
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand("palmylang.runFile", (uri) =>
      runPalmy("run", uri)
    ),
    vscode.commands.registerCommand("palmylang.checkFile", (uri) =>
      runPalmy("check", uri)
    )
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
