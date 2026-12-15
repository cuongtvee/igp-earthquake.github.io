import unittest
from pathlib import Path
from html.parser import HTMLParser
from research.build_site import add_research_navigation, RESEARCH_NAV


class LinkProbe(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.links.append(dict(attrs).get('href'))


class TestBuildNavigation(unittest.TestCase):
    def assert_navigation(self, original):
        built = add_research_navigation(original)
        self.assertEqual(built.replace('\n' + RESEARCH_NAV + '\n', '', 1), original)
        probe = LinkProbe()
        probe.feed(built)
        self.assertEqual(probe.links.count('research/map/'), 1)
        self.assertLess(built.index(RESEARCH_NAV), built.index('id="app"'))

    def test_html_in_export_script(self):
        html = '<html><head><script>const template = `<body>export</body>`;</script></head>\n<BODY class="legacy"><div id="app" v-cloak></div><script>const report = `<body>report</body>`;</script></BODY></html>'
        self.assert_navigation(html)
        self.assertIn('<body>report</body>', add_research_navigation(html))

    def test_real_legacy_index(self):
        path = Path(__file__).resolve().parents[2] / 'index.html'
        self.assert_navigation(path.read_text(encoding='utf-8'))

    def test_missing_body_rejected(self):
        with self.assertRaisesRegex(ValueError, 'body opening'):
            add_research_navigation('<html><head></head><script>const report = `<body>x</body>`;</script></html>')


if __name__ == '__main__':
    unittest.main()
