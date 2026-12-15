import json, tempfile, unittest
from pathlib import Path
from research.normalize import normalize, build

class TestCatalog(unittest.TestCase):
    def test_timezone(self):
        r=normalize({'event':{'event_time_gmt':'2026-05-10T22:34:18Z','event_time_hanoi':'2026-05-11T05:34:18+00:00'}},1)
        self.assertEqual(r['event_time_hanoi'],'2026-05-11T05:34:18+07:00'); self.assertIn('hanoi_offset_corrected',r['quality_flags'])
    def test_local_only(self):
        self.assertEqual(normalize({'event':{'event_time_hanoi':'2026-05-11T05:34:18+00:00'}},1)['event_time_utc'],'2026-05-10T22:34:18Z')
    def test_extract(self):
        r=normalize({'raw_text':'Độ lớn M = 2,6; 14.757° vĩ Bắc – 108.287° kinh Đông, độ sâu chấn tiêu khoảng 8.1 km. Động đất xảy ra tại khu vực xã Măng Đen, tỉnh Quảng Ngãi. Cấp độ rủi ro thiên tai: 0.'},1)
        self.assertEqual((r['magnitude'],r['latitude'],r['longitude'],r['depth_km'],r['risk_level']),(2.6,14.757,108.287,8.1,0))
    def test_missing(self):
        r=normalize({'event':{'latitude':999,'magnitude':'NaN'}},1); self.assertIsNone(r['latitude']); self.assertIsNone(r['magnitude'])
    def test_conflict(self):
        r=normalize({'event':{'event_time_gmt':'2026-05-10T22:34:18Z','event_time_hanoi':'2026-05-11T06:34:18+07:00'}},1); self.assertIn('time_conflict',r['quality_flags'])
    def test_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp); a={'item_id':'1','article_url':'https://example.org/1','event':{'latitude':14,'longitude':108,'magnitude':2}}; b={**a,'event':{'latitude':14,'longitude':108,'magnitude':3}}; c={'item_id':'2'}
            src=p/'input'; src.write_text('\n'.join(map(json.dumps,[a,b,c]))+'\n{bad\n'); report=build(src,p/'out'); self.assertEqual((report['unique_records'],report['duplicate_records'],report['invalid_records'],report['mapped_records']),(2,1,1,1)); self.assertEqual(report['duplicates'][0]['conflicts'],['magnitude']); self.assertEqual(json.loads((p/'out/events.geojson').read_text())['features'][0]['geometry']['coordinates'],[108,14])
    def test_identity_bridge(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp); src=p/'input'; src.write_text('\n'.join(json.dumps({'item_id':i,'article_url':u}) for i,u in [('1','https://example.org/a'),('2','https://example.org/b'),('2','https://example.org/a')]))
            report=build(src,p/'out'); self.assertEqual((report['unique_records'],report['duplicate_records']),(1,2))
            row=json.loads((p/'out/events.json').read_text())[0]; self.assertEqual(row['source_lines'],[1,2,3]); self.assertIn('duplicate_conflict',row['quality_flags']); self.assertEqual(row['item_id'],'1')
            self.assertEqual(report['duplicates'][0]['item_id'],'2')
    def test_negative_coordinates(self):
        r=normalize({'event':{'latitude':-10,'longitude':-120}},1); self.assertEqual((r['latitude'],r['longitude']),(-10,-120))

if __name__=='__main__': unittest.main()
