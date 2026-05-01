# Changesets

Цей каталог містить [changesets](https://github.com/changesets/changesets) — описи змін, які формують версії та changelog'и пакетів.

## Як додати changeset

```bash
pnpm changeset
```

Інтерактивно вибери пакети, тип бампу (patch / minor / major) та опиши зміну.

## Реліз

CI на гілці `main` автоматично відкриває «Version Packages» PR. Після його мерджу — публікація в npm.

> Усі публічні пакети `@paginatorika/*` версіонуються синхронно (linked).
