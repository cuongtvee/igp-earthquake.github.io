import json
import tempfile
import unittest
from pathlib import Path
from research.verify_update import verify
from research.normalize import build


def record(i):
    return (json.dumps({'item_id':str(i),'article_url':f'https://igp-vast.vn/index.php/vi/tin-dong-dat/item/{i}-test'})+'\n').encode()


class TestUpdate(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.a=Path(tmp.name)/'a.jsonl'
        self.b=Path(tmp.name)/'b.jsonl'
        self.a.write_bytes(record(1)+record(2))

    def test_append(self):
        self.b.write_bytes(self.a.read_bytes()+record(3))
        self.assertEqual(verify(self.a,self.b)['added_records'],1)

    def test_translation_requires_exact_observation(self):
        event = dict(event_time_gmt='2026-10-13T12:42:36Z', latitude=14.739,
                     longitude=108.311, magnitude=3.7, depth_km=8.1)
        vi = dict(json.loads(record(5224)), source='igp-vast.vn', raw_text='Vào hồi 19', event=event)
        en = dict(json.loads(record(5225)), source='igp-vast.vn', language='en', event=event)
        before, after = self.a.parent/'before', self.a.parent/'after'
        build(self.a, before)
        for pair in ([en, vi], [vi, en], [vi, dict(en, event=dict(event, depth_km=8.2))],
                     [vi, dict(en, event=dict(event, depth_km=None))]):
            self.b.write_bytes(self.a.read_bytes() + ''.join(json.dumps(x)+'\n' for x in pair).encode())
            build(self.b, after)
            result = verify(self.a, self.b, before/'quality-report.json', after/'quality-report.json')
            self.assertEqual(result['added_records'], 2)
            if en in pair:
                self.assertEqual(result['translation_ids'], ['5225'])
                self.assertEqual(result['added_events'], 1)
                rows = json.loads((after/'events.json').read_text())
                row = next(r for r in rows if r['item_id']=='5224')
                self.assertEqual(row['source_lines'], [3,4])
                self.assertNotIn('duplicate_conflict', row['quality_flags'])
            else:
                self.assertEqual(result['added_events'], 2)

    def test_http_source(self):
        self.b.write_bytes(self.a.read_bytes()+record(3).replace(b'https://',b'http://'))
        self.assertEqual(verify(self.a,self.b)['added_records'],1)

    def test_no_change(self):
        self.b.write_bytes(self.a.read_bytes())
        self.assertEqual(verify(self.a,self.b)['added_records'],0)

    def test_rewrite_rejected(self):
        self.b.write_bytes(record(2))
        with self.assertRaisesRegex(ValueError,'Historical'):
            verify(self.a,self.b)

    def test_duplicate_rejected(self):
        self.b.write_bytes(self.a.read_bytes()+record(2))
        with self.assertRaisesRegex(ValueError,'Duplicate'):
            verify(self.a,self.b)

    def test_conflicting_id_rejected(self):
        self.b.write_bytes(self.a.read_bytes()+record(3).replace(b'item/3-',b'item/4-'))
        with self.assertRaisesRegex(ValueError,'identity'):
            verify(self.a,self.b)


if __name__=='__main__':
    unittest.main()
