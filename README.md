# PalmyLang — Palmy Agent Backend Programming Language

[![PalmyLang](https://img.shields.io/badge/PalmyLang-1.0.0-purple)](#palmy-lang)
[![TypeScript](https://img.shields.io/badge/Interpreter-TypeScript%20%2B%20Node.js-3178c6)](https://www.typescriptlang.org)
[![Node](https://img.shields.io/badge/Node-%3E%3D18-green)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/Tests-9%20passing-brightgreen)](#tests)
![Status](https://img.shields.io/badge/Status-built%2C%20ready%20to%20upload-grey)

**Links:** [Backend repository](https://github.com/iimel3952-sketch/Palmy-Agent-Backend) · [Palmy Agent app](https://github.com/iimel3952-sketch/Palmy-Agent) · [Main website](https://github.com/iimel3952-sketch/Palmy-Agent-Website) · [Web app](https://github.com/iimel3952-sketch/Palmy-Agent-Web-App) · [Language guide](docs/LANGUAGE_GUIDE.md)

![Palmy Agent app](docs/screenshot.png)

![Palmy Agent app modes](docs/palmy-agent.gif)

<a id="palmy-lang"></a>
**PalmyLang** is Palmy Flask's own backend programming language (Ji, 2026-12-11: *"Make a backend programming language like python"*). It reads like Python — indentation blocks, `def`, `if`/`elif`/`else`, lists, dicts, f-strings — but it is an original language: `.palmy` files run on a hand-written **lexer → parser → AST → interpreter** in TypeScript/Node.js. **There is no Python code in this repo.** HTTP serving is built into the language itself with `get` / `post` / `route` / `json` / `serve`.

## Quick start

```bash
npm install
npm run build
node bin/palmy.js run examples/hello.palmy
node bin/palmy.js run examples/server.palmy   # then open http://127.0.0.1:8787
```

Or link the CLI so `palmy` works anywhere:

```bash
npm link
palmy run examples/hello.palmy
palmy check examples/server.palmy
palmy repl
```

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

@post("/api/trucks")
def add_truck(req):
    return json({"added": req["json"]}, 201)

serve(8787)
```

Full working version: [`examples/server.palmy`](examples/server.palmy) — `GET /`, `GET /api/trucks`, `GET /api/trucks/:name`, `POST /api/trucks`, `GET /hello/:name`.

## What's in the language

- **Variables & math** — `x = 6`, `+=`, `+ - * / // % **`, comparisons, `and` / `or` / `not`, `in`
- **Functions** — `def` with defaults + keyword arguments, recursion, `lambda`, decorators (`@get("/")`)
- **Control flow** — `if` / `elif` / `else`, `while`, `for x in ...`, `break`, `continue`, `try` / `except` / `finally`
- **Data** — lists, dicts, indexing (`trucks[-1]`), slicing (`trucks[0:2]`), methods (`append`, `upper`, `join`, `keys`, `get`, …)
- **Strings** — single/double quotes, f-strings `f"Hello {name}"`
- **Builtins** — `print`, `len`, `str`, `int`, `float`, `type`, `range`, `sum`, `min`, `max`, `sorted`, `enumerate`, `zip`, …
- **Imports** — `import math`, `from json import dumps`, plus your own modules (`import helpers` loads `helpers.palmy` next to your file). Builtin modules: `math`, `json`, `time`, `random`, `os`, `sys`
- **HTTP builtins** — `get`, `post`, `put`, `delete`, `route(method, path, handler)`, `json(body, status)`, `serve(port, host)`; path params with `:name` or `{name}`; handlers get `req` with `method`, `path`, `query`, `headers`, `body`, `json`, `params`

See the full [language guide](docs/LANGUAGE_GUIDE.md).

## Project layout

```
src/lexer.ts         Tokenizer with Python-style INDENT/DEDENT
src/parser.ts        Recursive-descent parser → AST
src/interpreter.ts   Tree-walking interpreter + builtins + HTTP server
src/cli.ts           palmy run / check / repl
bin/palmy.js         CLI entry point
examples/            hello.palmy, helpers.palmy, server.palmy
test/palmy.test.mjs  9 tests (language + live HTTP server)
editors/vscode-palmy VS Code syntax highlighting for .palmy files
docs/                Language guide + Palmy Agent photo/GIF
```

## Tests

```bash
npm test        # builds, then runs 9 tests — all passing
npm run example # runs examples/hello.palmy
npm run server  # runs examples/server.palmy on http://127.0.0.1:8787
```

## Honest status

- PalmyLang 1.0.0 is built and tested locally (9/9 tests, hello + server examples verified with real HTTP requests). It is **packaged for upload** to this repository — it is not deployed to a public server yet, and no public URL is claimed.
- Secrets rule still applies: API keys/tokens live only in server environment variables (read them in PalmyLang with `import os` → `os.getenv("KEY")`), never in `.palmy` files, never in this repo, never in chat.
- Next steps when Ji says go: publish to npm as `palmylang`, deploy a PalmyLang server for the Palmy Agent app, and add classes + async.

## Privacy / terms / compliance

See [PRIVACY.md](PRIVACY.md), [TERMS.md](TERMS.md), [COMPLIANCE_CHECKLIST.md](COMPLIANCE_CHECKLIST.md), [LICENSE.md](LICENSE.md) (Palmy Flask LLC, all rights reserved). Support: palmyflask@outlook.com — never send passwords, codes, tokens, or API keys.
