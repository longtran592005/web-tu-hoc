import json
from pathlib import Path

p = Path("seed_data/curriculum/all_modules_weeks.json")
data = json.loads(p.read_text(encoding="utf-8"))
tier_b_prefixes = ["DEVOPS", "SEC", "NET", "IOT", "GAME", "MOB", "QA", "SE", "CP"]
count_template = 0
sample_mods = []

for mod, info in data.items():
    prefix = mod.split("-")[0]
    if prefix in tier_b_prefixes:
        weeks = info.get("weeks", [])
        for w in weeks:
            title = w.get("title", "")
            if "Phần" in title and "Kỹ năng" in title:
                count_template += 1
                if mod not in sample_mods:
                    sample_mods.append(mod)

print(f"Tier B weeks with template title: {count_template}")
print(f"Sample modules affected ({len(sample_mods)}): {sample_mods[:10]}")
