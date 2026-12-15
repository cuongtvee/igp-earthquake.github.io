"""Stage only v1 research assets; preserve the old static root if present."""
from pathlib import Path
from html.parser import HTMLParser
import shutil, json
from datetime import datetime, timezone

RESEARCH_NAV = '<nav aria-label="GEO Research" style="max-width:1440px;margin:0 auto;padding:12px 20px 0"><a href="research/map/" style="display:inline-block;color:#1d4ed8;background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:10px 14px;font-weight:600;text-decoration:none">GEO Research Platform v1.0 →</a></nav>'


class BodyOpening(HTMLParser):
    """Locate the actual body opening, not HTML literals in scripts."""
    def __init__(self):
        super().__init__()
        self.opening = None

    def handle_starttag(self, tag, attrs):
        if tag == 'body' and self.opening is None:
            self.opening = (*self.getpos(), len(self.get_starttag_text()))


def add_research_navigation(html):
    parser = BodyOpening()
    parser.feed(html)
    parser.close()
    if parser.opening is None:
        raise ValueError('Legacy index.html has no explicit body opening')
    line, col, length = parser.opening
    offset = sum(map(len, html.splitlines(keepends=True)[:line - 1])) + col + length
    # Insert outside Vue's #app, so navigation works even if Vue fails to load.
    return html[:offset] + '\n' + RESEARCH_NAV + '\n' + html[offset:]


def main():
    out=Path('_geo_site');shutil.rmtree(out,ignore_errors=True);out.mkdir()
    # Preserve legacy root assets and data, without publishing Git metadata or scripts.
    for p in Path('.').iterdir():
        if p.is_file() and p.suffix.lower() in {'.html','.css','.js','.mjs','.json','.png','.jpg','.svg','.ico','.webp'}:shutil.copy2(p,out/p.name)
    for name in ('data','assets','css','js','images'):
        if Path(name).is_dir():shutil.copytree(name,out/name)
    for name in ('map','data'):
        shutil.copytree(Path('research')/name,out/'research'/name,ignore=shutil.ignore_patterns('*.test.mjs','acceptance.mjs'))
    if not (out/'index.html').exists():
        (out/'index.html').write_text('<!doctype html><meta charset="utf-8"><title>GEO</title><a href="research/map/">GEO Research Platform</a>', encoding='utf-8')
    else:
        p=out/'index.html'
        p.write_text(add_research_navigation(p.read_text(encoding='utf-8')), encoding='utf-8')
    (out/'.nojekyll').touch()

    # Build metadata is distinct from the most recent successful data-changing crawl.
    rows=json.loads((out/'research/data/events.json').read_text())
    status=Path('data/geo-crawl-status.json')
    metadata={'built_at_utc':datetime.now(timezone.utc).isoformat(),'latest_event_utc':max((r['event_time_utc'] for r in rows if r['event_time_utc']),default=None),'last_data_update_utc':None}
    metadata.update(last_checked_utc=None,update_status='not_checked',new_articles=None,source_protocol=None)
    if status.is_file():
        state=json.loads(status.read_text(encoding='utf-8'))
        metadata.update(last_data_update_utc=state.get('last_data_update_utc'),
                        last_checked_utc=state.get('last_checked_utc'),
                        update_status=state.get('status','not_checked'),
                        new_articles=state.get('new_articles'),
                        source_protocol=state.get('source_protocol'))
    (out/'research/data/catalog-metadata.json').write_text(json.dumps(metadata,indent=2)+'\n',encoding='utf-8')


if __name__ == '__main__':
    main()
