# ZyNerd Round 2 MD Radio Diagnosis Seat Matrix

Browser-side extractor for the ZyNerd seat-matrix page.

## Usage

1. Open the ZyNerd seat-matrix page in desktop Chrome or Edge.
2. Select **Round 2** and **MD Radio Diagnosis** in the source page filters, if those filters are available.
3. Launch **ZyNerd R2 Radio Diagnosis Seat Matrix** from the Zxtract bookmarklet launcher.
4. Click **Choose file & start** and save the suggested JSON file.
5. Trigger the first table-page load (refresh the table or navigate to page 1).
6. Keep the page open while the extractor captures each API response and advances using the visible **Next** pagination control.
7. Wait for **Pagination complete**. The extractor closes the JSON document and reports its validation counts.

## Output

The output is a JSON object containing:

- \`metadata\`: source, dataset, round, academic year, extraction timestamp and method.
- \`records\`: the original ZyNerd API record objects, without field reduction or transformation.
- \`validation\`: page count, saved count, duplicate count, rejected rows, errors and the 380-record count check.

The expected count is set to 380 as a validation target. A mismatch is reported; it does not silently truncate or fabricate records.

## Round validation

The extractor filters for course names containing **Radio Diagnosis**. If individual records expose a round/phase field, only records identifying Round 2 are retained. If no round field is present, the extractor relies on the user having selected Round 2 in the source page and records that limitation in the output validation block.

Do not use the output if the source page was not filtered to Round 2, if pagination did not complete, or if the final count is unexpected. Inspect the validation block before replacing the existing seat-matrix data.

## Technical notes

- Captures JSON responses from XHR and Fetch; it does not call undocumented APIs independently.
- Retains original record fields so downstream matching can use institute IDs, course, quota, category and all seat-matrix attributes.
- Writes records incrementally to the user-selected file.
- Detects repeated pages and duplicate records.
- Stops hooking network methods after completion or manual finalization.

## Status

Initial implementation. The live ZyNerd seat-matrix endpoint and response shape must be validated during the first run. Last code review: 2026-11-30.
