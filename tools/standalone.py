"""Собрать переносимый HTML из текущей версии редактора."""
from base64 import b64encode
from pathlib import Path

root = Path(__file__).resolve().parents[1]
html = (root / "index.html").read_text(encoding="utf-8")
import re
def inline(pattern, replacement):
    global html
    html, count = re.subn(pattern, lambda _: replacement, html)
    if count != 1:
        raise ValueError(f"В шаблоне ожидалось одно совпадение: {pattern}")

inline(r'<link\s+rel="stylesheet"\s+href="css/style.css"\s*/?>',
       "<style>" + (root/"css/style.css").read_text(encoding="utf-8") + "</style>")
inline(r'<script src="js/app.js"></script>',
       "<script>" + (root/"js/app.js").read_text(encoding="utf-8") + "</script>")
inline(r'assets/warehouse\.png', "data:image/png;base64," +
       b64encode((root/"assets/warehouse.png").read_bytes()).decode())
(root/"WLO_v0.1.1.html").write_text(html, encoding="utf-8")
