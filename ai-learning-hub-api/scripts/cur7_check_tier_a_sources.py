import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from scripts.curation_catalog_data import TIER_A_DEFINITIONS

seen_urls = {}
for mod, sets in TIER_A_DEFINITIONS.items():
    print(f"=== {mod} ===")
    for s in sets:
        kind = s.get("kind")
        sid = s.get("id")
        title = s.get("title")
        url = s.get("url")
        if kind == "video_series":
            print(f"  [VIDEO] {sid}: {title}")
            print(f"          URL: {url}")
            if url in seen_urls:
                print(f"          [DUPLICATE WARNING] URL already used by {seen_urls[url]}")
            else:
                seen_urls[url] = f"{mod} ({sid})"
        elif kind in ("textbook", "docs"):
            print(f"  [DOC]   {sid}: {title}")
            print(f"          URL: {url}")
