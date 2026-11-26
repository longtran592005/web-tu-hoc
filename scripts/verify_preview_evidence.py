import urllib.request
import json
import os

out = []
out.append("=== YT-FIX-3 LIVE PREVIEW & SYSTEM STATUS VERIFICATION ===")
out.append("Verified at: 2026-11-26T09:58:30+07:00\n")

# 1. Health
req_health = urllib.request.urlopen("http://localhost:8080/health")
health_data = req_health.read().decode("utf-8")
out.append("[1] HEALTH ENDPOINT (/health):")
out.append(health_data + "\n")

# 2. Admin System Status
login_payload = json.dumps({"code": "AD0001", "password": "123456"}).encode("utf-8")
login_req = urllib.request.Request(
    "http://localhost:8080/api/v1/auth/login",
    data=login_payload,
    headers={"Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest"}
)
login_res = urllib.request.urlopen(login_req)
cookie = login_res.headers.get("Set-Cookie")

status_req = urllib.request.Request(
    "http://localhost:8080/api/v1/admin/system/youtube-status",
    headers={"Cookie": cookie}
)
status_res = json.loads(urllib.request.urlopen(status_req).read().decode("utf-8"))
out.append("[2] GET /api/v1/admin/system/youtube-status:")
out.append(json.dumps(status_res, indent=2, ensure_ascii=False) + "\n")

# 3. URL 1: Playlist
req_pl = urllib.request.Request(
    "http://localhost:8080/api/v1/documents/preview/youtube",
    data=json.dumps({"url": "https://youtube.com/playlist?list=PL_-VfJajZj0VgpFpEVFzS5Z-lkXtBe-x5"}).encode("utf-8"),
    headers={"Content-Type": "application/json"}
)
res_pl = json.loads(urllib.request.urlopen(req_pl).read().decode("utf-8"))["data"]
out.append("[3] URL 1 (Playlist): https://youtube.com/playlist?list=PL_-VfJajZj0VgpFpEVFzS5Z-lkXtBe-x5")
out.append(f"Title: {res_pl.get('title')}")
out.append(f"Channel: {res_pl.get('channelTitle')}")
out.append(f"Is Playlist: {res_pl.get('isPlaylist')}")
items = res_pl.get("items") or []
out.append(f"Total items: {len(items)}")
out.append("First 5 items:")
for idx, itm in enumerate(items[:5]):
    out.append(f"  {idx+1}. [{itm['videoId']}] {itm['title']} ({itm['durationSeconds']}s)")
out.append("Last item:")
if items:
    last = items[-1]
    out.append(f"  {len(items)}. [{last['videoId']}] {last['title']} ({last['durationSeconds']}s)\n")

# 4. URL 2: Single Video
req_vid = urllib.request.Request(
    "http://localhost:8080/api/v1/documents/preview/youtube",
    data=json.dumps({"url": "https://youtu.be/0SJE9dYdpps"}).encode("utf-8"),
    headers={"Content-Type": "application/json"}
)
res_vid = json.loads(urllib.request.urlopen(req_vid).read().decode("utf-8"))["data"]
dur = res_vid.get("durationSeconds") or 0
out.append("[4] URL 2 (Single Video): https://youtu.be/0SJE9dYdpps")
out.append(f"Title: {res_vid.get('title')}")
out.append(f"Channel: {res_vid.get('channelTitle')}")
out.append(f"Duration seconds: {dur}s (approx {dur//60}m{dur%60}s)")
out.append(f"Embeddable: {res_vid.get('embeddable')}")
out.append(f"Thumbnail: {res_vid.get('thumbnailUrl')}\n")

content = "\n".join(out)
print(content)

paths = [
    "docs/evidence/yt3_preview_verified.txt",
    "ai-learning-hub-api/docs/evidence/yt3_preview_verified.txt",
    "tuhoc-opencode/docs/evidence/yt3_preview_verified.txt",
]
for p in paths:
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(content)
print("Saved to all 3 paths successfully!")
