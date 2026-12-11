#!/usr/bin/env node
// PalmyLang CLI: palmy run file.palmy | palmy check file.palmy | palmy repl
import { readFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { Interpreter, palmyStr } from "./interpreter.js";
import { parse } from "../Parser/parser.js";
import { PalmyError } from "../Parser/lexer.js";

export const VERSION = "1.1.0";

const HELP = `PalmyLang ${VERSION} — a Python-like backend programming language

Usage:
  palmy run <file.palmy> [args...]   Run a PalmyLang program
  palmy <file.palmy>                 Same as run
  palmy check <file.palmy>           Check syntax without running
  palmy repl                         Interactive shell
  palmy --version                    Show version
  palmy --help                       Show this help

Examples:
  palmy run Misc/examples/hello.palmy
  palmy run Misc/examples/server.palmy    Then open http://127.0.0.1:8787
`;

function runFile(file: string, args: string[]): void {
  const path = resolve(file);
  if (!existsSync(path)) { console.error(`palmy: file not found: ${file}`); process.exit(1); }
  try {
    new Interpreter({ filename: path, args }).run(readFileSync(path, "utf8"), path);
  } catch (e) {
    console.error(e instanceof PalmyError ? `PalmyError: ${e.message}` : e);
    process.exit(1);
  }
}

function repl(): void {
  console.log(`PalmyLang ${VERSION} — type Palmy code, Ctrl+C to exit`);
  const interpreter = new Interpreter();
  const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: ">>> " });
  let buffer = "";
  rl.prompt();
  rl.on("line", (line) => {
    buffer += (buffer ? "\n" : "") + line;
    // Keep collecting while a block opener has no indented body yet.
    if (/:\s*$/.test(line) || (buffer.includes("\n") && /^\s+/.test(line))) {
      rl.setPrompt("... "); rl.prompt(); return;
    }
    try {
      const result = interpreter.run(buffer);
      if (result !== null && result !== undefined && !/^\s*(print|def|if|for|while|import|from)\b/.test(buffer))
        console.log(palmyStr(result));
    } catch (e) {
      console.error(e instanceof Error ? e.message : e);
    }
    buffer = "";
    rl.setPrompt(">>> "); rl.prompt();
  });
}

export function main(argv: string[]): void {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h" || command === "help") return console.log(HELP);
  if (command === "--version" || command === "-v" || command === "version") return console.log(`PalmyLang ${VERSION}`);
  if (command === "repl") return repl();
  if (command === "run") {
    if (!rest[0]) { console.error("palmy: run needs a .palmy file"); process.exit(1); }
    return runFile(rest[0], rest.slice(1));
  }
  if (command === "check") {
    if (!rest[0] || !existsSync(resolve(rest[0]))) { console.error(`palmy: file not found: ${rest[0]}`); process.exit(1); }
    try { parse(readFileSync(resolve(rest[0]), "utf8")); console.log(`OK: ${rest[0]} parses cleanly`); }
    catch (e) { console.error(e instanceof Error ? e.message : e); process.exit(1); }
    return;
  }
  if (command.endsWith(".palmy")) return runFile(command, rest);
  console.error(`palmy: unknown command '${command}'\n\n${HELP}`);
  process.exit(1);
}

main(process.argv.slice(2));
