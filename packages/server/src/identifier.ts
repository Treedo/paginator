/**
 * Валідація SQL-ідентифікаторів та виразів.
 *
 * Безпека: користувач реєструє `expr` для кожної колонки. Цей `expr`
 * вставляється сирим у згенерований SQL, тому ми мусимо переконатися, що
 * у ньому немає `;`, коментарів або балансу дужок.
 *
 * Колонки звертаємось виключно по їх логічній назві (ключ у `columns`),
 * яка валідуватись як простий ідентифікатор.
 */

const NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const TYPE_RE = /^[a-zA-Z][a-zA-Z0-9_ ]*$/;

export class IdentifierError extends Error {
  override readonly name = 'IdentifierError';
}

/** Перевірка простого імені (ключ колонки, qid, channel suffix). */
export function assertSimpleName(name: string, kind: string): void {
  if (typeof name !== 'string' || !NAME_RE.test(name)) {
    throw new IdentifierError(`${kind} "${name}" is not a valid identifier`);
  }
  if (name.length > 63) {
    throw new IdentifierError(`${kind} "${name}" exceeds 63 chars`);
  }
}

/** Дозволити dotted: `o.created_at`. Кожен сегмент — простий name. */
export function assertColumnExpr(expr: string): void {
  if (typeof expr !== 'string' || expr.length === 0 || expr.length > 512) {
    throw new IdentifierError('column expr must be a non-empty string ≤512 chars');
  }
  if (/;|--|\/\*|\*\//.test(expr)) {
    throw new IdentifierError(`column expr contains forbidden SQL chars: ${expr}`);
  }
  // Грубий баланс дужок.
  let depth = 0;
  for (const ch of expr) {
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth < 0) throw new IdentifierError(`unbalanced parentheses: ${expr}`);
    }
  }
  if (depth !== 0) throw new IdentifierError(`unbalanced parentheses: ${expr}`);
}

/** Перевірка PG-типу (тільки [a-zA-Z_ ] + опційний `(precision)` ми тут не дозволяємо). */
export function assertSqlType(type: string): void {
  if (typeof type !== 'string' || !TYPE_RE.test(type) || type.length > 64) {
    throw new IdentifierError(`invalid SQL type: ${type}`);
  }
}

/** Перевірка qid (alphanumeric з крапками: `orders.full`). */
export function assertQid(qid: string): void {
  if (typeof qid !== 'string' || qid.length === 0 || qid.length > 128) {
    throw new IdentifierError('qid must be 1..128 chars');
  }
  if (!/^[a-zA-Z][a-zA-Z0-9_.]*$/.test(qid)) {
    throw new IdentifierError(`qid "${qid}" must match /^[a-zA-Z][a-zA-Z0-9_.]*$/`);
  }
}

/** Лапки навколо ідентифікатора (PostgreSQL). Ідентифікатор має пройти `assertSimpleName`. */
export function quoteIdent(name: string): string {
  assertSimpleName(name, 'identifier');
  return `"${name}"`;
}
