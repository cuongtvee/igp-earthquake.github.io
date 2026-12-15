"""Fail-closed checks for an append-only update of the IGP article catalog."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlparse
if __package__:
    from .normalize import translation_key, is_english
else:
    from normalize import translation_key, is_english

ITEM = re.compile(r'/tin-dong-dat/item/(\d+)(?:[-/]|$)')


def identities(row):
    ids = set()
    if row.get('item_id') is not None:
        ids.add(str(row['item_id']))
    url = row.get('article_url') or ''
    p = urlparse(url)
    if p.hostname == 'igp-vast.vn':
        m = ITEM.search(p.path)
        if m:
            ids.add(m[1])
    return ids


def verify(before, after, before_quality=None, after_quality=None):
    a, b = before.read_bytes(), after.read_bytes()
    if not b.startswith(a):
        raise ValueError('Historical bytes changed')
    tail = b[len(a):]
    if a and not a.endswith(b'\n') and tail and not tail.startswith(b'\n'):
        raise ValueError('Append does not start on a new line')
    old = [json.loads(line) for line in a.decode('utf-8').splitlines() if line.strip()]
    new = [json.loads(line) for line in tail.decode('utf-8').splitlines() if line.strip()]
    known = set().union(*(identities(row) for row in old))
    for row in new:
        ids = identities(row)
        url = urlparse(row.get('article_url') or '')
        m = ITEM.search(url.path)
        if len(ids) != 1 or url.scheme not in ('http','https') or url.netloc != 'igp-vast.vn' or not m or str(row.get('item_id')) != m[1]:
            raise ValueError('Invalid or conflicting new article identity')
        if ids & known:
            raise ValueError('Duplicate appended article identity')
        known.update(ids)
    result = {'before_sha256': hashlib.sha256(a).hexdigest(),
              'after_sha256': hashlib.sha256(b).hexdigest(),
              'before_records': len(old), 'added_records': len(new),
              'after_records': len(old)+len(new), 'historical_bytes_preserved': True}
    if (before_quality is None) != (after_quality is None):
        raise ValueError('Both quality reports are required together')
    if before_quality is not None:
        q0, q1 = (json.loads(p.read_text(encoding='utf-8')) for p in (before_quality, after_quality))
        for q, digest, count in ((q0,result['before_sha256'],len(old)),(q1,result['after_sha256'],len(old)+len(new))):
            if q['input_sha256'] != digest or q['input_records'] != count or q['invalid_records'] != 0:
                raise ValueError('Quality report does not match input or contains invalid records')
        previous = {r['item_id'] for r in q0['duplicates'] if r.get('reason') == 'translation'}
        current = {r['item_id'] for r in q1['duplicates'] if r.get('reason') == 'translation'}
        translations = current - previous
        if translations:
            vietnamese = {translation_key(r) for r in old + new if not is_english(r)} - {None}
            confirmed = {r.get('item_id') for r in old + new if is_english(r)
                         and translation_key(r) in vietnamese}
            if not translations <= confirmed:
                raise ValueError('Unconfirmed translation')
        added_events = len(new) - len(translations)
        if added_events < 0 or not previous <= current or q1['unique_records'] != q0['unique_records']+added_events or q1['duplicate_records'] != q0['duplicate_records']+len(translations):
            raise ValueError('Unexpected normalized identity changes')
        if q1['mapped_records'] != q0['mapped_records']+added_events:
            raise ValueError('New records missing valid mapped coordinates or existing mappings changed')
        result['added_events'] = added_events
        result['translation_ids'] = sorted(translations)
        result['quality_gate_pass'] = True
        result['before_unique'] = q0['unique_records']
        result['after_unique'] = q1['unique_records']
    return result


def main():
    p=argparse.ArgumentParser()
    p.add_argument('before',type=Path)
    p.add_argument('after',type=Path)
    p.add_argument('--before-quality',type=Path)
    p.add_argument('--after-quality',type=Path)
    p.add_argument('--report',type=Path)
    a=p.parse_args()
    result=verify(a.before,a.after,a.before_quality,a.after_quality)
    output=json.dumps(result,ensure_ascii=False,indent=2)+'\n'
    if a.report: a.report.write_text(output,encoding='utf-8')
    print(output,end='')


if __name__=='__main__':
    main()
