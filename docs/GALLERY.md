# The Little Gallery

An independent public art collection inside `/little-universe/`, entered from the seventh destination, **The Little Gallery / 一幅一刻**. Once inside, select a frame or use the collection button to open the full-image browser. No note password is requested.

## Data boundary

- Runtime imports only `content/gallery.json`, never the notes document.
- Every work has an opaque SHA-256 identifier, a stable artwork number, copied original and thumbnail paths, dimensions, a UTC timestamp, and a timestamp kind. No note title, body, slug, source URL, or author/editor link is exposed in this manifest or gallery UI.
- Originals are byte-identical copies; their URLs use content hashes rather than note filenames. Thumbnails are up to 720 px wide, retaining the original aspect ratio. The gallery retains older copies when notes are edited, deleted, or regenerated.
- Identical image bytes are one work even if referenced more than once. Different bytes at an existing source path create an additional work. Original source images and notes are not changed by the sync.
- Picture labels are artwork numbers. Both landscape and older square originals fit within the frames and viewer without cropping or stretching.

## Automatic publication

`generate-note-art.mjs` records `imageGeneratedAt` and `imageSha256` only after successfully writing generated image bytes, then invokes `syncNoteGallery`. The generation timestamp is accepted only when its digest matches the actual source bytes. The notes editor preserves these stamps through normalization and image adoption.

The existing note-art Actions workflow stages `content/gallery.json` and `public/little-universe/gallery` alongside the generated originals and notes. Its existing stale-main refusal, recovery artifact, and explicit Pages dispatch remain in place. Gallery originals/thumbnails and the public manifest are included in recovery artifacts too. No new service, credential, DNS setting or dependency is required.

For locally supplied or repaired artwork, run:

```powershell
node scripts/sync-note-gallery.mjs
npm test
npm run build
```

Commit the gallery manifest and copied images together. Re-running sync without new image bytes is a no-op. Do not delete gallery works when deleting notes. A future deliberate gallery removal should be handled as a separate author request.

## Timestamp semantics

- `generated` / 生成时间: the successful image-generation timestamp, bound to its SHA-256.
- `archived` / 归档时间: the latest Git commit that changed the source image; used for the 35 initial works because exact generation timestamps were not recorded historically.
- `imported` / 入藏时间: sync time when neither a matching generation stamp nor image history is available.

All stored values are UTC ISO timestamps; the UI displays Toronto local time with the appropriate EST/EDT abbreviation. The collection is newest-first; stable artwork numbers do not change when browsing or adding works.

## Architecture and rendering

The public collection and weekly selection are independent of the building.
The geometry modules run in Node. React owns the moving door, interaction,
lights, artwork textures and viewer.

- `gallery-pavilion.js` supplies the exterior and the door and sign anchors.
  The full and distant versions share the gable, roof lantern, eight arched
  windows and planted terrace. The distant version also appears on the Villa
  sky planet. Keep both variants independent of birthday and gallery data.
  The planters take the place of the generic visit flowers so the steps stay clear.
- `gallery-interior.js` defines a 10 × 12 m room with a 6.6 m ridge. Finished
  plaster surfaces sit at local Z = 0. The wall thickness goes outward and the
  frame profile, picture light and caption project inward. All nine slots share
  a 2.07 m centre line. The frames allow square and landscape works to fit
  without stretching or cropping. Keep the mount and label backing immediately
  behind the live planes at +65 mm and +40 mm in `WallPoster` coordinates.
- `gallery-vault.js` builds the roof, timber ribs, fluted piers, arched windows,
  rose windows and entrance. The unlit glazing receives no shadows and lets
  daylight through. `GalleryLighting.jsx` uses one cached 1024-square sun
  shadow, nine unshadowed picture lights and two entrance sconces. Preserve
  the initial `shadow-needsUpdate` when caching the sun map.
- `gallery-furniture.js` builds the bench, glazed pig and swan, plinths and
  planters. The main room layout supplies their dimensions and the pedestrian
  obstacles. Keep the central two-metre aisle and all nine approaches clear.
- `gallery-materials.js` batches the static interior by finish. The plaster,
  timber and parquet maps are generated in memory and released with the
  owning materials. Keep geometry below 160,000 triangles and at most 40
  static draws. The art planes, UI, lighting and shadow passes are separate.

## Verification

Run the gallery, room and universe gateway tests, then the full suite and
production build. In the production preview, check the exterior from both
sides, enter via the moving door, walk the aisle and look back at the door,
sculptures and bench. Check frames and labels at grazing angles, click a wall
painting, page through the original images and press Escape. The first Escape
closes the viewer and restores room input. Check the collection button and
viewer again in portrait. Wheel zoom is limited to 38–78 degrees and never
exits the room. Use the doorway, Step outside or Escape to leave.

## Weekly exhibition

The walls show up to nine distinct randomly selected works, with three frames on
each of the rear, left and right walls. The complete collection remains available
in the existing full-image browser. There is no wall paging control.

`galleryWeekKey` uses the Monday calendar date in America/Toronto, including DST
and year transitions. `weeklyGalleryWorks` uses that key to seed a deterministic
Fisher-Yates shuffle over canonical artwork IDs. For the same collection, the
selection and hanging order remain identical throughout the week across reloads
and devices. A new Monday draws a new selection; some works may recur in adjacent
weeks. A deployment that adds or removes collection records can change that week's
draw. The algorithm never edits the manifest or original artwork.

`useGalleryWeek` owns the browser clock through the node-pure `watchGalleryWeek`:
minute-boundary checks update an open page, while focus/visibility wake checks
immediately catch a missed week boundary. Update latency while open is at most
about a minute. No server, scheduled deployment, or external automation is needed;
the browser's local clock supplies the current instant. The UI displays the week
start and Toronto timezone. Reduced motion adds no new animation.

`gallery-weekly.test.mjs` covers uniqueness, deterministic order, changed weeks,
short/empty collections, Toronto midnight in summer/winter, year boundaries,
open-tab updates, wake checks and cleanup. Geometry tests cover all nine artwork
approach paths and image aspect ratios.

Weekly-exhibition verification: the full test suite and the production build
passed. The production preview showed the nine-work weekly notice and no wall
paging controls. Clicking selected work 018 opened its loaded 1536 x 1024 original
in the complete 35-work viewer; Escape returned to the same exhibition. No browser
errors were captured. The 2026-10-26 and 2026-11-02 seeds yielded distinct selections.

## Floating artwork viewer

The full-image dialog has a transparent, borderless surface over a dark translucent
backdrop. GallerySpace supplies 84 deterministic stars across three depth layers,
subtle nebula gradients and orbital lines. Two dimmed neighboring thumbnails sit
behind the original using CSS perspective. Mouse-driven parallax is scheduled only
on pointer movement; reduced motion disables parallax and entry animation. No new
WebGL canvas, external assets, dependencies or continuous animation loop is added.

Visible text is limited to the truthful timestamp label and Toronto-local timestamp.
Titles, work numbers, counters and the promotional tagline are omitted. Icon controls
and thumbnail buttons retain accessible names. Existing native-dialog focus handling,
Escape isolation, keyboard arrows, full-collection selection and room pause remain.
The weekly nine-work wall exhibition is independent of this presentation change.

Viewer validation: the full test suite and the production build passed. Desktop
1440 x 900 and narrow 390 x 844 previews showed landscape and square originals,
working next/keyboard/last-item selection, correct timestamps and restored focus
on Escape. Decorative glows are clipped by the full-screen surface; narrow layouts
hide the neighboring pictures and move arrows below the artwork.