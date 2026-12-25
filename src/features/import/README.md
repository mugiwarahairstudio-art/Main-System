# Import from the old POS

Screen: `/admin/import`, owner only. Paths: `src/app/admin/import`, `src/features/import`.

- npm packages to add: `papaparse`, `read-excel-file` (pin `9.3.32`, the version tested) `@e965/xlsx` (pin `0.20.3`, for .xls) and dev `@types/papaparse`.
- The studio's current POS is majoo. Its guides name the menus and form fields but not the exact export columns, so check
  the headings in `fields.ts` against the first real export.
- `fields.ts` lists what can be imported and the column headings that are recognised. Add the real POS's headings there.
- `plan.ts` decides what each row does. Preview and import share it, so they always agree.
- Past sales get receipt numbers starting `OLD-`, so they never clash with new ones. They belong to no shift.
- Refunded sales get one positive and one negative payment. Paid sales with a negative total are reported, not saved.
- Tests, with made-up data: `npx tsx --conditions=react-server --test src/features/import/import.test.ts`
