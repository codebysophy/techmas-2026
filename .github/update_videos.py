"""Finds Techmas videos on the YouTube channel and saves them to docs/assets/videos.json.

A video counts when its description says "Day N of Techmas". Reads the channel's public
feed (no API key). The feed only lists the latest ~15 uploads, so days already saved are
kept, and a day that's already saved is never overwritten (fix a wrong one by hand).
"""
import html
import json
import pathlib
import re
import urllib.request

CHANNEL_ID = "UC6qxI-323FZlQfG_r4cLmVA"  # youtube.com/@codebysophy
FEED = f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL_ID}"
OUT = pathlib.Path(__file__).resolve().parents[1] / "docs" / "assets" / "videos.json"
DAY = re.compile(r"\bDay\s+(\d{1,2})\s+of\s+Techmas\b", re.IGNORECASE)

with urllib.request.urlopen(FEED, timeout=30) as r:
    feed = r.read().decode("utf-8")

videos = json.loads(OUT.read_text()) if OUT.exists() else {}

# Oldest first, so if two videos claim the same day, the first one posted wins.
for entry in reversed(feed.split("<entry>")[1:]):
    vid = re.search(r"<yt:videoId>(.*?)</yt:videoId>", entry)
    desc = re.search(r"<media:description>(.*?)</media:description>", entry, re.S)
    title = re.search(r"<title>(.*?)</title>", entry)
    if not (vid and desc):
        continue
    m = DAY.search(html.unescape(desc.group(1)))
    if not m or not 1 <= int(m.group(1)) <= 25:
        continue
    day = str(int(m.group(1)))
    published = re.search(r"<published>(.*?)</published>", entry)
    if day in videos:
        if published and videos[day]["v"].endswith(vid.group(1)) and "published" not in videos[day]:
            videos[day]["published"] = published.group(1)
        continue
    videos[day] = {
        "v": f"https://youtube.com/shorts/{vid.group(1)}",
        "title": html.unescape(title.group(1)) if title else "",
        "published": published.group(1) if published else "",
    }
    print(f"Day {day}: {videos[day]['v']}  {videos[day]['title']}")

videos = dict(sorted(videos.items(), key=lambda kv: int(kv[0])))
OUT.write_text(json.dumps(videos, indent=2, ensure_ascii=False) + "\n")
print(f"{len(videos)} day(s) in {OUT.name}")
