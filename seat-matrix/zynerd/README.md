# ZyNerd Round 2 Seat Matrix

Browser-side extractor for the ZyNerd seat-matrix page.

## Usage

1. Open the ZyNerd seat-matrix page in desktop Chrome or Edge.
2. Apply the **Round 2** and **MD Radio Diagnosis** filters on the source page.
3. Launch **ZyNerd Round 2 Seat Matrix** from the Zxtract bookmarklet launcher.
4. Click **Choose file & start** and save the suggested JSON file.
5. Trigger the first table-page load (refresh the table or navigate to page 1).
6. Keep the page open while the extractor captures each API response and advances using the visible **Next** pagination control.
7. Wait for **Pagination complete**. The extractor closes the JSON document and reports its validation counts.

## Output

The output is a JSON object containing metadata, a \`records\` array and a \`validation\` object. Original API record objects are preserved without field reduction or transformation.

The expected count is 380 as a validation target. A mismatch is reported; it does not silently truncate or fabricate records.

## Filtering responsibility

**The extractor does not filter records by course or round.** It captures every record in the API response. Apply Round 2 and MD Radio Diagnosis filters on ZyNerd before running it. This avoids dropping records because of variations in course or round labels.

## Technical notes

- Captures JSON responses from XHR and Fetch; it does not call undocumented APIs independently.
- Writes records incrementally to the user-selected file.
- Detects repeated pages and duplicate records.
- Stops hooking network methods after completion or manual finalization.

## Status

Initial implementation. Validate the live response structure and expected 380-record total during the first run. Last code review: 2026-11-30.
