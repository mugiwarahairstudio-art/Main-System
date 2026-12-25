# POS notes
Paths: `src/app/pos`, `src/features/pos`. No npm packages added, no schema changes. Built on scaffold.tar.gz of 25 Dec 04:39 UTC.
- Routes: /pos (register), /pos/sales?date=YYYY-MM-DD, /pos/drawer, /pos/receipt/[id].
- Uses getSettings(): taxRatePct, taxLabel, receiptHeader, receiptFooter. Uses SITE.name from src/content/site.ts.
- An open cash drawer (shift) is needed to take any payment. Refunds need role owner or manager.
- A refund sets sales.status = refunded and adds negative payment rows with the current shiftId.
- Cash rows keep the amount handed over in payments.reference as "Cash received 400000" (used for change on reprints).
- Open checks take a receipt number when saved, so cancelled (void) checks keep theirs.
- Paying a booking's check sets the booking to completed. Imported sales without payment rows can't be refunded.
- /admin can link to a sale's receipt at /pos/receipt/<saleId>; it shows only for the location currently chosen in the POS.
