# Music bingo customer PDF exports

Development branch: `feature/efficient-music-pdfs`. These changes have not been
deployed to the live application.

## Using the controls

Load or generate a game, choose its brand and paper size, then select the required
quantities under **Customer PDF exports**. AOB initially selects 50, 100, 200 and
300; AOP initially selects 100, with 200 and 300 available separately. No other
quantity is generated. Custom quantities, including 400, still work through the
existing card generator and individual downloads/print buttons.

**Download selected customer files** produces one ZIP in the browser's normal
download location. No print dialog or folder picker is used. Browser preferences
that ask where to save downloads still apply; unattended automation should use
its normal configured download directory.

**Export production folders** retains the game/quantity directory structure and
requires the existing Chrome/Edge folder picker. Existing files are never
intentionally replaced: a same-named file is reported and left untouched. Use a
new destination or download the completed PDF instead. Avoid concurrent writers
to the same destination folder.

The three direct PDF buttons download the current generated card set, not every
selected production quantity. Existing **Print full size cards**, **Print 2-up
cards** and **Print instructions** still use the browser print dialog.

The ZIP is named `<game>-<brand>-customer-files.zip`. Only selected folders appear:

```text
100 Cards/
  <Game> Bingo Cards.pdf
  <Game> Bingo Cards 2 to a page.pdf
  START HERE - How to play & playlist links.pdf
export-manifest.json
```

Folder export adds the existing enclosing `<Game>/` folder. Individual card PDF
filenames retain their existing slug-based names. The START HERE filename is
shared by individual and production downloads.

## Rendering and recovery

The new renderer measures a single page using the existing print CSS and card
text-fitting functions. Text, rules, boxes and hyperlink annotations are written
directly to jsPDF. Artwork is decoded once, capped at 2400 pixels on its longest
edge (approximately 300 dpi across an eight-inch header), and reused by image
alias throughout a document. SVG free-square artwork is rasterized once, not on
every page. AOB's Alegreya Sans weights are served locally and embedded once per
PDF; standard PDF Helvetica/Times approximate the platform sans/serif fallbacks.
This is a close visual match, not a promise of pixel-identical font rendering.

The raster export helper remains for PNG workflows and comparison tests; the new
customer-file and direct-PDF controls do not call it. No Spotify API is used.

Cards are generated once per selected quantity and shared, in the same order,
by both layouts. An existing generated set of the same quantity is copied and
reused. The existing generator is unchanged. Counts and exact board uniqueness
are checked before rendering. The open editor and cloud settings are not saved
or modified by an export.

Each PDF has page progress and its own result. Failed PDFs can be retried without
rendering successful ones or reshuffling cards. Ready PDFs remain downloadable;
**Download completed PDFs ZIP** repackages them without rendering again. A partial
ZIP includes only successful PDFs and an explicit manifest of failures. Files
over 20,000,000 bytes are marked failed and excluded. Asset loading has a timeout.

Retry state and generated PDFs are held in this tab's memory. Keep the tab and
computer awake. Reloading or closing it loses those results; changing the game
requires a new batch before retrying a failed render. Cached successful PDFs
keep their original filenames even if the editor is changed afterwards.

## Automation contract

After loading a game and allowing its assets to load:

```js
const result = await window.musicProduction.start({
  quantities: [50, 100],
  destination: "zip"
});
// result.phase: complete, partial, or failed; result.busy is false.
// Input/packaging failures reject the promise and publish a failed state.
```

Optional `types` are `full`, `twoUp`, and `instructions`. `destination: "memory"`
generates without downloading, for tests or automation-managed packaging.
`destination: "folder"` invokes the user-facing picker and is not unattended.

- `getState()` returns phase, busy flag, error, task status, quantity, document
  type, pages completed/total, byte size and elapsed rendering time.
- `retry("100-twoUp")` retries only that document with the same cached cards.
- `downloadReadyZip()` downloads successful cached results again.
- `individual("cards-full" | "cards-two-up" | "extras")` downloads one current-set
  document; individual page progress is in `getState().individual`.
- `getTasks()` exposes generated Blob results; `getCards(quantity)` exposes the
  batch's ordered cards for verification. Treat both as read-only.
- `#productionExports[data-export-state]` and each result's `data-task-state`
  expose machine-readable UI states. `music-export-state` events carry the same
  serializable state as `getState()`.

## Verification

See `qa/music-pdf-results.md` for measurements. The private test fixture and
generated results are ignored by Git. Supabase, publishing and Etsy integrations
were not changed. The saved Modern Praise & Worship record was read back and
confirmed unchanged.
