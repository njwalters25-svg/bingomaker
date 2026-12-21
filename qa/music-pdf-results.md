# Music PDF export verification

Branch: `feature/efficient-music-pdfs` (development only, not deployed).
Fixture: saved **Modern Praise & Worship**, 75 songs, both saved brand editions.
All fixture access to Supabase was read-only. A final GET confirmed identical
saved data and `updated_at`. No existing customer files were overwritten.

## Production results

One local browser run; times vary with device/load. Bytes are decimal, not MiB.
Rendering times below exclude ZIP packaging and browser download completion.
The complete AOB batch took 20.736 seconds; AOP took 4.210 seconds, including
generation and local QA result capture. Total: 15 PDFs, 1,155 pages.

| Brand | Cards | Document | Pages | Bytes | Render seconds |
| --- | ---: | --- | ---: | ---: | ---: |
| AOB | 50 | Full-size | 50 | 1,965,794 | 0.602 |
| AOB | 50 | 2-up | 25 | 1,954,996 | 0.905 |
| AOB | 50 | Instructions/extras | 6 | 4,649,372 | 0.559 |
| AOB | 100 | Full-size | 100 | 2,350,571 | 1.320 |
| AOB | 100 | 2-up | 50 | 2,329,541 | 1.266 |
| AOB | 100 | Instructions/extras | 6 | 4,649,368 | 0.883 |
| AOB | 200 | Full-size | 200 | 3,120,398 | 2.266 |
| AOB | 200 | 2-up | 100 | 3,078,718 | 2.105 |
| AOB | 200 | Instructions/extras | 6 | 4,649,367 | 0.867 |
| AOB | 300 | Full-size | 300 | 3,891,066 | 3.306 |
| AOB | 300 | 2-up | 150 | 3,827,334 | 3.372 |
| AOB | 300 | Instructions/extras | 6 | 4,649,367 | 0.889 |
| AOP | 100 | Full-size | 100 | 2,689,437 | 1.476 |
| AOP | 100 | 2-up | 50 | 2,668,693 | 1.382 |
| AOP | 100 | Instructions/extras | 6 | 2,352,685 | 0.754 |

Every file is below 20,000,000 bytes. The largest is about 4.65 MB. Repeated
headers/free-square artwork use two shared image objects in a card document,
rather than one page-sized image per page.

## Before/after benchmark

Same game, ten-card sample, existing production raster settings (0.8 scale,
JPEG quality 0.58). Each 2-up document has five pages. Extras have six pages.

| Brand | Document | Old seconds / bytes | Vector seconds / bytes |
| --- | --- | ---: | ---: |
| AOB | Full-size | 1.545 / 922,145 | 0.345 / 1,658,828 |
| AOB | 2-up | 0.810 / 537,779 | 0.232 / 1,656,890 |
| AOB | Extras | 0.996 / 413,350 | 0.592 / 4,649,438 |
| AOP | Full-size | 1.566 / 847,939 | 0.291 / 1,997,723 |
| AOP | 2-up | 0.832 / 494,946 | 0.259 / 1,995,800 |
| AOP | Extras | 0.941 / 414,441 | 0.336 / 2,352,889 |

Small vector documents can be larger because they retain sharper shared artwork
and embedded fonts instead of very low-resolution JPEG pages. Growth per added
card is much smaller. The legacy full 300-card benchmark stalled and was stopped;
there is no completed old 300-card timing or size to report. Do not extrapolate
the sample timings into a claimed completed full-batch benchmark.

## Checks completed

- All 55 Node tests pass, including the existing browser print regression.
- All requested card counts and page counts checked in the actual PDFs.
- Every card contains 24 different valid songs and one free square; every board
  within each set is unique. Extracted text matches every card in order in both
  layouts, not merely the first/last pages.
- Master song list contains all 75 songs. Marker pages contain 42 and 99 markers.
- ZXing decoded every first-page QR from rendered PDFs to that edition's exact
  playlist/short-clips URL and AOB's bonus URL. Native link annotations checked,
  including the AOB thank-you bonus link. All three AOB QR codes remain on page 1.
- Browser-print comparison PDFs generated for both brands, both card layouts
  and extras; visual samples inspected. No page clipping was observed. The local
  AOB fonts and brand layouts are retained; standard PDF sans/serif fallbacks
  are close approximations of platform fonts, not pixel-identical glyphs.
- Injected single-PDF failure retained other documents; retry rendered only the
  failed PDF with the same card array. Partial/complete ZIP contents verified.
- Folder API tests confirmed no writes to existing filenames and a successful
  write to a new filename. This used an in-page test directory double, not an
  OS folder picker or existing customer directory.
- All-document failure, invalid input, oversize PDFs and concurrent-session
  protection checked. States/events are exposed for automation.
- A real AOP 100-card ZIP was downloaded through the UI to Downloads and opened
  independently: all three established filenames and a complete manifest.

## Repeating the checks

`node --test tests/*.test.cjs` runs the suite. The existing browser test needs
Playwright, installed Chrome and `QR_LIBRARY` pointing to a local copy of the
same qrcode-generator 1.4.4 used by the app. Optional `MUSIC_QA_FIXTURE` points to
the saved-game record JSON; `QA_OUTPUT_DIR` selects a new proof output directory.
Do not use a customer production directory for test output.

For the interactive fixture harness, run `node qa/server.cjs` and open
`http://127.0.0.1:4197/?qa=batch` (`smoke`, `benchmark`, or `integration` are other
modes). This QA page disables the Supabase client and uses the private local
`qa/fixtures/modern-praise.json`; it does not save to the cloud. Local QA vendor
copies are jsPDF 2.5.1, html2canvas 1.4.1, jszip 3.10.1 and qrcode-generator 1.4.4,
using filenames listed in `qa/server.cjs`.

`qa/check-music-pdfs.py` independently validates saved PDFs with pypdf,
pypdfium2 and zxing-cpp. JSON measurements, validation details, input fixtures,
vendor test copies and PDFs remain under ignored `qa/` subdirectories, not Git.
