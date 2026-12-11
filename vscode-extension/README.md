# PalmyLang for VS Code

Publisher: **palmy** · Extension ID: `palmy.palmylang`

Syntax highlighting, snippets, and Run/Check commands for **PalmyLang**
(`.palmy` files) — Palmy Flask's own Python-like backend programming
language, from scratch (lexer → parser → AST → interpreter, built-in HTTP
server with `get` / `post` / `route` / `json` / `serve`).

Repository: https://github.com/iimel3952-sketch/Palmy-Agent-Backend
(this extension lives in `vscode-extension/` in that repo, next to the
CPython-style language layout: `Palmy/`, `Parser/`, `Programs/`, `Lib/`,
`Grammar/`, `Doc/`, …)

## Features

- **Syntax highlighting** for `.palmy` — keywords (`def`, `if`/`elif`/`else`,
  `for`, `while`, `try`/`except`), builtins (`print`, `len`, `range`, …),
  HTTP builtins (`get`, `post`, `put`, `delete`, `route`, `json`, `serve`),
  decorators (`@get("/")`), f-strings, numbers, comments.
- **Snippets** — type `def`, `if`, `for`, `while`, `try`, `print`, `get`,
  `post`, `serve`, `import`, `from`.
- **PalmyLang: Run File** — ▶ button in the editor title bar (and right-click
  in Explorer). Saves the file, then runs it in a "PalmyLang" terminal.
- **PalmyLang: Check File** — right-click in Explorer; parses without running.
- Bracket matching, auto-closing pairs, `#` comments, indentation rules.

## How Run finds the `palmy` command

1. The `palmylang.commandPath` setting, if you set it.
2. `Programs/palmy.js` in your workspace (this repo's layout), run with Node.
3. `bin/palmy.js` in your workspace, run with Node.
4. `palmy` on your PATH — after `npm link` or `make install` in the repo root.

Build the language first from the repo root: `./configure && make`
(or `npm install && npm run build`).

## Install

From the packaged file in this folder:

```bash
code --install-extension palmylang-1.1.0.vsix
```

Or in VS Code: Extensions view → `...` → **Install from VSIX...**

To rebuild the `.vsix` yourself:

```bash
cd vscode-extension
npm run package   # npx @vscode/vsce package
```

If `images/icon.png` is missing from your clone (binary files are not in
the text snapshot pushed to GitHub), regenerate it first:
`cd images && python3 make-icon.py` (needs Pillow), or use `images/icon.svg`
as the source artwork.


> Note: publisher `palmy` is set in `package.json`. Publishing to the VS Code
> Marketplace also needs a Marketplace publisher account named `palmy` and a
> Personal Access Token — that step is Ji's to do; the `.vsix` installs
> locally without it.

## Example

```palmy
@get("/")
def home(req):
    return json({"message": "Hello from PalmyLang"})

serve(8787)
```

Support: palmyflask@outlook.com — never send passwords, codes, tokens, or
API keys. License: Palmy Flask LLC, all rights reserved (see LICENSE).
