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
   return crawl(self.path,**kwargs)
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
