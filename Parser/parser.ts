// PalmyLang parser — builds an AST from lexer tokens.
import { tokenize, PalmyError, type Token } from "./lexer.js";

export type Node = { kind: string; line: number; [key: string]: any };

export class Parser {
  private tokens: Token[];
  private pos = 0;
  constructor(source: string) { this.tokens = tokenize(source); }

  private peek(): Token { return this.tokens[this.pos]; }
  private next(): Token { return this.tokens[this.pos++]; }
  private check(value: string): boolean { const t = this.peek(); return (t.type === "OP" || t.type === "NAME") && t.value === value; }
  private match(value: string): boolean { if (this.check(value)) { this.pos++; return true; } return false; }
  private expect(value: string): Token {
    if (!this.check(value)) throw new PalmyError(`Expected '${value}' but found '${this.peek().value || this.peek().type}'`, this.peek().line);
    return this.next();
  }
  private expectName(): Token {
    const t = this.peek();
    if (t.type !== "NAME") throw new PalmyError(`Expected a name but found '${t.value || t.type}'`, t.line);
    return this.next();
  }
  private node(kind: string, line: number, extra: Record<string, any> = {}): Node { return { kind, line, ...extra }; }

  parseProgram(): Node[] {
    const body: Node[] = [];
    while (this.peek().type !== "EOF") {
      if (this.peek().type === "NEWLINE") { this.next(); continue; }
      body.push(this.parseStatement());
    }
    return body;
  }

  private parseSuite(): Node[] {
    if (this.peek().type === "NEWLINE") {
      this.next();
      if (this.peek().type !== "INDENT") throw new PalmyError("Expected an indented block", this.peek().line);
      this.next();
      const body: Node[] = [];
      while (this.peek().type !== "DEDENT" && this.peek().type !== "EOF") {
        if (this.peek().type === "NEWLINE") { this.next(); continue; }
        body.push(this.parseStatement());
      }
      if (this.peek().type === "DEDENT") this.next();
      return body;
    }
    const stmt = this.parseSimple();
    this.endOfLine();
    return [stmt];
  }

  private endOfLine(): void {
    if (this.peek().type === "NEWLINE") this.next();
    else if (this.peek().type !== "EOF" && this.peek().type !== "DEDENT")
      throw new PalmyError(`Unexpected '${this.peek().value}' at end of line`, this.peek().line);
  }

  parseStatement(): Node {
    const decorators: Node[] = [];
    while (this.check("@")) {
      const line = this.next().line;
      decorators.push(this.node("decorator", line, { expr: this.parseExpression() }));
      this.endOfLine();
    }
    const t = this.peek();
    if (this.check("def")) return this.parseDef(decorators);
    if (decorators.length) throw new PalmyError("Decorators can only go above a def", t.line);
    if (this.check("if")) return this.parseIf();
    if (this.check("while")) {
      const line = this.next().line;
      const test = this.parseExpression();
      this.expect(":");
      return this.node("while", line, { test, body: this.parseSuite() });
    }
    if (this.check("for")) {
      const line = this.next().line;
      const target = this.expectName().value;
      this.expect("in");
      const iter = this.parseExpression();
      this.expect(":");
      return this.node("for", line, { target, iter, body: this.parseSuite() });
    }
    if (this.check("try")) {
      const line = this.next().line;
      this.expect(":");
      const body = this.parseSuite();
      let handler: Node[] = [], errorName: string | null = null, finalBody: Node[] = [];
      if (this.match("except")) {
        if (this.peek().type === "NAME") {
          const first = this.next().value;
          if (this.match("as")) errorName = this.expectName().value; else errorName = first;
        }
        this.expect(":");
        handler = this.parseSuite();
      }
      if (this.match("finally")) { this.expect(":"); finalBody = this.parseSuite(); }
      if (!handler.length && !finalBody.length) throw new PalmyError("try needs an except or finally block", line);
      return this.node("try", line, { body, handler, errorName, finalBody });
    }
    const stmt = this.parseSimple();
    this.endOfLine();
    return stmt;
  }

  private parseDef(decorators: Node[]): Node {
    const line = this.expect("def").line;
    const name = this.expectName().value;
    this.expect("(");
    const params: { name: string; def: Node | null }[] = [];
    if (!this.check(")")) {
      do {
        const pName = this.expectName().value;
        const def = this.match("=") ? this.parseExpression() : null;
        params.push({ name: pName, def });
      } while (this.match(","));
    }
    this.expect(")");
    this.expect(":");
    return this.node("def", line, { name, params, body: this.parseSuite(), decorators });
  }

  private parseIf(): Node {
    const line = this.expect("if").line;
    const test = this.parseExpression();
    this.expect(":");
    const body = this.parseSuite();
    const elifs: { test: Node; body: Node[] }[] = [];
    while (this.check("elif")) {
      this.next();
      const elifTest = this.parseExpression();
      this.expect(":");
      elifs.push({ test: elifTest, body: this.parseSuite() });
    }
    let elseBody: Node[] = [];
    if (this.match("else")) { this.expect(":"); elseBody = this.parseSuite(); }
    return this.node("if", line, { test, body, elifs, elseBody });
  }

  private parseSimple(): Node {
    const t = this.peek();
    if (this.match("return")) {
      const value = (this.peek().type === "NEWLINE" || this.peek().type === "EOF" || this.peek().type === "DEDENT")
        ? null : this.parseExpression();
      return this.node("return", t.line, { value });
    }
    if (this.match("break")) return this.node("break", t.line);
    if (this.match("continue")) return this.node("continue", t.line);
    if (this.match("pass")) return this.node("pass", t.line);
    if (this.match("import")) {
      const name = this.expectName().value;
      const alias = this.match("as") ? this.expectName().value : name;
      return this.node("import", t.line, { name, alias });
    }
    if (this.match("from")) {
      const name = this.expectName().value;
      this.expect("import");
      const names: { name: string; alias: string }[] = [];
      do {
        const n = this.expectName().value;
        names.push({ name: n, alias: this.match("as") ? this.expectName().value : n });
      } while (this.match(","));
      return this.node("fromImport", t.line, { name, names });
    }
    if (this.match("raise")) return this.node("raise", t.line, { value: this.parseExpression() });

    const expr = this.parseExpression();
    const op = this.peek();
    if (op.type === "OP" && ["=", "+=", "-=", "*=", "/=", "%=", "**=", "//="].includes(op.value)) {
      this.next();
      if (!["name", "index", "attr"].includes(expr.kind))
        throw new PalmyError("You can only assign to a variable, list item, or dict key", t.line);
      return this.node("assign", t.line, { target: expr, op: op.value, value: this.parseExpression() });
    }
    return this.node("expr", t.line, { value: expr });
  }

  parseExpression(): Node { return this.parseOr(); }

  private parseOr(): Node {
    let left = this.parseAnd();
    while (this.check("or")) { const line = this.next().line; left = this.node("or", line, { left, right: this.parseAnd() }); }
    return left;
  }
  private parseAnd(): Node {
    let left = this.parseNot();
    while (this.check("and")) { const line = this.next().line; left = this.node("and", line, { left, right: this.parseNot() }); }
    return left;
  }
  private parseNot(): Node {
    if (this.check("not")) { const line = this.next().line; return this.node("not", line, { value: this.parseNot() }); }
    return this.parseComparison();
  }
  private parseComparison(): Node {
    let left = this.parseAddSub();
    for (;;) {
      const t = this.peek();
      if (t.type === "OP" && ["==", "!=", "<", "<=", ">", ">="].includes(t.value)) {
        this.next();
        left = this.node("binary", t.line, { op: t.value, left, right: this.parseAddSub() });
      } else if (this.check("in")) {
        this.next();
        left = this.node("binary", t.line, { op: "in", left, right: this.parseAddSub() });
      } else if (this.check("not") && this.tokens[this.pos + 1]?.value === "in") {
        this.next(); this.next();
        left = this.node("binary", t.line, { op: "not in", left, right: this.parseAddSub() });
      } else return left;
    }
  }
  private parseAddSub(): Node {
    let left = this.parseMulDiv();
    while (this.check("+") || this.check("-")) {
      const op = this.next();
      left = this.node("binary", op.line, { op: op.value, left, right: this.parseMulDiv() });
    }
    return left;
  }
  private parseMulDiv(): Node {
    let left = this.parseUnary();
    while (["*", "/", "//", "%"].some((o) => this.check(o))) {
      const op = this.next();
      left = this.node("binary", op.line, { op: op.value, left, right: this.parseUnary() });
    }
    return left;
  }
  private parseUnary(): Node {
    if (this.check("-") || this.check("+")) {
      const op = this.next();
      return this.node("unary", op.line, { op: op.value, value: this.parseUnary() });
    }
    return this.parsePower();
  }
  private parsePower(): Node {
    const base = this.parsePostfix();
    if (this.check("**")) {
      const line = this.next().line;
      return this.node("binary", line, { op: "**", left: base, right: this.parseUnary() });
    }
    return base;
  }
  private parsePostfix(): Node {
    let expr = this.parseAtom();
    for (;;) {
      if (this.check("(")) {
        const line = this.next().line;
        const args: Node[] = [], kwargs: { name: string; value: Node }[] = [];
        if (!this.check(")")) {
          do {
            if (this.peek().type === "NAME" && this.tokens[this.pos + 1]?.value === "=") {
              const name = this.next().value; this.next();
              kwargs.push({ name, value: this.parseExpression() });
            } else args.push(this.parseExpression());
          } while (this.match(","));
        }
        this.expect(")");
        expr = this.node("call", line, { func: expr, args, kwargs });
      } else if (this.check("[")) {
        const line = this.next().line;
        let start: Node | null = null, stop: Node | null = null, isSlice = false;
        if (!this.check(":")) start = this.parseExpression();
        if (this.match(":")) {
          isSlice = true;
          if (!this.check("]") && !this.check(":")) stop = this.parseExpression();
          if (this.match(":") && !this.check("]")) this.parseExpression(); // step parsed, applied simply
        }
        this.expect("]");
        expr = isSlice
          ? this.node("slice", line, { object: expr, start, stop })
          : this.node("index", line, { object: expr, index: start });
      } else if (this.check(".")) {
        const line = this.next().line;
        expr = this.node("attr", line, { object: expr, name: this.expectName().value });
      } else return expr;
    }
  }

  private parseAtom(): Node {
    const t = this.next();
    if (t.type === "NUMBER") return this.node("number", t.line, { value: Number(t.value) });
    if (t.type === "STRING") return this.node("string", t.line, { value: t.value });
    if (t.type === "FSTRING") return this.parseFString(t);
    if (t.type === "NAME") {
      if (t.value === "True") return this.node("bool", t.line, { value: true });
      if (t.value === "False") return this.node("bool", t.line, { value: false });
      if (t.value === "None") return this.node("none", t.line);
      if (t.value === "lambda") {
        const params: { name: string; def: Node | null }[] = [];
        if (!this.check(":")) {
          do { params.push({ name: this.expectName().value, def: this.match("=") ? this.parseExpression() : null }); }
          while (this.match(","));
        }
        this.expect(":");
        return this.node("lambda", t.line, { params, body: this.parseExpression() });
      }
      return this.node("name", t.line, { name: t.value });
    }
    if (t.value === "(") {
      if (this.match(")")) return this.node("list", t.line, { items: [] });
      const first = this.parseExpression();
      if (this.match(",")) {
        const items = [first];
        while (!this.check(")")) { items.push(this.parseExpression()); if (!this.match(",")) break; }
        this.expect(")");
        return this.node("list", t.line, { items });
      }
      this.expect(")");
      return first;
    }
    if (t.value === "[") {
      const items: Node[] = [];
      if (!this.check("]")) {
        do { items.push(this.parseExpression()); } while (this.match(",") && !this.check("]"));
      }
      this.expect("]");
      return this.node("list", t.line, { items });
    }
    if (t.value === "{") {
      const entries: { key: Node; value: Node }[] = [];
      if (!this.check("}")) {
        do {
          const key = this.parseExpression();
          this.expect(":");
          entries.push({ key, value: this.parseExpression() });
        } while (this.match(",") && !this.check("}"));
      }
      this.expect("}");
      return this.node("dict", t.line, { entries });
    }
    throw new PalmyError(`Unexpected '${t.value || t.type}'`, t.line);
  }

  private parseFString(t: Token): Node {
    const parts: (string | Node)[] = [];
    const re = /\{([^{}]+)\}/g;
    let last = 0, m: RegExpExecArray | null;
    while ((m = re.exec(t.value)) !== null) {
      if (m.index > last) parts.push(t.value.slice(last, m.index));
      parts.push(new Parser(m[1].trim()).parseExpression());
      last = m.index + m[0].length;
    }
    if (last < t.value.length) parts.push(t.value.slice(last));
    return this.node("fstring", t.line, { parts });
  }
}

export function parse(source: string): Node[] { return new Parser(source).parseProgram(); }
