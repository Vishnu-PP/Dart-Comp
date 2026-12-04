"""Live dart detector: watch the camera, score each dart, POST it to the app.

    python detect.py                 # live camera (config.json must be calibrated)
    python detect.py --dry-run       # detect but print instead of POSTing
    python detect.py --debug         # show the camera + mask windows
    python detect.py --frames dir/   # replay ordered image files (offline test)
    python detect.py --entry-rule lowest   # override tip-end selection

Keys in --debug:  b = re-baseline (after darts are pulled)   q = quit
"""

from __future__ import annotations

import argparse
import glob
import os
import sys
import time

import cv2
import numpy as np

from dartscore.config import Config
from dartscore.homography import apply_homography
from dartscore.pipeline import (
    Detection,
    detect_in_frame,
    mean_abs_diff,
    new_blob_mask,
    to_gray,
)

try:
    import requests
except Exception:  # pragma: no cover - only needed for live POSTing
    requests = None


def post_dart(url: str, det: Detection, source: str = "camera") -> None:
    if requests is None:
        print("  (requests not installed -- cannot POST)", file=sys.stderr)
        return
    try:
        r = requests.post(
            url.rstrip("/") + "/api/detect",
            json={"n": det.hit.n, "m": det.hit.m, "confidence": det.confidence, "source": source},
            timeout=2,
        )
        print(f"  POST -> {r.status_code} {r.text.strip()}")
    except Exception as e:  # pragma: no cover
        print(f"  POST failed: {e}", file=sys.stderr)


class FrameSource:
    """Live camera or a folder of images, behind one read() interface."""

    def __init__(self, cfg: Config, frames_dir: str | None):
        self.files = None
        self.i = 0
        if frames_dir:
            self.files = sorted(glob.glob(os.path.join(frames_dir, "*")))
            if not self.files:
                raise SystemExit(f"no images in {frames_dir}")
            self.cap = None
        else:
            from dartscore.camera import open_camera

            self.cap = open_camera(cfg.camera)

    def read(self):
        if self.files is not None:
            if self.i >= len(self.files):
                return None
            img = cv2.imread(self.files[self.i])
            self.i += 1
            time.sleep(0.05)
            return img
        ok, frame = self.cap.read()
        return frame if ok else None

    def release(self):
        if self.cap is not None:
            self.cap.release()


def run(args) -> int:
    cfg = Config.load(args.config) if args.config else Config.load()
    if args.camera is not None:
        cfg.camera.index = args.camera
    if cfg.homography is None:
        print("not calibrated -- run calibrate.py first", file=sys.stderr)
        return 2

    H = cfg.H()
    spec = cfg.board_spec()
    det_cfg = cfg.detect
    board_centre_px = apply_homography(np.linalg.inv(H), (0.0, 0.0))

    src = FrameSource(cfg, args.frames)
    first = src.read()
    if first is None:
        print("no frames", file=sys.stderr)
        return 2

    baseline = to_gray(first)          # last stable scene (grows a dart each throw)
    prev = baseline.copy()             # previous frame, for frame-to-frame motion
    moving = False
    still = 0
    thrown = 0

    print(f"detector running. board centre at pixel ({board_centre_px[0]:.0f}, {board_centre_px[1]:.0f}). "
          f"{'DRY-RUN. ' if args.dry_run else ''}Ctrl+C to stop.")

    while True:
        frame = src.read()
        if frame is None:
            break
        gray = to_gray(frame)
        motion = mean_abs_diff(prev, gray)
        prev = gray

        if motion > det_cfg.settle_threshold:
            moving = True
            still = 0
        elif moving:
            still += 1
            if still >= det_cfg.settle_frames:
                moving = False
                still = 0
                _on_settled(frame, gray, baseline, H, spec, board_centre_px, det_cfg, args)
                # Whatever we read (or didn't), the scene with it is the new baseline.
                baseline = gray.copy()
                thrown += 1

        if args.debug:
            key = _show_debug(frame, baseline, gray, det_cfg, board_centre_px)
            if key == ord("q"):
                break
            if key == ord("b"):
                baseline = gray.copy()
                print("  re-baselined")

    src.release()
    if args.debug:
        cv2.destroyAllWindows()
    return 0


def _on_settled(frame, gray, baseline, H, spec, board_centre_px, det_cfg, args):
    # A large change usually means darts were pulled, not a new dart -- skip.
    mask = new_blob_mask(baseline, gray, det_cfg)
    changed = float(np.count_nonzero(mask))
    if changed > det_cfg.max_blob_area * 1.5:
        print("  big change (darts pulled?) -- re-baselining, no score")
        return
    det = detect_in_frame(baseline, gray, H, spec, board_centre_px, det_cfg, args.entry_rule)
    if det is None:
        print("  settled, no dart found")
        return
    print(f"  dart: {det.hit.label()} ({det.hit.points} pts)  conf={det.confidence:.0%}  "
          f"r={det.hit.r:.0f}mm  area={det.area:.0f}")
    if not args.dry_run:
        post_dart(args.server or "http://localhost:5180", det)


def _show_debug(frame, baseline, gray, det_cfg, board_centre_px):
    mask = new_blob_mask(baseline, gray, det_cfg)
    view = frame.copy()
    cv2.circle(view, (int(board_centre_px[0]), int(board_centre_px[1])), 5, (0, 255, 255), -1)
    cv2.imshow("camera", view)
    cv2.imshow("new since baseline", mask)
    return cv2.waitKey(1) & 0xFF


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", type=str, default=None)
    ap.add_argument("--camera", type=int, default=None)
    ap.add_argument("--server", type=str, default=None)
    ap.add_argument("--frames", type=str, default=None, help="folder of images to replay")
    ap.add_argument("--entry-rule", choices=["inner", "outer", "lowest"], default="inner")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--debug", action="store_true")
    return run(ap.parse_args())


if __name__ == "__main__":
    raise SystemExit(main())
