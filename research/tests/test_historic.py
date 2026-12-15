import unittest
from research.normalize import normalize


class HistoricalBulletins(unittest.TestCase):
    def test_split_markup_and_midnight(self):
        r = normalize({'raw_text': 'Vào hồi 17 giờ 41 phút 19 g iây (giờ GMT) ngày 05 tháng 10 năm 2025 '
                       'tức 00 giờ 41 p hút 19 giây (giờ Hà Nội) ngày 06 tháng 10 năm 2025 '
                       'tọa độ (14.220 đ ộ vĩ Bắc, 108.345 độ kinh Đông), độ sâu chấn tiêu khoảng 8 .1 k m. '
                       'Cấp độ rủi ro thiên tai cấp 0.'},1)
        self.assertEqual(r['event_time_hanoi'],'2025-10-06T00:41:19+07:00')
        self.assertEqual((r['latitude'],r['longitude'],r['depth_km'],r['risk_level']),(14.22,108.345,8.1,0))

    def test_hanoi_only_date_and_minute_precision(self):
        r = normalize({'raw_text':'Vào hồi 19 giờ 01 phút (giờ GMT) tức 02 giờ 01 phút (giờ Hà Nội) ngày 1 tháng 1 năm 2012'},1)
        self.assertEqual(r['event_time_utc'],'2011-12-31T19:01Z')
        self.assertIn('minute_precision',r['quality_flags'])

    def test_conflict_no_publication_substitution(self):
        r = normalize({'published_date':'2025-04-04','raw_text':'Vào hồi 14 giờ 44 phút 59 giây (giờ GMT) ngày 04 tháng 4 năm 2025 tức 21 giờ 44 phút 59 giây (giờ Hà Nội) ngày 05 tháng 4 năm 2025'},1)
        self.assertIsNone(r['event_time_utc'])
        self.assertIn('time_conflict',r['quality_flags'])

    def test_english_legacy(self):
        r=normalize({'raw_text':'An earthquake occurred at 18:14:33 Hanoi Time (GMT+7) on Friday, April 22, 2022, with a magnitute of 3.1, focal depth about 8.2 km. The epicenter was located (22.024 0 N, 103.425 0 E)'},1)
        self.assertEqual((r['event_time_utc'],r['latitude'],r['longitude'],r['magnitude'],r['depth_km']),('2022-04-22T11:14:33Z',22.024,103.425,3.1,8.2))

    def test_ambiguous_latitude_and_review(self):
        self.assertIsNone(normalize({'raw_text':'14,.834° vĩ Bắc'},1)['latitude'])
        r=normalize({'item_id':'551','raw_text':'Seiscomp M=5,4 bắc Peru'},1)
        self.assertIsNone(r['magnitude'])
        self.assertIn('review_required',r['quality_flags'])
