"""GEO-02: deterministic, non-destructive IGP catalog normalization (stdlib)."""
import argparse, csv, hashlib, json, math, re, unicodedata
from collections import Counter
from datetime import datetime, timezone, timedelta
from pathlib import Path
VN = timezone(timedelta(hours=7))

def clean(value):
    return ' '.join(unicodedata.normalize('NFC', str(value or '')).split()) or None

def number(value, lo, hi):
    try:
        if isinstance(value, bool): return None
        x = float(str(value).replace(',', '.'))
        return x if math.isfinite(x) and lo <= x <= hi else None
    except (ValueError, TypeError): return None

def extract(text, pattern):
    m = re.search(pattern, text, re.I)
    return m.group(1) if m else None

def parse_time(value, local=False):
    if not value: return None
    try:
        d = datetime.fromisoformat(str(value).replace('Z', '+00:00'))
        # Legacy Hanoi field stores local wall-clock with erroneous +00:00.
        if local and (d.tzinfo is None or d.utcoffset() == timedelta(0)):
            d = d.replace(tzinfo=VN)
        elif d.tzinfo is None: d = d.replace(tzinfo=timezone.utc)
        return d.astimezone(timezone.utc)
    except (ValueError, OverflowError): return None

# Historic page markup often splits Vietnamese words and decimal numbers across tags.
_CLOCK = r'(\d{1,2})h?giờ(\d{1,2})phút(?:(\d{1,2})(?:[.,](\d{1,6}))?giây)?'
_MONTH_YEAR = r'tháng(\d{1,2})/?năm(\d{4})(?!\d)'
# Some bulletins omit the UTC day or date. The Hanoi date must always be complete.
_PAIR = re.compile(
    r'hồi'+_CLOCK+r'\(giờGMT\)(?:ngày(\d{0,2})'+_MONTH_YEAR+r')?'
    r'tức'+_CLOCK+r'\(giờHàNội\)ngày(\d{1,2})'+_MONTH_YEAR, re.I)
_ENGLISH = re.compile(r'An earthquake occurred at (\d{1,2})\s*:\s*(\d{2})\s*:\s*(\d{2}) Hanoi Time \(GMT\+7\) on [a-z]+, ([a-z]+) (\d{1,2}), (\d{4})',re.I)

def historic_time(raw, compact, flags):
    """Validate both clocks, including rollover. Never substitute publication dates."""
    try:
        en = _ENGLISH.search(raw)
        if en:
            h,m,s,month,d,y = en.groups()
            months = 'january february march april may june july august september october november december'.split()
            return datetime(int(y),months.index(month.lower())+1,int(d),int(h),int(m),int(s),tzinfo=VN).astimezone(timezone.utc)
        compact = re.sub(r'(\d+phút)giờGMT,tức(\d+)h(\d+phút)ngày',
                         r'\1(giờGMT)tức\2giờ\3(giờHàNội)ngày',compact,flags=re.I)
        pairs = _PAIR.findall(compact)
        if len(pairs)!=1:
            return None
        h,m,s,frac,d,mo,y,lh,lm,ls,lf,ld,lmo,ly = pairs[0]
        local = datetime(int(ly),int(lmo),int(ld),int(lh),int(lm),int(ls or 0),int(lf.ljust(6,'0')),tzinfo=VN)
        utc = local.astimezone(timezone.utc)
        clock = (int(h),int(m),int(s or 0),int(frac.ljust(6,'0')))
        date_conflict = y and (int(y),int(mo),int(d or utc.day))!=(utc.year,utc.month,utc.day)
        if bool(ls)!=bool(s) or clock!=(utc.hour,utc.minute,utc.second,utc.microsecond) or date_conflict:
            flags.append('time_conflict')
            return None
        if not s: flags.append('minute_precision')
        return utc
    except (ValueError,OverflowError):
        flags.append('invalid_raw_time')
        return None

def historic_fields(text):
    num = r'(\d+(?:[.,]\d+)?)'
    values = {}
    def read(key,pattern,lo,hi):
        match=extract(text,pattern)
        if match: values[key]=number(match.replace(',','.'),lo,hi)
    if text.lower().startswith('anearthquakeoccurredat'):
        read('magnitude',r'magnitu[dt]eof'+num,-2,10)
        read('depth_km',r'focaldepthabout'+num+r'km',0,800)
        read('latitude',r'epicenterwaslocated\('+num+r'0N,',0,90)
        read('longitude',r'0N,'+num+r'0E\)',0,180)
    else:
        read('magnitude',r'(?:độlớn(?:M=)?|cườngđộ(?:Mb=)?(?=[\d.,]+độRichter))'+num,-2,10)
        read('depth_km',r'độsâuchấntiêukhoảng'+num+r'km',0,800)
        read('latitude',r'(?<![\d.])'+num+r'N?(?:độvĩ|vĩđộ)Bắc',0,90)
        if values.get('latitude') is None:
            read('latitude',r'độvĩBắc'+num+r',',0,90)
        read('longitude',r'(?<![\d.])'+num+r'(?:độkinh|kinhđộ)Đông',0,180)
    return values

def normalize(a, line):
    e = a.get('event') or {}; raw = clean(a.get('raw_text')) or ''
    flags = []; methods = {}
    compact = re.sub(r'\s+', '', raw)
    # IGP 551 discusses a rejected location and several competing estimates.
    if str(a.get('item_id'))=='551' and 'Seiscomp' in raw and 'bắc Peru' in raw:
        flags.append('review_required')
        compact = raw = ''
    historic = historic_fields(compact)
    def field(key, pattern, lo, hi):
        v = number(e.get(key), lo, hi)
        if v is not None: methods[key] = 'structured'; return v
        if e.get(key) is not None: flags.append('invalid_'+key)
        v = number(extract(raw, pattern), lo, hi)
        if v is None: v = historic.get(key)
        if v is not None: methods[key] = 'raw_text'; flags.append('recovered_'+key)
        return v
    n = r'([+-]?\d+(?:[.,]\d+)?)'
    mag = field('magnitude', r'(?:độ lớn\s*(?:M\s*)?=?\s*|\bM\s*=\s*)'+n, -2, 10)
    lat = field('latitude', n+r'\s*°?\s*vĩ\s*(?:Bắc|Nam)', 0, 90)
    lon = field('longitude', n+r'\s*°?\s*kinh\s*(?:Đông|Tây)', 0, 180)
    # Apply hemispheres only to recovered coordinates, not already signed fields.
    if methods.get('latitude') == 'raw_text' and re.search(r'vĩ\s*Nam',raw,re.I): lat=-lat
    if methods.get('longitude') == 'raw_text' and re.search(r'kinh\s*Tây',raw,re.I): lon=-lon
    # Structured values can legitimately be negative.
    for key, lo, hi in [('latitude',-90,90),('longitude',-180,180)]:
        val=number(e.get(key),lo,hi)
        if val is not None:
            if key=='latitude': lat=val
            else: lon=val
            methods[key]='structured'
            flags=[f for f in flags if f not in ('invalid_'+key,'recovered_'+key)]
    depth = field('depth_km',r'độ sâu(?:\s+chấn tiêu)?\s*(?:khoảng|là|=|:)?\s*'+n+r'\s*km',0,800)
    risk = field('risk_level',r'cấp độ rủi ro thiên tai\s*(?:cấp|:)?\s*'+n,0,5)
    if risk is not None and not risk.is_integer(): flags.append('invalid_risk_level'); risk=None
    utc = parse_time(e.get('event_time_gmt')); local = parse_time(e.get('event_time_hanoi'),True)
    if utc and local and utc != local: flags.append('time_conflict')
    if local and str(e.get('event_time_hanoi','')).endswith(('+00:00','Z')): flags.append('hanoi_offset_corrected')
    dt=utc or local
    if dt: methods['event_time_utc']='gmt' if utc else 'hanoi_wall_clock'
    if not dt and not e.get('event_time_gmt') and not e.get('event_time_hanoi'):
        dt = historic_time(raw, compact, flags)
        if dt:
            flags.append('recovered_event_time_utc')
            methods['event_time_utc']='raw_text'
    precision='minutes' if 'minute_precision' in flags else 'auto'
    loc=clean(e.get('location_text'))
    if not loc:
        loc=clean(extract(raw,r'Động đất xảy ra tại\s+([^\.]+)'))
        if loc: methods['location_text']='raw_text'
    else: methods['location_text']='structured'
    url=clean(a.get('article_url')); item=clean(a.get('item_id'))
    source=clean(a.get('source')) or 'igp-vast.vn'
    identity=source+':'+(item or url or hashlib.sha256(json.dumps(a,sort_keys=True,ensure_ascii=False).encode()).hexdigest())
    result=dict(event_id=identity,item_id=item,source=source,article_url=url,title=clean(a.get('title')),published_date=a.get('published_date'),event_time_utc=dt.isoformat(timespec=precision).replace('+00:00','Z') if dt else None,event_time_hanoi=dt.astimezone(VN).isoformat(timespec=precision) if dt else None,magnitude=mag,latitude=lat,longitude=lon,depth_km=depth,location_text=loc,risk_level=int(risk) if risk is not None else None,source_lines=[line],extraction_methods=methods,quality_flags=flags)
    for k in ('event_time_utc','magnitude','latitude','longitude','depth_km','location_text','article_url'):
        if result[k] is None: flags.append('missing_'+k)
    return result

def is_english(article):
    return article.get('language')=='en' or bool(_ENGLISH.search(clean(article.get('raw_text')) or ''))

def translation_key(article, row=None):
    """Only match explicit English reports against complete Vietnamese observations."""
    if article.get('source') != 'igp-vast.vn':
        return None
    if not is_english(article) and not re.search(r'hồi\s*\d',str(article.get('raw_text') or ''),re.I):
        return None
    row = row or normalize(article,1)
    key = tuple(row.get(k) for k in ('event_time_utc','latitude','longitude','magnitude','depth_km'))
    if parse_time(key[0]) and all(type(x) in (int,float) and math.isfinite(x) for x in key[1:]):
        return key


def build(src,out):
    # Build connected identity groups first, so later aliases can bridge earlier
    # records without leaving duplicate groups. Keep the earliest record and
    # retain conflicting values as audit evidence, not new physical events.
    candidates=[]; errors=[]; duplicates=[]; count=0
    parent=[]; aliases={}; vietnamese={}; english=[]
    def root(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]]; i=parent[i]
        return i
    def union(a,b):
        a,b=root(a),root(b)
        if a!=b: parent[max(a,b)]=min(a,b)
    for i,line in enumerate(src.read_text(encoding='utf-8').splitlines(),1):
        if not line.strip(): continue
        count+=1
        try:
            a=json.loads(line)
            if not isinstance(a,dict) or not isinstance(a.get('event') or {},dict): raise ValueError('invalid article shape')
            r=normalize(a,i)
        except (ValueError,TypeError,AttributeError) as ex: errors.append({'line':i,'error':str(ex)}); continue
        j=len(candidates); candidates.append(r); parent.append(j)
        key = translation_key(a,r)
        if key:
            if is_english(a):
                english.append((j,key))
            else:
                vietnamese.setdefault(key,set()).add(j)
        keys=[('id',r['event_id'])]
        if r['article_url']: keys.append(('url',r['article_url']))
        for key in keys:
            if key in aliases: union(j,aliases[key])
            else: aliases[key]=j
    translations = set()
    for j,key in english:
        matches = {root(i) for i in vietnamese.get(key,())}
        if len(matches) == 1 and root(j) == j and j not in matches:
            parent[j] = next(iter(matches))
            translations.add(j)
    records={}
    conflict_fields=('item_id','article_url','event_time_utc','magnitude','latitude','longitude','depth_km','location_text','risk_level')
    for j in sorted(range(len(candidates)), key=lambda i: root(i) != i):
        r = candidates[j]
        group=root(j)
        if group not in records:
            records[group]=r; continue
        old=records[group]; conflicts=[k for k in conflict_fields if old[k] is not None and r[k] is not None and old[k]!=r[k]]
        if j in translations:
            conflicts = [k for k in conflicts if k not in ('item_id','article_url','location_text')]
        duplicates.append({'event_id':old['event_id'],'line':r['source_lines'][0],'conflicts':conflicts,'item_id':r['item_id'],'article_url':r['article_url']})
        old['source_lines'].extend(r['source_lines'])
        if j in translations:
            duplicates[-1]['reason'] = 'translation'
            old['source_lines'].sort()
        if conflicts and 'duplicate_conflict' not in old['quality_flags']: old['quality_flags'].append('duplicate_conflict')
        for k in ('event_time_utc','event_time_hanoi','magnitude','latitude','longitude','depth_km','location_text','risk_level','article_url','title','published_date'):
            if old[k] is None and r[k] is not None:
                old[k]=r[k]
                if k in r['extraction_methods']: old['extraction_methods'][k]=r['extraction_methods'][k]
                old['quality_flags']=[f for f in old['quality_flags'] if f!='missing_'+k]
    rows=sorted(records.values(),key=lambda r:(r['event_time_utc'] or '',r['event_id']))
    features=[{'type':'Feature','id':r['event_id'],'geometry':{'type':'Point','coordinates':[r['longitude'],r['latitude']]},'properties':{k:v for k,v in r.items() if k not in ('latitude','longitude')}} for r in rows if r['latitude'] is not None and r['longitude'] is not None]
    report={'schema_version':'1.0','input_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'input_records':count,'unique_records':len(rows),'duplicate_records':len(duplicates),'invalid_records':len(errors),'mapped_records':len(features),'unmapped_records':len(rows)-len(features),'quality_flags':dict(Counter(f for r in rows for f in r['quality_flags'])),'duplicates':duplicates,'errors':errors}
    report['missing_fields'] = {k:sum(r[k] is None for r in rows) for k in
        ('event_time_hanoi','latitude','longitude','depth_km','magnitude','location_text','risk_level')}
    assert count==len(rows)+len(duplicates)+len(errors)
    out.mkdir(parents=True,exist_ok=True)
    def write(name,obj): (out/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2,allow_nan=False)+'\n',encoding='utf-8')
    write('events.json',rows); write('events.geojson',{'type':'FeatureCollection','features':features}); write('quality-report.json',report)
    columns=['event_id','item_id','source','article_url','title','published_date','event_time_utc','event_time_hanoi','magnitude','latitude','longitude','depth_km','location_text','risk_level','source_lines','extraction_methods','quality_flags']
    with (out/'events.csv').open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=columns); w.writeheader()
        for r in rows: w.writerow({k:json.dumps(v,ensure_ascii=False) if isinstance(v,(dict,list)) else v for k,v in r.items()})
    return report

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--input',type=Path,default=Path('data/articles.jsonl')); p.add_argument('--output',type=Path,default=Path('research/data')); a=p.parse_args()
    report=build(a.input,a.output); print(json.dumps({k:v for k,v in report.items() if k not in ('duplicates','errors')},ensure_ascii=False,indent=2)); raise SystemExit(1 if report['invalid_records'] else 0)
