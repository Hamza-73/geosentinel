# GeoSentinel

**Find and outline objects in high-resolution satellite imagery, right in the browser.**

Draw an area on the map, choose an analysis, and GeoSentinel downloads the imagery, runs the AI model in a background worker and draws the results back on the map.

![GeoSentinel demo: object detection around a football field in Washington DC, then segmentation of a plane at Reagan National Airport](docs/demo.gif)

## Features

- **Object detection**: finds and names objects such as planes, ships, vehicles, storage tanks and sports fields. Each one gets a rotated box with its name and confidence.
- **Segmentation**: draw closely around objects (planes, buildings, fields) and get their exact outlines, one shape per object.
- **Live progress and cancel**: analyses run in the background with a progress bar. One analysis runs at a time, and you can cancel it.
- **Results you can keep**: show or hide each result on the map, click an object to see what it is, and download results as **GeoJSON**, **CSV** or a **PNG** map with labels and a legend.
- **Console-style interface**: a full-screen satellite map with a floating tool bar, a side panel and a loading screen that reports real loading progress.

## How it works

```
Browser (Next.js + MapLibre)
   │  POST /api/jobs {kind, polygon}           GET /api/jobs/:id every 1.5 s
   ▼                                                ▲
Next.js API ──── INSERT (status = queued) ───► Postgres "jobs" table (Neon)
                                                    ▲   │
                         UPDATE progress / result ──┘   │ poll every 2 s
                                                        ▼
                         Python worker (ai-service/): claim job → imagery → model → GeoJSON
```

The website and the AI worker never talk to each other directly; the `jobs` table is the queue.

- The worker needs no public address. It only makes outgoing connections, so it can run on any machine.
- Jobs wait safely in the queue while the worker is offline.
- Several workers can run at once: `FOR UPDATE SKIP LOCKED` hands each job to exactly one of them.

### The analysis pipeline (`ai-service/`)

1. **Imagery.** The worker downloads the satellite tiles under the drawn area at zoom 19 (about 12 cm per pixel), plus one ring of neighbouring tiles. It stitches them into one image, so objects on the edge of the area are seen whole.
2. **Detection.**
   - **YOLO26-OBB** (trained on the DOTA aerial dataset) runs on overlapping 1024 px slices using [SAHI](https://github.com/obss/sahi), which keeps small objects such as cars sharp.
   - A second pass at ¼ scale catches large objects (planes, ships) whole and replaces the pieces the full-size pass found of them.
   - A real-world size check removes impossible results, such as a 4 m "plane".
   - Only objects whose centre lies inside the drawn area are kept.
3. **Segmentation.** The drawn area's bounding box is the prompt for **SAM** (Segment Anything; SAM 2.1 Small by default). Every separate region SAM finds becomes its own outline, and tiny specks are dropped.
4. **Output.** Pixel shapes are converted to longitude and latitude, simplified, and saved as a GeoJSON FeatureCollection with a label and a confidence for each object.

Everything runs on CPU; no GPU is needed.

## Tech stack

| Part | Tools |
|---|---|
| Web app | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Map | MapLibre GL (globe view), Terra Draw for drawing and editing areas |
| Imagery | MapTiler `satellite-v2` raster tiles |
| Database | Neon Postgres, Drizzle ORM and migrations |
| AI worker | Python 3.12, PyTorch (CPU), Ultralytics (YOLO26-OBB, SAM), SAHI, Shapely, OpenCV, psycopg |

## Project structure

```
app/                  Next.js page and API routes (/api/jobs, /api/jobs/[id])
components/
  MapWorkspace.tsx    App state: drawn area, jobs, polling, results on the map
  BootScreen.tsx      Loading screen
  map/                Map, tool bar, drawing, result layers
  Sidebar/            Side panel and the result list
lib/                  MapTiler style, area limits, job validation, GeoJSON/CSV/PNG export
db/                   Drizzle schema, connection, migrations
docs/                 README assets
ai-service/
  worker.py           Polls the jobs table and runs jobs
  jobs.py             Claim / progress / complete / fail queries
  pipeline.py         Polygon in → GeoJSON out (detect or segment)
  tiles.py, geo.py    Tile download, stitching, pixel ↔ lng/lat maths
  infer.py            YOLO + SAHI sliced detection
  segment.py          SAM box-prompted segmentation
  scripts/            Command-line checks that save results to output/
  models/             Model weights (not in git)
```

## Running locally

### Prerequisites

- Node.js 20.9 or newer
- Python 3.12
- A [Neon](https://neon.com) Postgres database (the free plan is enough)
- A [MapTiler](https://www.maptiler.com) API key (the free plan works for development)

### 1. Web app

```bash
npm install
cp .env.example .env.local     # fill in the values below
npm run db:migrate             # creates the jobs table
npm run dev                    # http://localhost:3000
```

| Variable (`.env.local`) | Purpose |
|---|---|
| `NEXT_PUBLIC_MAPTILER_KEY` | MapTiler key for the browser. It is public, so restrict it to your domains in the MapTiler dashboard. |
| `DATABASE_URL` | Neon **pooled** connection string (app traffic) |
| `DATABASE_URL_UNPOOLED` | Neon **direct** connection string (migrations) |
| `PG_FORCE_IPV4` | Set to `1` only if database connections time out because of a broken IPv6 route |

### 2. AI worker

```bash
cd ai-service
python3.12 -m venv .venv
source .venv/bin/activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
cp .env.example .env           # MAPTILER_KEY, DATABASE_URL
```

Put the two model files in `ai-service/models/`. Ultralytics can download both by name:

```bash
mkdir -p models && cd models
python -c "from ultralytics import YOLO, SAM; YOLO('yolo26s-obb.pt'); SAM('sam2.1_s.pt')"
cd ..
```

Start the worker, keeping `npm run dev` running in another terminal:

```bash
python worker.py          # runs until stopped
python worker.py --once   # handles at most one job, then exits
```

Open the app, click **Draw area**, outline a place on the map (right-click to finish), switch on **Object detection** or **Segmentation**, and press **Run analysis**.

#### Testing the pipeline without the web app

```bash
python -m scripts.check_analysis detect                    # built-in test area
python -m scripts.check_analysis segment --polygon area.geojson
```

Results are saved to `ai-service/output/` as GeoJSON and as a PNG preview.

#### Worker settings

All settings are optional environment variables, with defaults in `ai-service/config.py`:

| Variable | Default | Meaning |
|---|---|---|
| `DETECT_ZOOM` / `SEGMENT_ZOOM` | `19` | Tile zoom level (19 ≈ 12 cm/px) |
| `DETECT_MODEL_PATH` | `models/yolo26s-obb.pt` | Detection model |
| `SAM_MODEL_PATH` | `models/sam2.1_s.pt` | Segmentation model (SAM 3 also works, but is much slower on CPU) |
| `YOLO_CONF` | `0.25` | Minimum detection confidence |
| `SAHI_SLICE_SIZE` / `SAHI_OVERLAP` | `1024` / `0.2` | Slice size and overlap |
| `COARSE_SCALE` | `0.25` | Scale of the large-object pass (`0` turns it off) |
| `CONTEXT_TILES` | `1` | Rings of neighbouring tiles added around the area |
| `MAX_TILES` | `450` | Maximum tiles per job |
| `TILE_CACHE_DIR` | empty | Local tile cache folder (empty turns it off) |

Area limits per analysis are in `lib/limits.ts`: 1 km² for detection and 0.05 km² for segmentation.

## Deployment

- **Web app:** Vercel or any Node host. Set the same variables as in `.env.local`, without `PG_FORCE_IPV4`.
- **Worker:** any always-on Linux machine with about 4 GB of RAM, such as an Oracle Cloud Always Free Ampere VM.
  1. Clone the repo and install as above.
  2. Copy over the models and `.env`.
  3. Run `worker.py` as a systemd service with `Restart=always`.

## Limitations

- **Segmentation** works best on a tight area around a few clear objects. In a large area with many objects, SAM may outline the surface they sit on, such as a road or an apron. Segmented shapes are labelled "object", because SAM finds shapes but doesn't recognise them.
- **Detection** only knows the 15 DOTA classes (plane, ship, storage tank, small and large vehicle, helicopter, bridge, harbour, sports fields and so on), and it can occasionally mislabel small objects.
- If the worker is stopped partway through a job, that job stays "running"; it isn't put back in the queue yet.

## Licences and data

- **Imagery:** © MapTiler © OpenStreetMap contributors. Check MapTiler's terms before any commercial use of results extracted from their imagery.
- **YOLO26** (Ultralytics): AGPL-3.0. Closed-source commercial use needs an Ultralytics Enterprise licence.
- **SAM 2.1** (Meta): Apache-2.0.
