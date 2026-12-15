"""Conservative incremental IGP catalog collector. Never rewrites existing records."""
import argparse, json, re, time, os, tempfile, unicodedata, hashlib
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse, parse_qs
from urllib.request import Request, urlopen
from urllib.error import URLError
from urllib.robotparser import RobotFileParser
from datetime import datetime, timezone, timedelta
from normalize import normalize
BASE='http://igp-vast.vn/index.php/vi/tin-dong-dat'  # Official HTTP endpoint; HTTPS refused in live CI.
AGENT='GEOResearchCatalog/1.0'
ITEM=re.compile(r'/tin-dong-dat/item/(\d+)(?:[-/]|$)')
class Page(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=True); self.links=[]; self.text=[]; self.skip=0; self.meta={}; self.headings=[]; self.heading=None
    def handle_starttag(self, tag, attrs):
        if tag in ('script','style'): self.skip+=1
        if tag=='meta':
            a=dict(attrs); key=a.get('property') or a.get('name'); value=a.get('content')
            if key and value:self.meta[key.lower()]=value
        if tag in ('h1','h2','title'): self.heading=[]
        if tag=='a': self.links.extend(v for k,v in attrs if k=='href' and v)
        if tag in ('p','div','br','h1','h2','li'): self.text.append(' ')
    def handle_endtag(self,tag):
        if tag in ('script','style'): self.skip=max(0,self.skip-1)
        if tag in ('h1','h2','title') and self.heading is not None:
            self.headings.append(' '.join(''.join(self.heading).split())); self.heading=None
    def handle_data(self,d):
        if not self.skip:
            self.text.append(d)
            if self.heading is not None:self.heading.append(d)
def parse(html):
    p=Page();p.feed(html);return p

def links(html,base=BASE):
    result={}
    for href in parse(html).links:
        url=urljoin(base+'/',href);u=urlparse(url);m=ITEM.search(u.path)
        if u.scheme in ('http','https') and u.netloc=='igp-vast.vn' and m:result[m[1]]=u._replace(scheme=urlparse(base).scheme,query='',fragment='').geturl()
    return result

def next_page(html,base,current):
    """Return the next offset and its advertised parameter, preserving K2 start."""
    candidates=[]
    for href in parse(html).links:
        u=urlparse(urljoin(base,href)); query=parse_qs(u.query)
        if u.netloc!='igp-vast.vn' or u.scheme not in ('http','https') or u.path.rstrip('/')!=urlparse(base).path.rstrip('/'):
            continue
        keys=[k for k in ('start','limitstart') if k in query]
        if len(keys)!=1:continue
        key=keys[0];values=query[key]
        if len(values)==1 and values[0].isdigit():
            n=int(values[0])
            if n>current:candidates.append((n,key))
    return min(candidates,key=lambda pair:(pair[0],pair[1]!='start'),default=None)


def next_offset(html,base,current):
    page=next_page(html,base,current)
    return page[0] if page else None


ZONE=r'(?:giờ\s*)?(GMT|UTC|Hà\s*Nội|Việt\s*Nam|UTC\s*\+\s*7|GMT\s*\+\s*7)'
CLOCK=r'(?:(\d{1,2})\s*giờ\s*(\d{1,2})\s*phút\s*(\d{1,2})(?:[.,](\d{1,6}))?\s*giây|(\d{1,2}):(\d{2}):(\d{2})(?:[.,](\d{1,6}))?)'
DATE=r'(?:ngày\s*)?(?:(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})|(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}))'
TIME_PATTERNS=[
    re.compile(r'(?:Vào\s+)?hồi\s*'+CLOCK+r'\s*[,;]?\s*\(\s*'+ZONE+r'\s*\)\s*[,;]?\s*'+DATE,re.I),
    re.compile(r'(?:Vào\s+)?hồi\s*'+CLOCK+r'\s*[,;]?\s*'+DATE+r'\s*[,;]?\s*\(\s*'+ZONE+r'\s*\)',re.I),
]


EN_TIME = re.compile(
    r'\bAn earthquake occurred at (\d{1,2}):(\d{2}):(\d{2}) local time '
    r'\((?:GMT|UTC)\s*\+\s*7\) on ([A-Za-z]+) (\d{1,2}), (\d{4})\b', re.I)
MONTHS = 'january february march april may june july august september october november december'.split()
EN_FIELDS = re.compile(
    r', with a magnitude of (?P<magnitude>\d+(?:\.\d+)?) and a focal depth of '
    r'(?:about )?(?P<depth_km>\d+(?:\.\d+)?) km\. The epicenter was located at '
    r'\((?P<latitude>\d+(?:\.\d+)?)°N, (?P<longitude>\d+(?:\.\d+)?)°E\)', re.I)


def event_time(text):
    """Require explicit time zone and complete seconds/date; never use publication date."""
    matches=[]
    for i,pattern in enumerate(TIME_PATTERNS):
        for m in pattern.finditer(text):
            g=m.groups()
            clock=g[:8]
            if i==0: zone,date=g[8],g[9:]
            else: date,zone=g[8:14],g[14]
            h,mi,s,frac=clock[:4] if clock[0] is not None else clock[4:]
            d,mo,y=date[:3] if date[0] is not None else date[3:]
            local=re.sub(r'\s+','',zone.lower()) not in ('gmt','utc')
            tz=timezone(timedelta(hours=7)) if local else timezone.utc
            dt=datetime(int(y),int(mo),int(d),int(h),int(mi),int(s),int((frac or '').ljust(6,'0')),tzinfo=tz).astimezone(timezone.utc)
            matches.append((dt,m.start()))
    for m in EN_TIME.finditer(text):
        h, minute, sec, month, day, year = m.groups()
        local = datetime(int(year), MONTHS.index(month.lower()) + 1, int(day),
                         int(h), int(minute), int(sec), tzinfo=timezone(timedelta(hours=7)))
        matches.append((local.astimezone(timezone.utc), m.start()))
    if not matches:raise ValueError('unrecognized GMT time or explicit local event time')
    if len({dt for dt,_ in matches})!=1:raise ValueError('conflicting explicit event times')
    return matches[0][0],min(pos for _,pos in matches)


def article(html,url,item):
    page=parse(html)
    text=' '.join(unicodedata.normalize('NFC',''.join(page.text)).split())
    # Restrict time extraction to the bulletin body, before the epicenter-map heading.
    text=re.split(r'BẢN ĐỒ CHẤN TÂM',text,flags=re.I)[0]
    dt,start=event_time(text)
    raw=text[start:]
    titles=[page.meta.get('og:title',''),*page.headings]; title=next((v for v in titles if re.search(r'thông báo (?:tin )?động đất',v,re.I)),None)
    published=page.meta.get('article:published_time')
    try: published=datetime.fromisoformat(published.replace('Z','+00:00')).date().isoformat() if published else None
    except ValueError: published=None
    row={'source':'igp-vast.vn','item_id':item,'article_url':url,'slug':urlparse(url).path.rsplit('/',1)[-1].partition('-')[2] or None,'title':title,'published_date':published,'event':{'event_time_gmt':dt.isoformat().replace('+00:00','Z'),'event_time_hanoi':dt.astimezone(timezone(timedelta(hours=7))).isoformat()},'raw_text':raw,'images':[]}
    english = EN_TIME.match(raw)
    if english:
        fields = EN_FIELDS.match(raw, english.end())
        if not fields:
            raise ValueError('unrecognized English seismic fields')
        row['event'].update({k: float(v) for k, v in fields.groupdict().items()})
        row['language'] = 'en'
        row['title'] = next((v for v in titles if re.search(r'earthquake report', v, re.I)), title)
        location = re.match(r' in (.+?)\. The level of disaster risk is ([0-5])\.', raw[fields.end():], re.I)
        if location:
            row['event'].update(location_text=location[1], risk_level=int(location[2]))
    n=normalize(row,1)
    if any(n[k] is None for k in ('magnitude','latitude','longitude')):raise ValueError('unrecognized seismic fields')
    for k in ('magnitude','latitude','longitude','depth_km','location_text','risk_level'):row['event'][k]=n[k]
    return row

def fetch(url,robots):
    if not robots.can_fetch(AGENT,url):raise RuntimeError('robots.txt disallows '+url)
    for attempt in range(3):
        time.sleep(max(2,robots.crawl_delay(AGENT) or 0) * 2**attempt)
        try:
            return read_page(url)
        except (TimeoutError, URLError) as exc:
            if attempt == 2 or not isinstance(getattr(exc, 'reason', exc), TimeoutError):
                raise
            print(f'Timeout fetching {url}, retry {attempt+1}/2', flush=True)


def read_page(url):
    with urlopen(Request(url,headers={'User-Agent':AGENT}),timeout=30) as r:
        if (urlparse(r.geturl()).scheme,urlparse(r.geturl()).netloc)!=(urlparse(url).scheme,'igp-vast.vn'):raise RuntimeError('unexpected source origin redirect')
        data=r.read(4_000_001)
        if len(data)>4_000_000:raise RuntimeError('response too large')
        return data.decode(r.headers.get_content_charset() or 'utf-8',errors='strict')

def crawl(path,pages=30,step=None,*,mode='incremental',start_page=0,overlap=2,scheme='http',evidence=None):
    if scheme not in ('http','https'):raise ValueError('unsupported source protocol')
    if start_page and step is None:raise ValueError('start-page requires explicit --step')
    base=BASE.replace('http://',scheme+'://',1)
    original=path.read_bytes();known=set()
    for line in original.decode('utf-8').splitlines():
        if not line.strip():continue
        a=json.loads(line)
        if a.get('item_id') is not None:known.add(str(a['item_id']))
        m=ITEM.search(urlparse(a.get('article_url') or '').path)
        if m:known.add(m[1])
    new=[];seen=set();streak=0;signatures=set();complete=False;failures=[];listings=[]
    offset=start_page*(step or 1);parameter='limitstart'
    if evidence is not None:evidence.mkdir(parents=True,exist_ok=True)
    def report():
        return {'mode':mode,'pagination':'explicit_step' if step is not None else 'source_links',
                'pages':listings,'new_ids_discovered':len(seen),'parsed_records':len(new),
                'failures':failures,'known_overlap_reached':complete,
                'historical_sha256':hashlib.sha256(original).hexdigest()}
    def save_report():
        if evidence is not None:
            (evidence/'crawl-report.json').write_text(json.dumps(report(),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    try:
        robots=RobotFileParser(scheme+'://igp-vast.vn/robots.txt');robots.read()
        for i in range(pages):
            url=f'{base}?{parameter}={offset}'
            html=fetch(url,robots)
            if evidence is not None:(evidence/f'listing-{offset}.html').write_text(html,encoding='utf-8')
            found=links(html,base)
            if not found:raise RuntimeError('No article links found; listing parser or end of archive requires review')
            signature=frozenset(found)
            if signature in signatures:raise RuntimeError('Repeated listing page; pagination requires review')
            signatures.add(signature)
            next_link=(offset+step,parameter) if step is not None else next_page(html,base,offset)
            forward=next_link[0] if next_link else None
            listings.append({'offset':offset,'url':url,'next_offset':forward,'next_parameter':next_link[1] if next_link else None,'ids':list(found),'unknown':sum(item not in known for item in found)})
            print(f'Listing page {i} offset {offset}: {len(found)} IDs, {listings[-1]["unknown"]} unknown; next={forward}',flush=True)
            streak=streak+1 if set(found)<=known else 0
            for item,article_url in found.items():
                if item in known or item in seen:continue
                seen.add(item);raw_html=None
                try:
                    raw_html=fetch(article_url,robots)
                    new.append(article(raw_html,article_url,item))
                except Exception as exc:
                    error={'item_id':item,'url':article_url,'offset':offset,'error':type(exc).__name__+': '+str(exc)}
                    if raw_html is not None:
                        error['html_sha256']=hashlib.sha256(raw_html.encode('utf-8')).hexdigest()
                        if evidence is not None:
                            filename=f'failed-{item}.html'
                            (evidence/filename).write_text(raw_html,encoding='utf-8')
                            error['html_file']=filename
                    failures.append(error)
                    print('QUARANTINE',json.dumps(error,ensure_ascii=False),flush=True)
            save_report()
            if mode=='incremental' and streak>=overlap:
                complete=True;break
            if i+1<pages and forward is None:
                raise RuntimeError('No forward source pagination link before acceptance boundary; catalog unchanged')
            if next_link is not None:offset,parameter=next_link
        if failures:raise RuntimeError(f'{len(failures)} unresolved article(s); catalog unchanged; inspect quarantine evidence')
        if mode=='incremental' and not complete:
            raise RuntimeError('Known-page overlap not reached; increase --pages or run explicit backfill; catalog unchanged')
        if new:
            if path.read_bytes()!=original:raise RuntimeError('catalog changed during crawl')
            with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
                tmp=f.name;f.write(original);f.write(b'\n' if original and not original.endswith(b'\n') else b'');f.write(''.join(json.dumps(a,ensure_ascii=False)+'\n' for a in new).encode())
            os.replace(tmp,path)
        return len(new)
    finally:
        save_report()

def write_status(path,count,mode,scheme,now=None):
    """Record successful checks, including no-change checks; preserve last data update."""
    stamp=(now or datetime.now(timezone.utc)).isoformat()
    previous=json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    status={'last_checked_utc':stamp,
            'last_data_update_utc':stamp if count else previous.get('last_data_update_utc'),
            'new_articles':count,'mode':mode,'source_protocol':scheme,
            'status':'updated' if count else 'no_change'}
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent,mode='w',encoding='utf-8',delete=False) as tmp:
        json.dump(status,tmp,ensure_ascii=False,indent=2)
        tmp.write('\n')
    os.replace(tmp.name,path)
    return status

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--input',type=Path,default=Path('data/articles.jsonl'));p.add_argument('--pages',type=int,default=30);p.add_argument('--step',type=int,default=None,help='explicit offset increment; default follows source links');p.add_argument('--mode',choices=['incremental','backfill'],default='incremental');p.add_argument('--start-page',type=int,default=0);p.add_argument('--overlap',type=int,default=2);p.add_argument('--status',type=Path,default=Path('data/geo-crawl-status.json'));p.add_argument('--scheme',choices=['http','https'],default='http');p.add_argument('--evidence',type=Path,default=Path('_geo_crawl_evidence'));a=p.parse_args()
    if not 1<=a.pages<=100 or (a.step is not None and not 1<=a.step<=100) or (a.start_page and a.step is None) or a.start_page<0 or not 1<=a.overlap<=a.pages or (a.mode=='incremental' and a.start_page):p.error('invalid page configuration')
    count=crawl(a.input,a.pages,a.step,mode=a.mode,start_page=a.start_page,overlap=a.overlap,scheme=a.scheme,evidence=a.evidence)
    print('New articles:',count)
    write_status(a.status,count,a.mode,a.scheme)
