# PalmyLang

[![PalmyLang](https://img.shields.io/badge/PalmyLang-1.1.0-purple)](#)
[![Tests](https://img.shields.io/badge/Tests-9%20passing-brightgreen)](#tests)
![Status](https://img.shields.io/badge/Status-built%2C%20ready%20to%20upload-grey)

**Links:** [Backend repository](https://github.com/iimel3952-sketch/Palmy-Agent-Backend) · [Palmy Agent app](https://github.com/iimel3952-sketch/Palmy-Agent) · [Main website](https://github.com/iimel3952-sketch/Palmy-Agent-Website) · [Web app](https://github.com/iimel3952-sketch/Palmy-Agent-Web-App) · [Language guide](Doc/LANGUAGE_GUIDE.md)

![Palmy Agent app](Doc/screenshot.png)

![Palmy Agent app modes](Doc/palmy-agent.gif)

**PalmyLang** is Palmy Flask's own backend programming language - like Python
(indentation blocks, `def`, `if`/`elif`/`else`, lists, dicts, f-strings), but an
original language: `.palmy` files run on a hand-written lexer -> parser -> AST ->
interpreter in TypeScript/Node.js. **No Python or CPython code in this repo.**
HTTP serving is built in with `get` / `post` / `route` / `json` / `serve`.

Version 1.1.0 (2026-12-11) restructures the repository like the CPython layout
in Ji's photos, adapted with original PalmyLang code and files.

## Repository structure

```
.github/       CI workflow (configure + make test)
Doc/           Language guide + Palmy Agent photo/GIF
Grammar/       palmy.grammar (EBNF summary)
Include/       Public embedding declarations (palmylang.d.ts)
InternalDocs/  Architecture / contributor notes
Lib/           Standard-library area + Lib/test test suite
Mac/           macOS install notes + script
Misc/          Examples + VS Code editor support
vscode-extension/ VS Code extension (publisher: palmy, ID palmy.palmylang):
               .palmy syntax highlighting, snippets, Run/Check commands,
               icon, palmylang-1.1.0.vsix
Modules/       Built-in modules (math, json, time, random, os, sys)
Objects/       Runtime object model (PalmyFunction, HttpResponse, values)
Parser/        lexer.ts + parser.ts
Platforms/     Mac / Windows / Linux notes
Programs/      palmy.js command-line program
Palmy/         interpreter.ts + cli.ts + index.ts (the core, like CPython's Python/)
Tools/         Developer tools (check-structure.sh)
LICENSE        Palmy Flask LLC, all rights reserved
README.md      This file
configure      Checks Node 18+, writes .palmy-config.json + Makefile
Makefile.in    make / make test / make install template
install.sh     Installs the palmy command into PREFIX/bin
package.json   Node package (name: palmylang)
```

Verify the layout any time: `sh Tools/check-structure.sh`

## Build and run

```bash
./configure
npm install
make
make test
node Programs/palmy.js run Misc/examples/hello.palmy
node Programs/palmy.js run Misc/examples/server.palmy   # then open http://127.0.0.1:8787
make install   # optional: palmy command in ~/.local/bin
```

Windows without make: `npm install && npm test && node Programs/palmy.js run Misc/examples/hello.palmy`

## Hello, PalmyLang

```palmy
name = "Ji"
trucks = ["F-150", "Ram 1500", "Silverado"]

def greet(who):
    return f"Hello, {who}!"

print(greet(name))
for truck in trucks:
    print(f"- {truck}")
```

## Backend server in PalmyLang

```palmy
@get("/")
def home(req):
    return json({"message": "Hello from PalmyLang"})

@get("/api/trucks/:name")
def one_truck(req):
    return json({"name": req["params"]["name"]})

serve(8787)
```

Full working version: [`Misc/examples/server.palmy`](Misc/examples/server.palmy).

## Tests

```bash
make test   # builds, then runs the 9 tests in Lib/test - all passing
```

## Honest status

- PalmyLang 1.1.0 is built and tested locally and packaged for upload to the
  Palmy-Agent-Backend repository. It is not deployed to a public server yet,
  and no public URL is claimed.
- Secrets rule: API keys/tokens live only in server environment variables
  (read them with `import os` -> `os.getenv("KEY")`), never in `.palmy` files,
  never in this repo, never in chat.
- Next steps when Ji says go: upload this structure to GitHub, publish to npm
  as `palmylang`, split `Objects/` and `Modules/` into their own source files,
  and add classes + async.

## Privacy / terms / compliance

See [PRIVACY.md](PRIVACY.md), [TERMS.md](TERMS.md),
[COMPLIANCE_CHECKLIST.md](COMPLIANCE_CHECKLIST.md), [LICENSE](LICENSE)
(Palmy Flask LLC, all rights reserved). Support: palmyflask@outlook.com -
never send passwords, codes, tokens, or API keys.
