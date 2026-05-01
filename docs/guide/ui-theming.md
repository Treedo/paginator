# Темізація

paginatorika UI використовує CSS-змінні. Жодних runtime-стилів, жодного CSS-in-JS.

## Light / Dark

```tsx
<DataGrid theme="dark" /* ... */ />
```

Або глобально:

```html
<body data-theme="dark">
  <DataGrid /* ... */ />
</body>
```

## Кастомізація

Перепиши змінні у власному CSS:

```css
:root {
  --ptk-color-bg: #fff;
  --ptk-color-fg: #1a1a1a;
  --ptk-color-border: #e5e7eb;
  --ptk-color-header-bg: #f9fafb;
  --ptk-color-row-hover: #f3f4f6;
  --ptk-color-accent: #2563eb;
  --ptk-color-error: #dc2626;
  --ptk-radius: 6px;
  --ptk-font-family: ui-sans-serif, system-ui, sans-serif;
  --ptk-font-size: 13px;
}

[data-theme='dark'] {
  --ptk-color-bg: #0a0a0a;
  --ptk-color-fg: #fafafa;
  --ptk-color-border: #27272a;
  --ptk-color-header-bg: #18181b;
  --ptk-color-row-hover: #1f1f23;
  --ptk-color-accent: #60a5fa;
}
```

## Класи для override

| Клас | Елемент |
|---|---|
| `.ptk-grid` | корінь |
| `.ptk-grid__header` | sticky шапка |
| `.ptk-grid__filter-row` | рядок інлайн-фільтрів |
| `.ptk-grid__body` | scroll-container |
| `.ptk-grid__row` | рядок |
| `.ptk-grid__cell` | клітинка |
| `.ptk-grid__live-banner` | banner «↑ N» |
| `.ptk-grid__skeleton` | skeleton-рядок |
| `.ptk-grid__empty` / `.ptk-grid__error` | states |
