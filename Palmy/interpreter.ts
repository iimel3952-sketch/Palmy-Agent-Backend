// PalmyLang interpreter — tree-walking, runs on Node.js. No Python anywhere.
import { createServer, type Server } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parse, type Node } from "../Parser/parser.js";
import { PalmyError } from "../Parser/lexer.js";

export type Value = any;
export interface RunOptions {
  filename?: string;
  args?: string[];
  print?: (line: string) => void;
}

class ReturnSignal { constructor(public value: Value) {} }
class BreakSignal {}
class ContinueSignal {}

export class PalmyFunction {
  constructor(
    public name: string,
    public params: { name: string; def: Node | null }[],
    public body: Node[] | null,          // null for lambda (exprBody used)
    public exprBody: Node | null,
    public closure: Env,
  ) {}
}
export class HttpResponse {
  constructor(public body: Value, public status = 200, public contentType = "application/json") {}
}
class PalmyModule { constructor(public name: string, public vars: Map<string, Value>) {} }

class Env {
  vars = new Map<string, Value>();
  constructor(public parent: Env | null = null) {}
  get(name: string): Value {
    if (this.vars.has(name)) return this.vars.get(name);
    if (this.parent) return this.parent.get(name);
    throw new PalmyError(`Name '${name}' is not defined`);
  }
  set(name: string, value: Value): void { this.vars.set(name, value); }
  has(name: string): boolean { return this.vars.has(name) || (this.parent?.has(name) ?? false); }
}

export function truthy(v: Value): boolean {
  if (v === null || v === undefined || v === false) return false;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string" || Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.keys(v).length > 0;
  return true;
}

export function palmyStr(v: Value): string {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return "[" + v.map(palmyRepr).join(", ") + "]";
  if (v instanceof PalmyFunction) return `<function ${v.name}>`;
  if (v instanceof PalmyModule) return `<module ${v.name}>`;
  if (typeof v === "function") return "<builtin function>";
  if (typeof v === "object") return "{" + Object.entries(v).map(([k, val]) => `${palmyRepr(k)}: ${palmyRepr(val)}`).join(", ") + "}";
  return String(v);
}
function palmyRepr(v: Value): string { return typeof v === "string" ? `'${v}'` : palmyStr(v); }

function deepEqual(a: Value, b: Value): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

interface Route { method: string; pattern: string; handler: Value; }

export class Interpreter {
  globals = new Env();
  routes: Route[] = [];
  server: Server | null = null;
  private modules = new Map<string, PalmyModule>();
  private printFn: (line: string) => void;
  private currentDir: string;
  args: string[];

  constructor(options: RunOptions = {}) {
    this.printFn = options.print ?? ((line) => console.log(line));
    this.args = options.args ?? [];
    this.currentDir = options.filename ? dirname(resolve(options.filename)) : process.cwd();
    this.installBuiltins();
  }

  run(source: string, filename?: string): Value {
    if (filename) this.currentDir = dirname(resolve(filename));
    let result: Value = null;
    for (const stmt of parse(source)) result = this.exec(stmt, this.globals);
    return result;
  }

  // ---------- statements ----------
  private execBlock(body: Node[], env: Env): void {
    for (const stmt of body) this.exec(stmt, env);
  }

  private exec(node: Node, env: Env): Value {
    try {
      switch (node.kind) {
        case "expr": return this.eval(node.value, env);
        case "pass": return null;
        case "break": throw new BreakSignal();
        case "continue": throw new ContinueSignal();
        case "return": throw new ReturnSignal(node.value ? this.eval(node.value, env) : null);
        case "raise": throw new PalmyError(palmyStr(this.eval(node.value, env)), node.line);
        case "assign": {
          let value = this.eval(node.value, env);
          if (node.op !== "=") {
            const current = this.eval(node.target, env);
            value = this.binary(node.op.slice(0, -1), current, value, node.line);
          }
          this.assign(node.target, value, env);
          return value;
        }
        case "def": {
          let fn: Value = new PalmyFunction(node.name, node.params, node.body, null, env);
          env.set(node.name, fn);
          for (const deco of node.decorators) {
            const decorator = this.eval(deco.expr, env);
            fn = this.call(decorator, [fn], {}, node.line);
            env.set(node.name, fn);
          }
          return fn;
        }
        case "if": {
          if (truthy(this.eval(node.test, env))) { this.execBlock(node.body, env); return null; }
          for (const elif of node.elifs)
            if (truthy(this.eval(elif.test, env))) { this.execBlock(elif.body, env); return null; }
          this.execBlock(node.elseBody, env);
          return null;
        }
        case "while": {
          while (truthy(this.eval(node.test, env))) {
            try { this.execBlock(node.body, env); }
            catch (e) { if (e instanceof BreakSignal) break; if (!(e instanceof ContinueSignal)) throw e; }
          }
          return null;
        }
        case "for": {
          for (const item of this.iterate(this.eval(node.iter, env), node.line)) {
            env.set(node.target, item);
            try { this.execBlock(node.body, env); }
            catch (e) { if (e instanceof BreakSignal) break; if (!(e instanceof ContinueSignal)) throw e; }
          }
          return null;
        }
        case "try": {
          try { this.execBlock(node.body, env); }
          catch (e) {
            if (e instanceof ReturnSignal || e instanceof BreakSignal || e instanceof ContinueSignal) throw e;
            if (!node.handler.length) throw e;
            if (node.errorName) env.set(node.errorName, e instanceof Error ? e.message : palmyStr(e));
            this.execBlock(node.handler, env);
          } finally { this.execBlock(node.finalBody, env); }
          return null;
        }
        case "import": env.set(node.alias, this.loadModule(node.name, node.line)); return null;
        case "fromImport": {
          const mod = this.loadModule(node.name, node.line);
          for (const { name, alias } of node.names) {
            if (!mod.vars.has(name)) throw new PalmyError(`Module '${node.name}' has no '${name}'`, node.line);
            env.set(alias, mod.vars.get(name));
          }
          return null;
        }
        default: throw new PalmyError(`Unknown statement '${node.kind}'`, node.line);
      }
    } catch (e) {
      if (e instanceof PalmyError && e.line === undefined) e.line = node.line, e.message = `Line ${node.line}: ${e.message}`;
      throw e;
    }
  }

  private assign(target: Node, value: Value, env: Env): void {
    if (target.kind === "name") { env.set(target.name, value); return; }
    const object = this.eval(target.object, env);
    if (target.kind === "index") {
      const key = this.eval(target.index, env);
      if (Array.isArray(object)) object[key < 0 ? object.length + key : key] = value;
      else if (object && typeof object === "object") object[String(key)] = value;
      else throw new PalmyError("That value does not support item assignment", target.line);
      return;
    }
    if (target.kind === "attr") {
      if (object instanceof PalmyModule) object.vars.set(target.name, value);
      else if (object && typeof object === "object") object[target.name] = value;
      else throw new PalmyError("That value does not support attribute assignment", target.line);
      return;
    }
    throw new PalmyError("Invalid assignment target", target.line);
  }

  private iterate(v: Value, line: number): Value[] {
    if (Array.isArray(v)) return [...v];
    if (typeof v === "string") return [...v];
    if (v && typeof v === "object") return Object.keys(v);
    throw new PalmyError(`'${palmyStr(v)}' is not iterable`, line);
  }

  // ---------- expressions ----------
  private eval(node: Node, env: Env): Value {
    switch (node.kind) {
      case "number": case "string": case "bool": return node.value;
      case "none": return null;
      case "name": return env.get(node.name);
      case "fstring":
        return node.parts.map((p: any) => typeof p === "string" ? p : palmyStr(this.eval(p, env))).join("");
      case "list": return node.items.map((item: Node) => this.eval(item, env));
      case "dict": {
        const out: Record<string, Value> = {};
        for (const e of node.entries) out[String(this.eval(e.key, env))] = this.eval(e.value, env);
        return out;
      }
      case "lambda": return new PalmyFunction("<lambda>", node.params, null, node.body, env);
      case "not": return !truthy(this.eval(node.value, env));
      case "and": { const l = this.eval(node.left, env); return truthy(l) ? this.eval(node.right, env) : l; }
      case "or": { const l = this.eval(node.left, env); return truthy(l) ? l : this.eval(node.right, env); }
      case "unary": { const v = this.eval(node.value, env); return node.op === "-" ? -v : +v; }
      case "binary": return this.binary(node.op, this.eval(node.left, env), this.eval(node.right, env), node.line);
      case "index": {
        const object = this.eval(node.object, env);
        const key = this.eval(node.index, env);
        if (Array.isArray(object) || typeof object === "string") {
          const idx = key < 0 ? object.length + key : key;
          if (idx < 0 || idx >= object.length) throw new PalmyError("Index out of range", node.line);
          return object[idx];
        }
        if (object && typeof object === "object") {
          if (!(String(key) in object)) throw new PalmyError(`Key '${key}' not found`, node.line);
          return object[String(key)];
        }
        throw new PalmyError("That value is not indexable", node.line);
      }
      case "slice": {
        const object = this.eval(node.object, env);
        const start = node.start ? this.eval(node.start, env) : undefined;
        const stop = node.stop ? this.eval(node.stop, env) : undefined;
        if (Array.isArray(object) || typeof object === "string") return object.slice(start, stop);
        throw new PalmyError("That value cannot be sliced", node.line);
      }
      case "attr": return this.getAttr(this.eval(node.object, env), node.name, node.line);
      case "call": {
        const func = this.eval(node.func, env);
        const args = node.args.map((a: Node) => this.eval(a, env));
        const kwargs: Record<string, Value> = {};
        for (const kw of node.kwargs) kwargs[kw.name] = this.eval(kw.value, env);
        return this.call(func, args, kwargs, node.line);
      }
      default: throw new PalmyError(`Unknown expression '${node.kind}'`, node.line);
    }
  }

  private binary(op: string, a: Value, b: Value, line: number): Value {
    switch (op) {
      case "+":
        if (typeof a === "string" || typeof b === "string") return palmyStr(a) + palmyStr(b);
        if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b];
        return a + b;
      case "-": return a - b;
      case "*":
        if (typeof a === "string" && typeof b === "number") return a.repeat(Math.max(0, b));
        if (typeof b === "string" && typeof a === "number") return b.repeat(Math.max(0, a));
        if (Array.isArray(a) && typeof b === "number") return Array.from({ length: Math.max(0, b) }, () => a).flat();
        return a * b;
      case "/": if (b === 0) throw new PalmyError("Division by zero", line); return a / b;
      case "//": if (b === 0) throw new PalmyError("Division by zero", line); return Math.floor(a / b);
      case "%": if (b === 0) throw new PalmyError("Division by zero", line); return ((a % b) + b) % b;
      case "**": return a ** b;
      case "==": return deepEqual(a, b);
      case "!=": return !deepEqual(a, b);
      case "<": return a < b; case "<=": return a <= b;
      case ">": return a > b; case ">=": return a >= b;
      case "in":
        if (Array.isArray(b)) return b.some((x) => deepEqual(x, a));
        if (typeof b === "string") return b.includes(String(a));
        if (b && typeof b === "object") return String(a) in b;
        throw new PalmyError("Right side of 'in' must be a list, string, or dict", line);
      case "not in": return !this.binary("in", a, b, line);
      default: throw new PalmyError(`Unknown operator '${op}'`, line);
    }
  }

  call(func: Value, args: Value[], kwargs: Record<string, Value>, line = 0): Value {
    if (typeof func === "function") return func(...args, ...(Object.keys(kwargs).length ? [kwargs] : []));
    if (func instanceof PalmyFunction) {
      const env = new Env(func.closure);
      func.params.forEach((param, i) => {
        if (i < args.length) env.set(param.name, args[i]);
        else if (param.name in kwargs) env.set(param.name, kwargs[param.name]);
        else if (param.def) env.set(param.name, this.eval(param.def, func.closure));
        else throw new PalmyError(`${func.name}() is missing argument '${param.name}'`, line);
      });
      if (args.length > func.params.length)
        throw new PalmyError(`${func.name}() takes ${func.params.length} argument(s) but ${args.length} were given`, line);
      try {
        if (func.exprBody) return this.eval(func.exprBody, env);
        this.execBlock(func.body ?? [], env);
        return null;
      } catch (e) {
        if (e instanceof ReturnSignal) return e.value;
        throw e;
      }
    }
    throw new PalmyError(`'${palmyStr(func)}' is not callable`, line);
  }

  private getAttr(object: Value, name: string, line: number): Value {
    if (object instanceof PalmyModule) {
      if (!object.vars.has(name)) throw new PalmyError(`Module '${object.name}' has no '${name}'`, line);
      return object.vars.get(name);
    }
    if (typeof object === "string") {
      const methods: Record<string, Value> = {
        upper: () => object.toUpperCase(), lower: () => object.toLowerCase(),
        strip: () => object.trim(), title: () => object.replace(/\b\w/g, (c) => c.toUpperCase()),
        capitalize: () => object.charAt(0).toUpperCase() + object.slice(1),
        split: (sep?: string) => sep ? object.split(sep) : object.split(/\s+/).filter(Boolean),
        replace: (a: string, b: string) => object.split(a).join(b),
        startswith: (s: string) => object.startsWith(s), endswith: (s: string) => object.endsWith(s),
        join: (items: Value[]) => items.map(palmyStr).join(object),
        find: (s: string) => object.indexOf(s),
      };
      if (name in methods) return methods[name];
    }
    if (Array.isArray(object)) {
      const methods: Record<string, Value> = {
        append: (v: Value) => { object.push(v); return null; },
        extend: (items: Value[]) => { object.push(...items); return null; },
        insert: (i: number, v: Value) => { object.splice(i, 0, v); return null; },
        pop: (i = -1) => object.splice(i < 0 ? object.length + i : i, 1)[0] ?? null,
        remove: (v: Value) => { const i = object.findIndex((x) => deepEqual(x, v)); if (i >= 0) object.splice(i, 1); return null; },
        index: (v: Value) => object.findIndex((x) => deepEqual(x, v)),
        count: (v: Value) => object.filter((x) => deepEqual(x, v)).length,
        sort: () => { object.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return null; },
        reverse: () => { object.reverse(); return null; },
        copy: () => [...object],
      };
      if (name in methods) return methods[name];
    }
    if (object && typeof object === "object") {
      if (name in object) return object[name];
      const methods: Record<string, Value> = {
        keys: () => Object.keys(object), values: () => Object.values(object),
        items: () => Object.entries(object).map(([k, v]) => [k, v]),
        get: (key: string, fallback: Value = null) => object[key] ?? fallback,
        copy: () => ({ ...object }),
      };
      if (name in methods) return methods[name];
    }
    throw new PalmyError(`'${palmyStr(object)}' has no attribute '${name}'`, line);
  }

  // ---------- modules ----------
  private loadModule(name: string, line: number): PalmyModule {
    if (this.modules.has(name)) return this.modules.get(name)!;
    const builtin = this.builtinModule(name);
    if (builtin) { this.modules.set(name, builtin); return builtin; }
    const candidates = [join(this.currentDir, `${name}.palmy`), join(this.currentDir, name, "__init__.palmy")];
    const file = candidates.find((c) => existsSync(c));
    if (!file) throw new PalmyError(`Module '${name}' not found (looked for ${name}.palmy next to your file)`, line);
    const mod = new PalmyModule(name, new Map());
    this.modules.set(name, mod); // set first so circular imports do not loop forever
    const savedDir = this.currentDir;
    this.currentDir = dirname(file);
    const env = new Env(this.globals);
    try { this.execBlock(parse(readFileSync(file, "utf8")), env); }
    finally { this.currentDir = savedDir; }
    mod.vars = env.vars;
    return mod;
  }

  private builtinModule(name: string): PalmyModule | null {
    const make = (entries: Record<string, Value>) => new PalmyModule(name, new Map(Object.entries(entries)));
    switch (name) {
      case "math": return make({
        pi: Math.PI, e: Math.E, sqrt: Math.sqrt, floor: Math.floor, ceil: Math.ceil,
        abs: Math.abs, pow: Math.pow, sin: Math.sin, cos: Math.cos, tan: Math.tan,
        log: Math.log, round: Math.round,
      });
      case "json": return make({
        dumps: (v: Value) => JSON.stringify(v),
        loads: (s: string) => JSON.parse(s),
      });
      case "time": return make({
        now: () => Date.now() / 1000,
        sleep: (seconds: number) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000); return null; },
      });
      case "random": return make({
        random: () => Math.random(),
        randint: (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1)),
        choice: (items: Value[]) => items[Math.floor(Math.random() * items.length)],
      });
      case "os": return make({
        getenv: (key: string, fallback: Value = null) => process.env[key] ?? fallback,
        cwd: () => process.cwd(),
      });
      case "sys": return make({ argv: this.args, version: "PalmyLang 1.0.0" });
      default: return null;
    }
  }

  // ---------- builtins + HTTP ----------
  private addRoute(method: string, pattern: string, handler?: Value): Value {
    if (handler === undefined) return (fn: Value) => { this.routes.push({ method, pattern, handler: fn }); return fn; };
    this.routes.push({ method, pattern, handler });
    return handler;
  }

  serve(port = 8787, host = "127.0.0.1"): Server {
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c as Buffer));
      req.on("end", () => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const rawBody = Buffer.concat(chunks).toString("utf8");
        let parsedJson: Value = null;
        try { parsedJson = rawBody ? JSON.parse(rawBody) : null; } catch { parsedJson = null; }
        const match = this.matchRoute(req.method ?? "GET", url.pathname);
        if (!match) {
          res.writeHead(404, { "content-type": "application/json" });
          return res.end(JSON.stringify({ error: "Not found", path: url.pathname }));
        }
        try {
          const request = {
            method: req.method, path: url.pathname,
            query: Object.fromEntries(url.searchParams), headers: req.headers,
            body: rawBody, json: parsedJson, params: match.params,
          };
          const result = this.call(match.route.handler, [request], {});
          this.sendResponse(res, result);
        } catch (e) {
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
        }
      });
    });
    server.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE")
        this.printFn(`PalmyLang: port ${port} is already in use — try serve(${port + 1}) or stop the other server.`);
      else this.printFn(`PalmyLang server error: ${err.message}`);
    });
    server.listen(port, host, () => {
      const address = server.address();
      const actual = typeof address === "object" && address ? address.port : port;
      this.printFn(`PalmyLang server running at http://${host}:${actual}`);
    });
    this.server = server;
    return server;
  }

  private matchRoute(method: string, path: string): { route: Route; params: Record<string, string> } | null {
    for (const route of this.routes) {
      if (route.method !== method && route.method !== "ANY") continue;
      const patternParts = route.pattern.split("/").filter(Boolean);
      const pathParts = path.split("/").filter(Boolean);
      if (patternParts.length !== pathParts.length) continue;
      const params: Record<string, string> = {};
      let ok = true;
      patternParts.forEach((part, i) => {
        if (part.startsWith(":") || (part.startsWith("{") && part.endsWith("}")))
          params[part.replace(/^[:{]|[}]$/g, "")] = decodeURIComponent(pathParts[i]);
        else if (part !== pathParts[i]) ok = false;
      });
      if (ok) return { route, params };
    }
    return null;
  }

  private sendResponse(res: any, result: Value): void {
    if (result instanceof HttpResponse) {
      res.writeHead(result.status, { "content-type": result.contentType });
      return res.end(typeof result.body === "string" ? result.body : JSON.stringify(result.body));
    }
    if (Array.isArray(result) && result.length === 2 && typeof result[0] === "number")
      return this.sendResponse(res, new HttpResponse(result[1], result[0],
        typeof result[1] === "string" ? "text/plain" : "application/json"));
    if (typeof result === "string") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(result);
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(result ?? null));
  }

  private installBuiltins(): void {
    const g = this.globals;
    const set = (name: string, value: Value) => g.set(name, value);
    set("print", (...args: Value[]) => { this.printFn(args.map(palmyStr).join(" ")); return null; });
    set("len", (v: Value) => v?.length ?? Object.keys(v ?? {}).length);
    set("str", (v: Value) => palmyStr(v));
    set("int", (v: Value) => Math.trunc(Number(v)));
    set("float", (v: Value) => Number(v));
    set("bool", (v: Value) => truthy(v));
    set("type", (v: Value) =>
      v === null ? "NoneType" : Array.isArray(v) ? "list" : v instanceof PalmyFunction ? "function"
      : v instanceof PalmyModule ? "module" : typeof v === "object" ? "dict" : typeof v);
    set("range", (a: number, b?: number, step = 1) => {
      const start = b === undefined ? 0 : a, stop = b === undefined ? a : b, out: number[] = [];
      for (let i = start; step > 0 ? i < stop : i > stop; i += step) out.push(i);
      return out;
    });
    set("list", (v: Value = []) => Array.isArray(v) ? [...v] : typeof v === "string" ? [...v] : Object.keys(v ?? {}));
    set("dict", (v: Value = {}) => ({ ...(v ?? {}) }));
    set("sum", (items: Value[]) => items.reduce((a, b) => a + b, 0));
    set("min", (...args: Value[]) => Math.min(...(Array.isArray(args[0]) ? args[0] : args)));
    set("max", (...args: Value[]) => Math.max(...(Array.isArray(args[0]) ? args[0] : args)));
    set("abs", Math.abs);
    set("round", (v: number, digits = 0) => Number(v.toFixed(digits)));
    set("sorted", (items: Value[]) => [...items].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
    set("reversed", (items: Value[]) => [...items].reverse());
    set("enumerate", (items: Value[]) => items.map((v, i) => [i, v]));
    set("zip", (a: Value[], b: Value[]) => a.map((v, i) => [v, b[i]]));
    set("chr", (code: number) => String.fromCharCode(code));
    set("ord", (ch: string) => ch.charCodeAt(0));
    // HTTP builtins
    set("route", (method: string, pattern: string, handler?: Value) => this.addRoute(method.toUpperCase(), pattern, handler));
    set("get", (pattern: string, handler?: Value) => this.addRoute("GET", pattern, handler));
    set("post", (pattern: string, handler?: Value) => this.addRoute("POST", pattern, handler));
    set("put", (pattern: string, handler?: Value) => this.addRoute("PUT", pattern, handler));
    set("delete", (pattern: string, handler?: Value) => this.addRoute("DELETE", pattern, handler));
    set("json", (body: Value, status: Value = 200) =>
      new HttpResponse(body, typeof status === "object" && status !== null ? (status.status ?? 200) : status));
    set("serve", (port: Value = 8787, host: Value = "127.0.0.1") => {
      if (typeof port === "object" && port !== null) { host = port.host ?? host; port = port.port ?? 8787; }
      return this.serve(Number(port), String(host));
    });
  }
}

export function runSource(source: string, options: RunOptions = {}): Interpreter {
  const interpreter = new Interpreter(options);
  interpreter.run(source, options.filename);
  return interpreter;
}
