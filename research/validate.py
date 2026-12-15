"""Cross-format acceptance gate for normalized catalog."""
import argparse,csv,json,hashlib
from datetime import datetime,timedelta
from pathlib import Path

def validate(src,out):
    rows=json.loads((out/'events.json').read_text()); geo=json.loads((out/'events.geojson').read_text()); q=json.loads((out/'quality-report.json').read_text()); ids={r['event_id']:r for r in rows}; assert len(ids)==len(rows)==q['unique_records']; assert not q['invalid_records']; assert q['input_sha256']==hashlib.sha256(src.read_bytes()).hexdigest();assert q['input_records']==len(rows)+q['duplicate_records'];
    mapped={r['event_id'] for r in rows if r['latitude'] is not None and r['longitude'] is not None}; assert len(geo['features'])==len(mapped)==q['mapped_records']; assert {f['id'] for f in geo['features']}==mapped
    for f in geo['features']:
        r=ids[f['id']];assert f['geometry']['coordinates']==[r['longitude'],r['latitude']];assert -90<=r['latitude']<=90 and -180<=r['longitude']<=180
    for r in rows:
        if r['event_time_utc']:
            utc=datetime.fromisoformat(r['event_time_utc']);vn=datetime.fromisoformat(r['event_time_hanoi']);assert utc==vn and vn.utcoffset()==timedelta(hours=7)
    with (out/'events.csv').open(newline='',encoding='utf-8') as f: c=list(csv.DictReader(f))
    assert len(c)==len(rows) and {r['event_id'] for r in c}==set(ids)
    assert rows, 'empty catalog'; return {'events':len(rows),'mapped':len(mapped),'input_sha256':q['input_sha256']}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--input',type=Path,default=Path('data/articles.jsonl'));p.add_argument('--output',type=Path,default=Path('research/data'));a=p.parse_args();print(json.dumps(validate(a.input,a.output)))
