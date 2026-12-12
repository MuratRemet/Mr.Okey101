// Veilige rekenmachine voor scores: + − × ÷, haakjes en negatieve getallen. Geen eval().
// Uitkomst wordt afgerond op een heel getal (punten zijn hele getallen).

export class ExprError extends Error {}

type Tok = { t: "num"; v: number } | { t: "op"; v: "+" | "-" | "*" | "/" } | { t: "(" } | { t: ")" };

function tokenize(src: string): Tok[] {
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, ".").replace(/\s+/g, "");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const v = Number(s.slice(i, j));
      if (!Number.isFinite(v) || s.slice(i, j).split(".").length > 2) throw new ExprError("number");
      out.push({ t: "num", v });
      i = j;
    } else if ("+-*/".includes(c)) {
      out.push({ t: "op", v: c as "+" });
      i++;
    } else if (c === "(" || c === ")") {
      out.push({ t: c });
      i++;
    } else throw new ExprError("char");
  }
  return out;
}

/** Recursieve afdaling: expr = term (('+'|'-') term)*, term = factor (('*'|'/') factor)*, factor = ('-'|'+') factor | num | '(' expr ')' */
export function evaluate(src: string): number {
  const toks = tokenize(src);
  if (!toks.length) throw new ExprError("empty");
  if (toks.length > 200) throw new ExprError("long");
  let p = 0;
  let depth = 0;
  const peek = () => toks[p];
  const factor = (): number => {
    const k = peek();
    if (!k) throw new ExprError("end");
    if (k.t === "op" && (k.v === "-" || k.v === "+")) {
      p++;
      const v = factor();
      return k.v === "-" ? -v : v;
    }
    if (k.t === "num") {
      p++;
      return k.v;
    }
    if (k.t === "(") {
      p++;
      if (++depth > 20) throw new ExprError("deep");
      const v = expr();
      if (peek()?.t !== ")") throw new ExprError("paren");
      p++;
      depth--;
      return v;
    }
    throw new ExprError("syntax");
  };
  const term = (): number => {
    let v = factor();
    for (let k = peek(); k?.t === "op" && (k.v === "*" || k.v === "/"); k = peek()) {
      p++;
      const r = factor();
      if (k.v === "/") {
        if (r === 0) throw new ExprError("div0");
        v /= r;
      } else v *= r;
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    for (let k = peek(); k?.t === "op" && (k.v === "+" || k.v === "-"); k = peek()) {
      p++;
      const r = term();
      v = k.v === "+" ? v + r : v - r;
    }
    return v;
  };
  const v = expr();
  if (p !== toks.length) throw new ExprError("syntax");
  if (!Number.isFinite(v) || Math.abs(v) > 1_000_000) throw new ExprError("range");
  return Math.round(v);
}

/** Probeert te rekenen; geeft null bij ongeldige invoer (voor een live voorbeeld tijdens het typen). */
export function tryEvaluate(src: string): number | null {
  try {
    return evaluate(src);
  } catch {
    return null;
  }
}
