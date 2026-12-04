# Camera auto-scoring for Dart-Comp

A small out-of-process service that watches a USB camera, works out where each
dart landed, and posts it to the running web app. The app treats it as another
input device: a confident dart is added hands-free for whoever is throwing; a
low-confidence one is offered on the board for a one-tap confirm. The app's
scoring, turn rotation and rankings are untouched.

```
USB cam ──> detect.py ──POST /api/detect──> web app (SSE) ──> current player
```

## Install

```
cd detector
python -m venv .venv && .venv\Scripts\activate   # optional
pip install -r requirements.txt
```

## 1. Calibrate (once, whenever the camera moves)

```
python calibrate.py                 # live camera
python calibrate.py --camera 1      # a different USB index
python calibrate.py --image shot.jpg  # from a still, for testing
```

Click the five prompted points in order — outer edge of 20 (top), 6 (right),
3 (bottom), 11 (left), then the bull centre. Press `s` to save. It prints a
reprojection error in mm; under ~3 mm is good, over 8 mm won't save. Writes
`config.json` (copy `config.example.json` first if you want to pre-set the
camera index or ring sizes).

## 2. Run the detector

```
python detect.py                 # live camera -> POSTs to the app
python detect.py --dry-run       # detect but print instead of POSTing
python detect.py --debug         # show camera + "new since baseline" windows
python detect.py --entry-rule lowest   # if the tip end is mis-picked, try this
python detect.py --frames dir/   # replay a folder of images (offline testing)
```

How it reads a dart: big motion (your arm) arms it; when the scene goes still
again it diffs against the last stable frame, finds the new blob (the dart),
takes the tip, maps it through the homography and scores it. After darts are
pulled it re-baselines (press `b` in `--debug`, or it detects the big change).

## What's here (P0 + P1 + P2)

- `dartscore/geometry.py` — point (board mm) → `{n, m}`. Pure, no deps.
- `dartscore/homography.py` — image pixels → board mm (numpy).
- `dartscore/pipeline.py` — frame-diff → blob → tip → score → confidence.
- `dartscore/config.py`, `camera.py` — settings + camera open with
  auto-exposure / white-balance / focus **locked** (vital for stable
  frame-differencing on a no-IR webcam).
- `calibrate.py` — the click tool above. `detect.py` — the live loop.
- `tests/` — `python -m unittest discover -s tests` (geometry, homography,
  and the detection pipeline on synthetic frames; no camera needed).

### Tuning (P4, against your real feed)

Edit `config.json` `detect` block: `diff_threshold`, `min/max_blob_area`,
`settle_frames`/`settle_threshold` (how still = "landed"), and
`confidence_auto` (how sure before it adds hands-free vs. asks you). Start with
`--debug --dry-run` and watch the mask until single darts show as one clean
streak, then drop `--dry-run`.

## Notes on accuracy

Single front-ish camera + protruding soft-tip darts: reliable on *which
number*, less so on single/double/triple and tight bull calls. That's why the
app gates on confidence and asks you to confirm the uncertain ones rather than
silently miscounting. Adding a 2nd/3rd camera later upgrades this to
triangulation without any change to the web app.
