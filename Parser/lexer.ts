// PalmyLang lexer — Python-style indentation (INDENT / DEDENT / NEWLINE).
export type TokenType = "NUMBER" | "STRING" | "FSTRING" | "NAME" | "OP" | "NEWLINE" | "INDENT" | "DEDENT" | "EOF";
export interface Token { type: TokenType; value: string; line: number; }

export class PalmyError extends Error {
  line?: number;
  constructor(message: string, line?: number) {
    super(line ? `Line ${line}: ${message}` : message);
    this.name = "PalmyError";
    this.line = line;
  }
}

const OPS = ["**=", "//=", "**", "//", "==", "!=", "<=", ">=", "+=", "-=", "*=", "/=", "%=", "->",
  "+", "-", "*", "/", "%", "=", "<", ">", "(", ")", "[", "]", "{", "}", ",", ":", ".", "@", ";"];

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  const indents: number[] = [0];
  let i = 0, line = 1, bracketDepth = 0, atLineStart = true;
  const push = (type: TokenType, value: string) => tokens.push({ type, value, line });

  while (i < source.length) {
    if (atLineStart && bracketDepth === 0) {
      // Measure indentation; skip blank / comment-only lines entirely.
      let j = i, width = 0;
      while (j < source.length && (source[j] === " " || source[j] === "\t")) { width += source[j] === "\t" ? 4 : 1; j++; }
      if (j >= source.length || source[j] === "\n" || source[j] === "\r" || source[j] === "#") {
        while (j < source.length && source[j] !== "\n") j++;
        if (j < source.length) { j++; line++; }
        i = j; continue;
      }
      const top = indents[indents.length - 1];
      if (width > top) { indents.push(width); push("INDENT", ""); }
      else if (width < top) {
        while (indents.length > 1 && indents[indents.length - 1] > width) { indents.pop(); push("DEDENT", ""); }
        if (indents[indents.length - 1] !== width) throw new PalmyError("Indentation does not match any outer level", line);
      }
      i = j; atLineStart = false; continue;
    }

    const ch = source[i];
    if (ch === "\n") {
      line++; i++; atLineStart = true;
      if (bracketDepth === 0 && tokens.length && tokens[tokens.length - 1].type !== "NEWLINE"
        && tokens[tokens.length - 1].type !== "INDENT") push("NEWLINE", "\\n");
      continue;
    }
    if (ch === " " || ch === "\t" || ch === "\r") { i++; continue; }
    if (ch === "#") { while (i < source.length && source[i] !== "\n") i++; continue; }
    atLineStart = false;

    // Strings, including f-strings: f"Hello {name}"
    const isF = (ch === "f" || ch === "F") && (source[i + 1] === '"' || source[i + 1] === "'");
    if (ch === '"' || ch === "'" || isF) {
      const quote = isF ? source[i + 1] : ch;
      const triple = source.startsWith(quote.repeat(3), isF ? i + 1 : i);
      let j = (isF ? i + 1 : i) + (triple ? 3 : 1);
      let out = "";
      while (j < source.length) {
        if (triple && source.startsWith(quote.repeat(3), j)) { j += 3; break; }
        if (!triple && source[j] === quote) { j++; break; }
        if (!triple && source[j] === "\n") throw new PalmyError("Unterminated string", line);
        if (source[j] === "\\" && j + 1 < source.length) {
          const esc = source[j + 1];
          out += esc === "n" ? "\n" : esc === "t" ? "\t" : esc === "r" ? "\r" : esc;
          j += 2; continue;
        }
        if (source[j] === "\n") line++;
        out += source[j++];
      }
      push(isF ? "FSTRING" : "STRING", out);
      i = j; continue;
    }

    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(source[i + 1] ?? ""))) {
      let j = i;
      while (j < source.length && /[0-9_.eE+-]/.test(source[j])) {
        if ((source[j] === "+" || source[j] === "-") && !/[eE]/.test(source[j - 1])) break;
        if (source[j] === "." && source[j + 1] === ".") break;
        j++;
      }
      push("NUMBER", source.slice(i, j).replace(/_/g, ""));
      i = j; continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < source.length && /[A-Za-z0-9_]/.test(source[j])) j++;
      push("NAME", source.slice(i, j));
      i = j; continue;
    }

    const op = OPS.find((o) => source.startsWith(o, i));
    if (!op) throw new PalmyError(`Unexpected character '${ch}'`, line);
    if ("([{".includes(op)) bracketDepth++;
    if (")]}".includes(op)) bracketDepth = Math.max(0, bracketDepth - 1);
    push("OP", op);
    i += op.length;
  }

  if (tokens.length && tokens[tokens.length - 1].type !== "NEWLINE") push("NEWLINE", "\\n");
  while (indents.length > 1) { indents.pop(); push("DEDENT", ""); }
  push("EOF", "");
  return tokens;
}
