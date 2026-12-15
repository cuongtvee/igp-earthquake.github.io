"""Stage only v1 research assets; preserve the old static root if present."""
from pathlib import Path
import shutil, json
from datetime import datetime, timezone
out=Path('_geo_site');shutil.rmtree(out,ignore_errors=True);out.mkdir()
# Preserve legacy root assets and data, without publishing Git metadata or scripts.
for p in Path('.').iterdir():
    if p.is_file() and p.suffix.lower() in {'.html','.css','.js','.mjs','.json','.png','.jpg','.svg','.ico','.webp'}:shutil.copy2(p,out/p.name)
for name in ('data','assets','css','js','images'):
    if Path(name).is_dir():shutil.copytree(name,out/name)
for name in ('map','data'):
    shutil.copytree(Path('research')/name,out/'research'/name,ignore=shutil.ignore_patterns('*.test.mjs','acceptance.mjs'))
if not (out/'index.html').exists():(out/'index.html').write_text('<!doctype html><meta charset="utf-8"><title>GEO</title><a href="research/map/">GEO Research Platform</a>')
else:
    p=out/'index.html';s=p.read_text();link='<p><a href="research/map/">GEO Research Platform v1.0</a></p>';import re;s,n=re.subn(r'</body\s*>',lambda m:link+m[0],s,count=1,flags=re.I);p.write_text(s if n else s+link)
(out/'.nojekyll').touch()

# Build metadata is distinct from the most recent successful data-changing crawl.
rows=json.loads((out/'research/data/events.json').read_text())
status=Path('data/geo-crawl-status.json')
metadata={'built_at_utc':datetime.now(timezone.utc).isoformat(),'latest_event_utc':max((r['event_time_utc'] for r in rows if r['event_time_utc']),default=None),'last_data_update_utc':None}
if status.is_file():metadata['last_data_update_utc']=json.loads(status.read_text()).get('last_data_update_utc')
(out/'research/data/catalog-metadata.json').write_text(json.dumps(metadata,indent=2)+'\n',encoding='utf-8')
