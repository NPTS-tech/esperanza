"""Fail if any store listing field exceeds its store's character limit.

Run: python3 metadata/check_lengths.py
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).parent
LIMITS = {
    "ios/metadata/*/name.txt": 30,
    "ios/metadata/*/subtitle.txt": 30,
    "ios/metadata/*/keywords.txt": 100,
    "ios/metadata/*/promotional_text.txt": 170,
    "ios/metadata/*/description.txt": 4000,
    "ios/metadata/review_information/notes.txt": 4000,
    "android/*/title.txt": 30,
    "android/*/short_description.txt": 80,
    "android/*/full_description.txt": 4000,
}

failed = False
for pattern, limit in LIMITS.items():
    for path in sorted(ROOT.glob(pattern)):
        n = len(path.read_text(encoding="utf-8").strip())
        if n > limit:
            failed = True
            print(f"FAIL {path.relative_to(ROOT)}: {n} > {limit}")
        else:
            print(f"ok   {path.relative_to(ROOT)}: {n}/{limit}")
sys.exit(1 if failed else 0)
