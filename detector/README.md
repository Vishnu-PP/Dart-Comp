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
python detect.py          # (arrives in P2 -- live capture + detection)
```

## What's here now (P0 + P1)

- `dartscore/geometry.py` — point (board mm) → `{n, m}`. Pure, no deps.
- `dartscore/homography.py` — image pixels → board mm (numpy).
- `dartscore/config.py`, `camera.py` — settings + camera open with
  auto-exposure / white-balance / focus **locked** (vital for stable
  frame-differencing on a no-IR webcam).
- `calibrate.py` — the click tool above.
- `tests/` — run `python -m unittest discover -s tests`.

`detect.py` (the live capture + dart-arrival pipeline) is P2 — built against
your real camera feed.

## Notes on accuracy

Single front-ish camera + protruding soft-tip darts: reliable on *which
number*, less so on single/double/triple and tight bull calls. That's why the
app gates on confidence and asks you to confirm the uncertain ones rather than
silently miscounting. Adding a 2nd/3rd camera later upgrades this to
triangulation without any change to the web app.
