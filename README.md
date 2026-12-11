# PalmyLang


[![PalmyLang](https://img.shields.io/badge/PalmyLang-1.2.0-purple)](#)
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


Version 1.2.0 (2026-12-11) is the latest release: [PalmyLang v1.2.0](https://github.com/iimel3952-sketch/Palmy-Agent-Backend/releases/tag/v1.2.0) with `palmylang-1.2.0.zip` and `palmylang-1.2.0.vsix`. The repository is structured like the CPython layout in Ji's photos, adapted with original PalmyLang code and files.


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
               icon, palmylang-1.2.0.vsix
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
