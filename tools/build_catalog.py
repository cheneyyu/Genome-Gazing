"""Extract a small directory so the index does not wait for the English body text."""
import json
from pathlib import Path

site = Path(__file__).resolve().parents[1]
data = (site / 'data.js').read_text(encoding='utf-8')
themes, entries = json.loads(data.split('=', 1)[1].strip().rstrip(';'))
index = [{field: row[field] for field in ('id', 'z', 't', 's', 'f', 'v')} for row in entries]
catalog = json.dumps([themes, index], ensure_ascii=False, separators=(',', ':'))
(site / 'catalog.js').write_text('const [themes, catalog]=' + catalog + ';\n', encoding='utf-8')
