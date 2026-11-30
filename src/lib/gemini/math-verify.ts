import { evaluate, parse, simplify } from "mathjs";

export interface MathCheckResult {
  isNumericOrAlgebraic: boolean;
  matches: boolean;
  expectedNormalized?: string;
  studentNormalized?: string;
}

function extractTargetExpr(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // Reject prose-heavy Big-O or multi-word sentences that aren't equations/numbers
  if (/\bO\([^)]+\)/i.test(cleaned) || /\bTheta\b|\bOmega\b/i.test(cleaned)) {
    return null;
  }

  // If equation "lhs = rhs", take the RHS (e.g. "dist[D] = 6" -> "6", "x = 2 + 3" -> "2 + 3")
  const eqIdx = cleaned.lastIndexOf("=");
  const candidate = eqIdx !== -1 ? cleaned.slice(eqIdx + 1).trim() : cleaned;

  if (!candidate) return null;

  // Replace common unicode math symbols
  const normalized = candidate
    .replace(/−/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/\s+/g, " ")
    .trim();

  // Must look numeric or algebraic (contain digits or single-letter math vars/operators, not long prose)
  const words = normalized.match(/[a-zA-Z_]{2,}/g) ?? [];
  const allowedFuncs = new Set(["pi", "sqrt", "sin", "cos", "tan", "log", "ln", "exp", "abs"]);
  if (words.some((w) => !allowedFuncs.has(w.toLowerCase()))) {
    return null;
  }

  return normalized;
}

function collectVariables(expr: string): string[] {
  try {
    const node = parse(expr);
    const vars = new Set<string>();
    const reserved = new Set([
      "pi",
      "e",
      "i",
      "sqrt",
      "sin",
      "cos",
      "tan",
      "log",
      "ln",
      "exp",
      "abs",
    ]);
    node.traverse((n) => {
      if (n.type === "SymbolNode" && "name" in n) {
        const name = String(n.name);
        if (!reserved.has(name)) vars.add(name);
      }
    });
    return [...vars];
  } catch {
    return [];
  }
}

/**
 * Checks whether two expressions (expected vs student) are both numeric or
 * algebraic and whether they evaluate to the same value / equivalent expression.
 */
export function verifyMathEquivalence(expectedRaw: string, studentRaw: string): MathCheckResult {
  const expectedExpr = extractTargetExpr(expectedRaw);
  const studentExpr = extractTargetExpr(studentRaw);
  if (!expectedExpr || !studentExpr) {
    return { isNumericOrAlgebraic: false, matches: false };
  }

  try {
    const expectedVars = collectVariables(expectedExpr);
    const studentVars = collectVariables(studentExpr);

    if (expectedVars.length === 0 && studentVars.length === 0) {
      const expVal = evaluate(expectedExpr);
      const stuVal = evaluate(studentExpr);
      if (typeof expVal !== "number" || typeof stuVal !== "number") {
        return { isNumericOrAlgebraic: false, matches: false };
      }
      if (!Number.isFinite(expVal) || !Number.isFinite(stuVal)) {
        return { isNumericOrAlgebraic: false, matches: false };
      }
      const matches = Math.abs(expVal - stuVal) <= 1e-4;
      return {
        isNumericOrAlgebraic: true,
        matches,
        expectedNormalized: String(Math.round(expVal * 10000) / 10000),
        studentNormalized: String(Math.round(stuVal * 10000) / 10000),
      };
    }

    // Algebraic check via symbolic simplification + multi-point numeric sampling
    const allVars = Array.from(new Set([...expectedVars, ...studentVars]));
    const diffSimp = simplify(`(${expectedExpr}) - (${studentExpr})`).toString();
    if (diffSimp === "0") {
      return {
        isNumericOrAlgebraic: true,
        matches: true,
        expectedNormalized: simplify(expectedExpr).toString(),
        studentNormalized: simplify(studentExpr).toString(),
      };
    }

    const testPoints = [2, 3, 5];
    let allEqual = true;
    for (const pt of testPoints) {
      const scope: Record<string, number> = {};
      allVars.forEach((v, idx) => {
        scope[v] = pt + idx;
      });
      const v1 = evaluate(expectedExpr, scope);
      const v2 = evaluate(studentExpr, scope);
      if (typeof v1 !== "number" || typeof v2 !== "number" || Math.abs(v1 - v2) > 1e-4) {
        allEqual = false;
        break;
      }
    }

    return {
      isNumericOrAlgebraic: true,
      matches: allEqual,
      expectedNormalized: simplify(expectedExpr).toString(),
      studentNormalized: simplify(studentExpr).toString(),
    };
  } catch {
    return { isNumericOrAlgebraic: false, matches: false };
  }
}
