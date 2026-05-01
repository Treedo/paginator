/**
 * Маленький fluent SQL-builder з параметризацією `$1..$N`.
 *
 * Ми НЕ використовуємо повноцінний Kysely query builder — для нашого випадку
 * (один well-defined шаблон + динамічні фрагменти WHERE/ORDER BY) власний
 * builder простіший, безпечніший і тестується на 100%.
 *
 * Будь-який сирий SQL-фрагмент (`raw`, ідентифікатори в `expr`) має бути
 * попередньо валідований у `identifier.ts`.
 */

export type SqlValue = unknown;

/** Готовий до виконання запит: текст із `$1..$N` + параметри. */
export interface CompiledSql {
  text: string;
  parameters: SqlValue[];
}

/** Композиційний фрагмент. */
export class SqlFragment {
  /** Сегменти SQL-тексту, між якими підставляються параметри. */
  readonly segments: string[];
  /** Параметри (по одному між сусідніми сегментами). `segments.length === values.length + 1`. */
  readonly values: SqlValue[];

  constructor(segments: string[], values: SqlValue[]) {
    if (segments.length !== values.length + 1) {
      throw new Error(`SqlFragment: segments(${segments.length}) != values(${values.length})+1`);
    }
    this.segments = segments;
    this.values = values;
  }
}

/**
 * Tagged template для побудови фрагментів.
 *
 * - Якщо інтерполяція — інший `SqlFragment`, він склеюється inline.
 * - Якщо інтерполяція — `RawSql` (помічений сирий), вставляється як текст.
 * - Інакше значення стає параметром (`$N`).
 *
 * @example
 *   sql`WHERE ${col} = ${value}`
 */
export function sql(strings: TemplateStringsArray, ...values: unknown[]): SqlFragment {
  const segments: string[] = [strings[0] ?? ''];
  const params: SqlValue[] = [];

  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    const next = strings[i + 1] ?? '';

    if (v instanceof SqlFragment) {
      // склеїти: останній segment + перший із вкладеного, потім решта
      const last = segments[segments.length - 1] ?? '';
      const inner = v.segments;
      const innerVals = v.values;

      segments[segments.length - 1] = last + (inner[0] ?? '');
      for (let j = 0; j < innerVals.length; j++) {
        params.push(innerVals[j]);
        segments.push(inner[j + 1] ?? '');
      }
      // приклеїти `next` до останнього сегмента
      segments[segments.length - 1] = (segments[segments.length - 1] ?? '') + next;
    } else if (v instanceof RawSql) {
      const last = segments[segments.length - 1] ?? '';
      segments[segments.length - 1] = last + v.text + next;
    } else {
      params.push(v);
      segments.push(next);
    }
  }

  return new SqlFragment(segments, params);
}

/** Маркер «вставити як сирий текст». Використовуй ТІЛЬКИ з валідованим вмістом. */
export class RawSql {
  constructor(public readonly text: string) {}
}

/** Створити сирий фрагмент. ВИКЛИКАЧ відповідає за безпеку. */
export function raw(text: string): RawSql {
  return new RawSql(text);
}

/** Об'єднати масив фрагментів через `joiner` (теж SQL-сепаратор). */
export function join(parts: readonly SqlFragment[], joiner: string): SqlFragment {
  if (parts.length === 0) return sql``;
  if (parts.length === 1) return parts[0] as SqlFragment;
  let result = parts[0] as SqlFragment;
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i] as SqlFragment;
    result = sql`${result}${raw(joiner)}${part}`;
  }
  return result;
}

/** Скомпілювати фрагмент: підставити `$1..$N` й зібрати масив параметрів. */
export function compile(fragment: SqlFragment): CompiledSql {
  const out: string[] = [];
  for (let i = 0; i < fragment.values.length; i++) {
    out.push(fragment.segments[i] ?? '');
    out.push(`$${i + 1}`);
  }
  out.push(fragment.segments[fragment.segments.length - 1] ?? '');
  return { text: out.join(''), parameters: [...fragment.values] };
}
