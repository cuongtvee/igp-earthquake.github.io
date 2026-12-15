"""Conservative incremental IGP catalog collector. Never rewrites existing records."""
import argparse, json, re, time, os, tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen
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

def article(html,url,item):
    page=parse(html); text=' '.join(''.join(page.text).split()); match=re.search(r'Vào hồi\s+(\d+)\s+giờ\s+(\d+)\s+phút\s+(\d+)\s+giây\s*\(giờ GMT\)\s*ngày\s+(\d+)\s+tháng\s+(\d+)\s+năm\s+(\d+)',text,re.I)
    if not match: raise ValueError('unrecognized GMT time')
    h,mi,s,d,mo,y=map(int,match.groups()); dt=datetime(y,mo,d,h,mi,s,tzinfo=timezone.utc)
    # Limit extraction to bulletin text, not surrounding navigation.
    raw=text[match.start():];raw=re.split(r'BẢN ĐỒ CHẤN TÂM',raw,flags=re.I)[0]
    titles=[page.meta.get('og:title',''),*page.headings]; title=next((v for v in titles if re.search(r'thông báo (?:tin )?động đất',v,re.I)),None)
    published=page.meta.get('article:published_time')
    try: published=datetime.fromisoformat(published.replace('Z','+00:00')).date().isoformat() if published else None
    except ValueError: published=None
    row={'source':'igp-vast.vn','item_id':item,'article_url':url,'slug':urlparse(url).path.rsplit('/',1)[-1].partition('-')[2] or None,'title':title,'published_date':published,'event':{'event_time_gmt':dt.isoformat().replace('+00:00','Z'),'event_time_hanoi':dt.astimezone(timezone(timedelta(hours=7))).isoformat()},'raw_text':raw,'images':[]}
    n=normalize(row,1)
    if any(n[k] is None for k in ('magnitude','latitude','longitude')):raise ValueError('unrecognized seismic fields')
    for k in ('magnitude','latitude','longitude','depth_km','location_text','risk_level'):row['event'][k]=n[k]
    return row

def fetch(url,robots):
    if not robots.can_fetch(AGENT,url):raise RuntimeError('robots.txt disallows '+url)
    time.sleep(max(2,robots.crawl_delay(AGENT) or 0))
    with urlopen(Request(url,headers={'User-Agent':AGENT}),timeout=30) as r:
        if (urlparse(r.geturl()).scheme,urlparse(r.geturl()).netloc)!=(urlparse(url).scheme,'igp-vast.vn'):raise RuntimeError('unexpected source origin redirect')
        data=r.read(4_000_001)
        if len(data)>4_000_000:raise RuntimeError('response too large')
        return data.decode(r.headers.get_content_charset() or 'utf-8',errors='strict')

def crawl(path,pages=30,step=10,*,mode='incremental',start_page=0,overlap=2,scheme='http'):
    if scheme not in ('http','https'):raise ValueError('unsupported source protocol')
    base=BASE.replace('http://',scheme+'://',1)
    original=path.read_bytes();known=set()
    for line in original.decode('utf-8').splitlines():
        if not line.strip():continue
        a=json.loads(line)
        if a.get('item_id') is not None:known.add(str(a['item_id']))
        m=ITEM.search(urlparse(a.get('article_url') or '').path)
        if m:known.add(m[1])
    new=[];seen=set();streak=0;previous=None;complete=False
    robots=RobotFileParser(scheme+'://igp-vast.vn/robots.txt');robots.read()
    for i in range(start_page,start_page+pages):
        found=links(fetch(f'{base}?limitstart={i*step}',robots),base)
        if not found:raise RuntimeError('No article links found; listing parser or end of archive requires review')
        print(f'Listing page {i}: {len(found)} IDs, {sum(item not in known for item in found)} unknown',flush=True)
        signature=frozenset(found)
        if signature==previous:raise RuntimeError('Repeated listing page; pagination requires review')
        previous=signature
        streak=streak+1 if set(found)<=known else 0
        for item,url in found.items():
            if item in known or item in seen:continue
            seen.add(item);new.append(article(fetch(url,robots),url,item))
        if mode=='incremental' and streak>=overlap:
            complete=True;break
    if mode=='incremental' and not complete:
        raise RuntimeError('Known-page overlap not reached; increase --pages or run explicit backfill; catalog unchanged')
    if new:
        if path.read_bytes()!=original:raise RuntimeError('catalog changed during crawl')
        with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
            tmp=f.name;f.write(original);f.write(b'\n' if original and not original.endswith(b'\n') else b'');f.write(''.join(json.dumps(a,ensure_ascii=False)+'\n' for a in new).encode())
        os.replace(tmp,path)
    return len(new)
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
    p=argparse.ArgumentParser();p.add_argument('--input',type=Path,default=Path('data/articles.jsonl'));p.add_argument('--pages',type=int,default=30);p.add_argument('--step',type=int,default=10);p.add_argument('--mode',choices=['incremental','backfill'],default='incremental');p.add_argument('--start-page',type=int,default=0);p.add_argument('--overlap',type=int,default=2);p.add_argument('--status',type=Path,default=Path('data/geo-crawl-status.json'));p.add_argument('--scheme',choices=['http','https'],default='http');a=p.parse_args()
    if not 1<=a.pages<=100 or not 1<=a.step<=100 or a.start_page<0 or not 1<=a.overlap<=a.pages or (a.mode=='incremental' and a.start_page):p.error('invalid page configuration')
    count=crawl(a.input,a.pages,a.step,mode=a.mode,start_page=a.start_page,overlap=a.overlap,scheme=a.scheme)
    print('New articles:',count)
    write_status(a.status,count,a.mode,a.scheme)
