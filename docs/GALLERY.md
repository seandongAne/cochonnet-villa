# The Little Gallery

An independent public art collection inside `/little-universe/`, entered from the seventh destination, **The Little Gallery / 一幅一刻**. Once inside, select a frame or use the collection button to open the full-image browser. No note password is requested.

## Data boundary

- Runtime imports only `content/gallery.json`, never the notes document.
- Every work has an opaque SHA-256 identifier, a stable artwork number, copied original and thumbnail paths, dimensions, a UTC timestamp, and a timestamp kind. An optional public `caption` stores the plain note title at acquisition. No note body, slug, source URL, or author/editor link is included.
- Originals are byte-identical copies; their URLs use content hashes rather than note filenames. Thumbnails are up to 720 px wide, retaining the original aspect ratio. The gallery retains older copies when notes are edited, deleted, or regenerated.
- Identical image bytes are one work even if referenced more than once. Different bytes at an existing source path create an additional work. Original source images and notes are not changed by the sync.
- Wall plaques show the captured title and timestamp to all visitors, including through the windows. Unmatched art shows only the timestamp kind and time. The full-image viewer keeps its timestamp-only presentation and stable accessible numbers. Both landscape and older square originals fit without cropping or stretching.

## Automatic publication

The sync hashes the exact WebP bytes referenced by each published note. It takes
a title only when all references to those bytes in the import agree on the same
nonempty single-line text. Ambiguous titles, links and missing titles leave the
caption absent. Only new works receive captions. A later edit, a new reference
to the same bytes or removal of a note cannot relabel an existing work. A redraw
gets its own identifier and captures the title at that time. Historical captions
were verified against the note and image bytes in the Git snapshot that first
added each work to the collection.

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

The [four design studies and standalone comparison](../art/little-universe/glasshouse-study/)
are authoring references outside the public build. Open `preview.html` locally.
The example artwork in the studies is independent of the live weekly draw.
The browser captures below show the week of December 28, 2026 at 1440 × 900.

| View | Design study | Production preview |
| --- | --- | --- |
| Entrance | [PNG](../art/little-universe/glasshouse-study/01-entrance.png) | [Front and right aisle](glasshouse/01-entrance.webp) |
| Opposite corner | [PNG](../art/little-universe/glasshouse-study/02-rear.png) | [Rear and left aisle](glasshouse/02-rear.webp) |
| Elevated | [PNG](../art/little-universe/glasshouse-study/03-plan.png) | [Roof lifted](glasshouse/03-plan.webp) |
| Walkthrough | [PNG](../art/little-universe/glasshouse-study/04-interior.png) | [Inside the right aisle](glasshouse/04-interior.webp) and [wall plaque detail](glasshouse/05-caption.webp) |

- `gallery-plan.js` defines the glazing, entrance, central display, twelve
  outward-facing mounts and collision in metres. The 10 × 18 m hall has a
  7.15 m ridge. The 2.44 × 12 m display island leaves 3 m at both ends and
  3.78 m on each side before trim and furniture. Its frame lips and furniture
  footprints participate in the same movement substeps as the other rooms.
- `GalleryBuilding.jsx` retains one mounted `GalleryWall` and one detailed
  pavilion across entry and exit. The parent carries the planet tilt, surface
  frame, floor offset and uniform scale outdoors. Indoors the same objects
  use the identity transform. The room controller owns the camera and exit
  hit surface. Only interior pictures accept selection. The island occludes
  clicks on the far doorway. Each work owns one thumbnail and one caption
  via `WallPoster`. The viewer opens the original with the same public ID.
- `gallery-pavilion.js` builds a simplified overview and a smaller Villa sky
  version without importing the collection. The overview uses the same plan
  and artwork transforms. The birthday island defers thumbnails until the
  gallery comes around the planet or is focused. The Villa sky never fetches
  them. The focused garden replaces generic visit flowers.
- `gallery-interior.js` and `gallery-vault.js` build the continuous panelled
  island, mitred frames, brass picture lights, iron arches, glazed walls and
  roof. The panes are double-sided with grazing highlights and no depth or
  shadow writes. The 65 mm picture and 40 mm caption offsets in `WallPoster`
  sit just in front of the mat and plate. Square and landscape art fit intact.
- `gallery-furniture.js` and `gallery-garden.js` provide window benches, the
  ceramic pig and swan, planted corners, flower banks and curved steps.
  `gallery-materials.js` batches by finish and disposes its procedural maps.
  Parquet highlights follow the mirrored lamp positions in local space.
  The combined hall, canopy and garden must remain under 160,000 triangles
  and at most 40 static draws, excluding doors, live pictures, sky and UI.
- `GalleryLighting.jsx` scales light ranges and falloff between coordinate
  systems. The 1024-square shadow is cached per scale and invalidated when
  the canopy changes visibility. `GallerySky.jsx` follows the camera with a
  direction-based sky so the same stars appear through the glass.

## Verification

Run the gallery, room and universe gateway tests, then the full suite and
production build. In the production preview, check the exterior from both
sides. Drag horizontally around the building, then down to see the roof lift.
Lower the view to restore it. Record the thumbnail requests, enter through the
door and check the five pictures in order, both ends and the return aisle.
Entry should reuse every mounted thumbnail. Walk past both benches and turn
back to the sculptures and entrance. Check frames and labels at grazing angles, click a wall
painting, page through the original images and press Escape. The first Escape
closes the viewer and restores room input. Check the collection button and
viewer again in portrait. Wheel zoom is limited to 38–78 degrees and never
exits the room. Use the doorway, Step outside or Escape to leave.

## Weekly exhibition

The island shows up to twelve distinct randomly selected works in one circuit.
The sequence starts at the entrance end, follows five frames along the right
side, turns at the rear picture, then returns along the five left frames. The complete collection remains available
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
open-tab updates, wake checks and cleanup. Geometry tests trace nine sightlines per
painting from the two exterior views and check all twelve interior approaches,
frame clearances, image aspect ratios, walk bounds and resource disposal.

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
The weekly twelve-work wall exhibition is independent of this presentation change.

Viewer validation: the full test suite and the production build passed. Desktop
1440 x 900 and narrow 390 x 844 previews showed landscape and square originals,
working next/keyboard/last-item selection, correct timestamps and restored focus
on Escape. Decorative glows are clipped by the full-screen surface; narrow layouts
hide the neighboring pictures and move arrows below the artwork.
