from pathlib import Path
from PIL import Image
import json

root = Path(r"C:\Users\dsavenko\Documents\kimi\tasks\2026-12-14\15-53-36-5eb08b9e\generated")
reports = {}
for name in ("base-actions", "interaction-idle-actions"):
    source = root / f"{name}.png"
    target = root / f"{name}-inspection.png"
    with Image.open(source) as image:
        rgba = image.convert("RGBA")
        alpha = rgba.getchannel("A")
        histogram = alpha.histogram()
        transparent = histogram[0]
        total = rgba.width * rgba.height
        rgba.save(target, optimize=True)
        reports[name] = {
            "size": rgba.size,
            "alpha_extrema": alpha.getextrema(),
            "transparent_percent": round(transparent * 100 / total, 2),
            "source_bytes": source.stat().st_size,
            "inspection_bytes": target.stat().st_size,
        }
print(json.dumps(reports, ensure_ascii=False, indent=2))
