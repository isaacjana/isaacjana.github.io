"""Rebuilds the stroke data and the Chinese font after the course changes.

    npm pack hanzi-writer-data @free-fonts/lxgw-wenkai-gb   (then unpack both)
    pip install fonttools brotli
    python3 tools/build.py <hanzi-writer-data folder> <lxgw-wenkai-gb folder>

Run `node tools/check.mjs` afterwards.
"""
import glob, json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
strokes_dir, font_dir = sys.argv[1:3]

def hanzi(text):
    return {c for c in text if '\u2e80' <= c <= '\u2fdf' or '\u3400' <= c <= '\u9fff'}

shown = hanzi(''.join(open(f, encoding='utf-8').read() for f in glob.glob(f'{ROOT}/js/*.js') if not f.endswith('syllables.js')))

# Every character that is taught or glossed can be written, so each one needs its strokes.
course = open(f'{ROOT}/js/course-text.js', encoding='utf-8').read()
taught = set()
for line in course.split('\n'):
    line = line.strip()
    if line[:1] == '+': line = line[1:].strip()
    if re.match(r'^[\u4e00-\u9fff]+ [a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ ]+ \|', line): taught |= hanzi(line.split(' ')[0])
    if line[:1] == '=': taught |= hanzi(line)
taught |= set('优良中')  # the teacher's marks at the end of a lesson
chars, missing = {}, []
for c in sorted(taught):
    try: d = json.load(open(f'{strokes_dir}/{c}.json', encoding='utf-8'))
    except FileNotFoundError: missing.append(c); continue
    chars[c] = {k: d[k] for k in ('strokes', 'medians', 'radStrokes') if k in d}
if missing: sys.exit('No stroke data for ' + ''.join(missing))
notice = ('Stroke data from Make Me a Hanzi and hanzi-writer-data, derived from fonts (C) 1999 Arphic Technology Co., Ltd. '
          'Changed for this app: reduced to the characters it teaches and joined into one file. '
          'No warranty. May be copied and changed under the Arphic Public License: see ARPHICPL.TXT.')
with open(f'{ROOT}/data/strokes.json', 'w', encoding='utf-8') as f:
    json.dump({'notice': notice, 'chars': chars}, f, ensure_ascii=False, separators=(',', ':'))

wanted = shown | taught | set('，。？！、：；…“”（）《》·')
with tempfile.TemporaryDirectory() as tmp:
    parts = []
    for c in {ord(c) & ~0xff for c in wanted}:
        src = f'{font_dir}/fonts/LXGWWenKaiGB-500-{c:06x}.woff2'
        here = ''.join(x for x in wanted if ord(x) & ~0xff == c)
        out = f'{tmp}/{c:06x}.ttf'
        subprocess.run([sys.executable, '-m', 'fontTools.subset', src, f'--text={here}', f'--output-file={out}', '--no-hinting', '--layout-features='], check=True)
        parts.append(out)
    subprocess.run([sys.executable, '-m', 'fontTools.merge', *parts, f'--output-file={tmp}/all.ttf'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    from fontTools.ttLib import TTFont
    font = TTFont(f'{tmp}/all.ttf')
    lost = [c for c in wanted if ord(c) not in font.getBestCmap()]
    font.flavor = 'woff2'
    font.save(f'{ROOT}/fonts/wenkai.woff2')
print(len(chars), 'characters with strokes,', len(wanted), 'in the font', ('missing ' + ''.join(lost)) if lost else '')
