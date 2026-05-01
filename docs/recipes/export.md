# Експорт у CSV / XLSX

## Серверний export endpoint

paginatorika дає вам keyset — використайте його для streaming-експорту:

```ts
import { stringify } from 'csv-stringify';

app.post('/api/ptk/export', async (req, res) => {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="orders.csv"`);

  const stringifier = stringify({ header: true });
  stringifier.pipe(res);

  let cursor: string | undefined;
  do {
    const page = await ptk.fetchPage({
      qid: req.body.qid,
      cursor,
      pageSize: 1000,                      // більший pageSize для експорту
      filters: req.body.filters,
      sort: req.body.sort,
      columns: req.body.columns,
    });
    for (const row of page.rows) stringifier.write(row);
    cursor = page.cursors.next;
  } while (cursor);

  stringifier.end();
});
```

## XLSX

Поверни `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` і використай `exceljs.stream`:

```ts
const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res });
const sheet = workbook.addWorksheet('Orders');
// ... те саме while (cursor) — sheet.addRow(row).commit()
await workbook.commit();
```

## На клієнті

```tsx
<button onClick={async () => {
  const r = await fetch('/api/ptk/export', { method: 'POST', body: JSON.stringify(state) });
  const blob = await r.blob();
  saveAs(blob, 'orders.csv');
}}>Export</button>
```
