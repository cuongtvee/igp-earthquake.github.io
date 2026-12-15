import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from crawl import links,article
class CrawlerTest(unittest.TestCase):
 def test_links(self):
  self.assertEqual(links('<a href="/index.php/vi/tin-dong-dat/item/4920-test">a</a><a href="https://evil.test/tin-dong-dat/item/3-x">b</a>'),{'4920':'http://igp-vast.vn/index.php/vi/tin-dong-dat/item/4920-test'})
 def test_article(self):
  r=article('<p>Vào hồi 22 giờ 34 phút 18 giây (giờ GMT) ngày 10 tháng 5 năm 2026, một trận động đất có độ lớn M = 2.6 xảy ra tại tọa độ 14.757° vĩ Bắc – 108.287° kinh Đông, độ sâu chấn tiêu khoảng 8.1 km. Động đất xảy ra tại khu vực xã Măng Đen, tỉnh Quảng Ngãi. Cấp độ rủi ro thiên tai: 0.</p>','https://igp-vast.vn/index.php/vi/tin-dong-dat/item/4920-test','4920');self.assertEqual(r['event']['magnitude'],2.6);self.assertEqual(r['event']['event_time_hanoi'],'2026-05-11T05:34:18+07:00');self.assertEqual(r['event']['latitude'],14.757)
 def test_reject_unknown(self):
  with self.assertRaises(ValueError):article('<p>Unknown</p>','https://igp-vast.vn/x','1')

from unittest.mock import patch
from tempfile import TemporaryDirectory
import json
from crawl import crawl

class IncrementalTest(unittest.TestCase):
 def setUp(self):
  self.tmp=TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
  self.path=Path(self.tmp.name)/'articles.jsonl'; self.path.write_text('\n'.join(json.dumps({'item_id':i}) for i in ('1','2','3'))+'\n')
  self.original=self.path.read_bytes()
 def run_mock(self,listing,**kwargs):
  def fake_fetch(url,robots):
   if 'limitstart=' in url:
    i=int(url.split('=')[-1])//10
    return ''.join(f'<a href="/index.php/vi/tin-dong-dat/item/{v}-test">x</a>' for v in listing[i])
   return 'article'
  with patch('crawl.RobotFileParser') as rp, patch('crawl.fetch',side_effect=fake_fetch), patch('crawl.article',side_effect=lambda html,url,item:{'item_id':item,'article_url':url}):
   return crawl(self.path,step=10,**kwargs)
 def test_overlap_stops_and_is_idempotent(self):
  pages=[['4','5'],['1','2'],['3']]
  self.assertEqual(self.run_mock(pages,pages=3),2)
  self.assertTrue(self.path.read_bytes().startswith(self.original))
  saved=self.path.read_bytes();self.assertEqual(self.run_mock(pages,pages=3),0);self.assertEqual(self.path.read_bytes(),saved)
 def test_cap_without_overlap_does_not_write(self):
  with self.assertRaisesRegex(RuntimeError,'overlap'):
   self.run_mock([['4'],['5']],pages=2)
  self.assertEqual(self.path.read_bytes(),self.original)
 def test_backfill_explicit_range(self):
  self.assertEqual(self.run_mock([[],['4'],['5']],pages=2,mode='backfill',start_page=1),2)
 def test_repeated_page_fails_closed(self):
  with self.assertRaisesRegex(RuntimeError,'Repeated'):
   self.run_mock([['4'],['4']],pages=2)
  self.assertEqual(self.path.read_bytes(),self.original)
 def test_missing_id_known_url(self):
  self.path.write_text(json.dumps({'article_url':'http://igp-vast.vn/index.php/vi/tin-dong-dat/item/4-test'})+'\n'+self.original.decode())
  self.assertEqual(self.run_mock([['4'],['1']],pages=2),0)
 def test_article_metadata(self):
  html='<meta property="og:title" content="Thông báo tin động đất ngày 10 tháng 5"><meta property="article:published_time" content="2026-05-10T23:00:00+07:00"><p>Vào hồi 22 giờ 34 phút 18 giây (giờ GMT) ngày 10 tháng 5 năm 2026, một trận động đất có độ lớn M = 2.6 xảy ra tại tọa độ 14.757° vĩ Bắc – 108.287° kinh Đông.</p>'
  r=article(html,'https://igp-vast.vn/index.php/vi/tin-dong-dat/item/4-test','4')
  self.assertEqual((r['title'],r['published_date'],r['slug']),('Thông báo tin động đất ngày 10 tháng 5','2026-05-10','test'))

class ProtocolAndStatusTest(unittest.TestCase):
 def test_protocol_is_explicit(self):
  html='<a href="https://igp-vast.vn/index.php/vi/tin-dong-dat/item/7-test">x</a>'
  self.assertEqual(links(html)['7'],'http://igp-vast.vn/index.php/vi/tin-dong-dat/item/7-test')
  self.assertEqual(links(html,'https://igp-vast.vn/index.php/vi/tin-dong-dat')['7'],'https://igp-vast.vn/index.php/vi/tin-dong-dat/item/7-test')
 def test_status_no_change_preserves_last_update(self):
  from crawl import write_status
  from datetime import datetime,timezone
  with TemporaryDirectory() as tmp:
   p=Path(tmp)/'status.json'
   t1=datetime(2026,12,15,0,tzinfo=timezone.utc);t2=datetime(2026,12,15,6,tzinfo=timezone.utc)
   self.assertIsNone(write_status(p,0,'incremental','http',t1)['last_data_update_utc'])
   a=write_status(p,2,'incremental','http',t1)
   b=write_status(p,0,'incremental','http',t2)
   self.assertEqual(b['last_data_update_utc'],a['last_data_update_utc'])
   self.assertEqual(b['last_checked_utc'],t2.isoformat())
   self.assertEqual(b['status'],'no_change')
   self.assertEqual(json.loads(p.read_text()),b)

class RobustCrawlerTest(unittest.TestCase):
 def test_source_offsets(self):
  from crawl import next_offset,BASE
  html='<a href="?limitstart=12">3</a><a href="?limitstart=6">2</a><a href="https://evil.test/index.php/vi/tin-dong-dat?limitstart=1">bad</a>'
  self.assertEqual(next_offset(html,BASE,0),6)
  self.assertEqual(next_offset(html,BASE,6),12)
  self.assertIsNone(next_offset(html,BASE,12))

 def test_time_variants(self):
  from crawl import event_time
  for text in ('Vào hồi 22:34:18 (UTC), ngày 10/05/2026',
               'Hồi 22 giờ 34 phút 18 giây ngày 10 tháng 5 năm 2026 (giờ GMT)',
               'Vào hồi 05:34:18 (giờ Hà Nội) ngày 11/05/2026',
               'Vào hồi 05:34:18 (UTC+7) ngày 11/05/2026'):
   self.assertEqual(event_time(text)[0].isoformat(),'2026-05-10T22:34:18+00:00')
  self.assertEqual(event_time('Vào hồi 22:34:18.125 (GMT) ngày 10/05/2026')[0].microsecond,125000)

 def test_no_invented_timezone_or_seconds(self):
  from crawl import event_time
  for text in ('Vào hồi 22:34:18 ngày 10/05/2026','Vào hồi 22:34 (GMT) ngày 10/05/2026'):
   with self.assertRaises(ValueError):event_time(text)

 def test_conflicting_times(self):
  from crawl import event_time
  with self.assertRaisesRegex(ValueError,'conflicting'):
   event_time('Vào hồi 22:34:18 (GMT) ngày 10/05/2026. Vào hồi 23:34:18 (GMT) ngày 10/05/2026')

 def test_auto_pagination_and_quarantine(self):
  with TemporaryDirectory() as tmp:
   root=Path(tmp);p=root/'input.jsonl';p.write_text('{"item_id":"1"}\n{"item_id":"2"}\n');original=p.read_bytes()
   def listing(ids,next_):
    return ''.join(f'<a href="/index.php/vi/tin-dong-dat/item/{i}-test">x</a>' for i in ids)+(f'<a href="?limitstart={next_}">next</a>' if next_ is not None else '')
   pages={0:listing(['3','4'],6),6:listing(['1'],12),12:listing(['2'],None)}
   def fake_fetch(url,robots):
    if 'limitstart=' in url:return pages[int(url.split('=')[-1])]
    return '<p>unrecognized source bulletin</p>'
   def fake_article(html,url,item):
    if item=='3':raise ValueError('unknown time')
    return {'item_id':item,'article_url':url}
   with patch('crawl.RobotFileParser'),patch('crawl.fetch',side_effect=fake_fetch),patch('crawl.article',side_effect=fake_article):
    with self.assertRaisesRegex(RuntimeError,'unresolved'):crawl(p,pages=3,evidence=root/'evidence')
   self.assertEqual(p.read_bytes(),original)
   report=json.loads((root/'evidence/crawl-report.json').read_text())
   self.assertEqual([r['offset'] for r in report['pages']],[0,6,12])
   self.assertEqual(report['parsed_records'],1)
   self.assertTrue(report['known_overlap_reached'])
   self.assertEqual(report['failures'][0]['item_id'],'3')
   self.assertTrue((root/'evidence/failed-3.html').exists())

 def test_missing_forward_link_fails_closed(self):
  with TemporaryDirectory() as tmp:
   p=Path(tmp)/'input.jsonl';p.write_text('{"item_id":"1"}\n')
   original=p.read_bytes()
   with patch('crawl.RobotFileParser'),patch('crawl.fetch',return_value='<a href="/index.php/vi/tin-dong-dat/item/1-test">x</a>'):
    with self.assertRaisesRegex(RuntimeError,'forward source pagination'):crawl(p,pages=3)
   self.assertEqual(p.read_bytes(),original)

class TimeoutTest(unittest.TestCase):
    @patch('crawl.time.sleep')
    def test_timeout_recovery_and_limits(self, sleep):
        from crawl import fetch, URLError, BASE
        from unittest.mock import Mock, call
        robots = Mock()
        robots.crawl_delay.return_value = 3
        timeout = URLError(TimeoutError('timed out'))
        with patch('crawl.read_page', side_effect=[timeout, TimeoutError(), 'ok']):
            self.assertEqual(fetch(BASE, robots), 'ok')
            self.assertEqual(sleep.call_args_list, [call(3), call(6), call(12)])
        with patch('crawl.read_page', side_effect=timeout) as read:
            with self.assertRaises(URLError):
                fetch(BASE, robots)
            self.assertEqual(read.call_count, 3)
        with patch('crawl.read_page', side_effect=URLError('denied')) as read:
            with self.assertRaises(URLError):
                fetch(BASE, robots)
            read.assert_called_once()


class EnglishBulletinTest(unittest.TestCase):
    # Reduced from IGP 5225, quarantined in run 49501394221.
    body = ('An earthquake occurred at 19:42:36 local time (GMT+7) on October 13, 2026, '
            'with a magnitude of 3.7 and a focal depth of about 8.1 km. '
            'The epicenter was located at (14.739°N, 108.311°E) in Kon Plong Commune, '
            'Quang Ngai Province. The level of disaster risk is 0.')

    def parse(self, body):
        return article(f'<h2>IES earthquake report</h2><p>{body}</p>',
                       'http://igp-vast.vn/index.php/vi/tin-dong-dat/item/5225-report', '5225')

    def test_english_report(self):
        row = self.parse(self.body)
        self.assertEqual(row['title'], 'IES earthquake report')
        self.assertEqual(row['event'], {
            'event_time_gmt': '2026-10-13T12:42:36Z',
            'event_time_hanoi': '2026-10-13T19:42:36+07:00',
            'magnitude': 3.7, 'depth_km': 8.1, 'latitude': 14.739, 'longitude': 108.311,
            'location_text': 'Kon Plong Commune, Quang Ngai Province', 'risk_level': 0,
        })

    def test_rollover(self):
        row = self.parse(self.body.replace('19:42', '01:42').replace('October 13', 'January 1'))
        self.assertEqual(row['event']['event_time_gmt'], '2025-12-31T18:42:36Z')

    def test_reject_ambiguous_or_invalid(self):
        for body in (self.body.replace('(GMT+7)', ''), self.body.replace('GMT+7', 'GMT+8'),
                     self.body.replace('14.739', '94.739'), self.body.replace('°E', ''),
                     self.body + ' ' + self.body.replace('19:42', '20:42')):
            with self.subTest(body=body), self.assertRaises(ValueError):
                self.parse(body)


class K2PaginationRegression(unittest.TestCase):
 def test_live_k2_markup(self):
  from crawl import next_page,BASE
  html='<link href="http://igp-vast.vn/index.php/vi/tin-dong-dat?limitstart=0"><div class="k2Pagination"><ul><li><a class="pagenav" href="/index.php/vi/tin-dong-dat?start=12">3</a></li><li class="pagination-next"><a class="pagenav" href="/index.php/vi/tin-dong-dat?start=6">Trang sau</a></li><li class="pagination-end"><a href="/index.php/vi/tin-dong-dat?start=2418">End</a></li></ul></div>'
  self.assertEqual(next_page(html,BASE,0),(6,'start'))

 def test_requests_use_advertised_parameter(self):
  from crawl import BASE
  with TemporaryDirectory() as tmp:
   p=Path(tmp)/'input.jsonl';p.write_text('{"item_id":"1"}\n{"item_id":"2"}\n')
   original=p.read_bytes();requested=[]
   pages={BASE+'?limitstart=0':('3',6),BASE+'?start=6':('1',12),BASE+'?start=12':('2',None)}
   def fetch_page(url,robots):
    if url in pages:
     requested.append(url);item,offset=pages[url]
     return f'<a href="/index.php/vi/tin-dong-dat/item/{item}-test">x</a>'+(f'<a href="?start={offset}">next</a>' if offset is not None else '')
    if 'item/3-' in url:return '<p>bulletin</p>'
    raise AssertionError('Unexpected URL '+url)
   with patch('crawl.RobotFileParser'),patch('crawl.fetch',side_effect=fetch_page),patch('crawl.article',return_value={'item_id':'3'}):
    self.assertEqual(crawl(p,pages=3),1)
   self.assertEqual(requested,list(pages))
   self.assertTrue(p.read_bytes().startswith(original))
