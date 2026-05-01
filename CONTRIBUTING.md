# Contributing to paginatorika

Дякуємо, що хочеш допомогти! Цей документ — короткий гайд, як швидко стати продуктивним.

## Локальне середовище

Потрібні:
- Node.js `>= 18.18` (див. [.nvmrc](.nvmrc))
- pnpm `>= 9` (`corepack enable && corepack prepare pnpm@latest --activate`)
- Docker (для integration-тестів через `testcontainers`)

```bash
git clone https://github.com/Treedo/paginatorika.git
cd paginatorika
pnpm install
pnpm build
pnpm test
```

## Робочий цикл

```bash
pnpm dev          # watch усіх пакетів через Turbo
pnpm lint         # Biome check
pnpm lint:fix     # auto-fix
pnpm typecheck    # tsc --noEmit у кожному пакеті
pnpm test         # vitest run
```

## Changesets

Будь-яка зміна, яку видно ззовні (нова фіча, fix, breaking change, зміна публічних типів) → один або декілька changeset'ів:

```bash
pnpm changeset
```

Без changeset'у release pipeline нічого не випустить.

## Style

- Форматер та лінтер — Biome (`pnpm lint:fix`).
- TypeScript: `strict: true`, `noUncheckedIndexedAccess: true`.
- Без `any` без явної причини (Biome видасть warning).
- Імпортуй типи з `import type`.

## PR

1. Зроби fork + feature-гілку.
2. Невеликі, сфокусовані PR (один логічний інкремент).
3. Зелений CI — обов'язково.
4. Якщо зміна архітектурна — спочатку PR в [TECHNICAL_PLAN.md](TECHNICAL_PLAN.md).
5. Додай changeset.
