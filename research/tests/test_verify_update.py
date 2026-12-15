import json
import tempfile
import unittest
from pathlib import Path
from research.verify_update import verify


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
