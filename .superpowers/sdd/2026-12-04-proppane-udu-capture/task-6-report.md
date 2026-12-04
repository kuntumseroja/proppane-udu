# Task 6 report

Added `src/ledger.ts` (OutcomeCapture, LedgerStore, createStore, appendCapture, capturedSince) and `tests/ledger.test.ts`. Existing `CaptureEvent` untouched; `message_sent` is stored but ignored in all totals. Tests and typecheck pass.

## Update
`capturedSince` now skips events whose `at` parses to NaN (never counted). Added test; 3 ledger tests pass.
