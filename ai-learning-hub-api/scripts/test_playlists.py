import os
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv
load_dotenv()
api_key = os.environ.get('YOUTUBE_API_KEY')
from app.services.youtube import fetch_youtube_api_playlist

test_playlists = [
    ('FND-05', 'PLLAZ4kZ9EdQPSJ3o1EezepnvLp_T1iF9M'),
    ('AIML-07', 'PL33lvabfss1xczCv2BA0SaNJHu_VXsFtg'),
    ('FND-10', 'PLF206E926148D02E7'),
    ('DATA-01', 'PLblh5JKOoLUK0FLuzwntyYI10UQFUhsY9'),
    ('FND-09', 'PL-osiE80TeTt2d9bfVyMT88zkpeCFiTdB'),
    ('AIML-05', 'PLoROMvodv4rOSH4v6133s9LFPRHjEmbmJ'),
]

for mod, pl in test_playlists:
    res = fetch_youtube_api_playlist(pl, api_key, max_items=10)
    if res:
        print(f"{mod} [{pl}]: OK - {res.get('title')} ({len(res.get('videos', []))} videos)")
    else:
        print(f"{mod} [{pl}]: FAILED")
