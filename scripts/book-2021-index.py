"""Rebuild edition metadata only. The PDF stays outside the source tree."""
from pathlib import Path
import hashlib
import json
import re
import sys
import fitz

root = Path(__file__).resolve().parents[1]
pdf = Path(sys.argv[1])
digest = hashlib.sha256(pdf.read_bytes()).hexdigest()
assert digest == "ebda361474199505ca76b84192a1f0e9e3476ed46a16b132a4931bf719a627bd"
doc = fitz.open(pdf)
assert len(doc) == 188 and "978-5-87140-458-4" in doc[1].get_text()
names = dict(re.findall(r'"([A-Z][a-z]?)\|([^|]+)\|', (root/'src/content/elements.ts').read_text()))
legacy = json.loads((root/'src/content/book-index.json').read_text())
symbols = {s['start']: [e['symbol'] for e in s['elements']] for s in legacy['sections']}
# The third field identifies the corresponding set of elements (not an old page link).
# Notice the reordered platinum group and the separate author pages.
sections = [
    (1, "Титульный лист и выходные данные", None),
    (3, "Оглавление", None), (4, "Предисловие", None),
    (6, "Водород", 4), (10, "1 группа · щелочные металлы", 8),
    (16, "2 группа · Be, Mg и щелочноземельные металлы", 13),
    (22, "Бор", 18), (28, "Al, Ga, In, Tl", 25), (36, "Углерод", 32),
    (42, "Si, Ge, Sn, Pb", 38), (49, "Азот", 45), (58, "Фосфор", 56),
    (64, "As, Sb, Bi", 62), (72, "Кислород", 69), (75, "S, Se, Te", 72),
    (85, "17 группа · галогены", 83), (94, "18 группа · инертные газы", 90),
    (98, "3 группа · Sc, Y, La, Ac", 94), (102, "Лантаноиды", 97),
    (113, "Актиноиды", 106), (123, "4 группа · Ti, Zr, Hf", 115),
    (129, "5 группа · V, Nb, Ta", 121), (137, "6 группа · Cr, Mo, W", 128),
    (146, "7 группа · Mn, Tc, Re", 137), (154, "Fe, Co, Ni", 144),
    (164, "Платиноиды", 164), (174, "11 группа · Cu, Ag, Au", 153),
    (180, "12 группа · Zn, Cd, Hg", 159), (186, "Литература", None),
    (187, "Об авторах и издании", None),
]
def norm(value):
    return ' '.join(value.lower().replace("ё","е").replace("йод","иод").split()).strip(' .:')

headings = []
for number, page in enumerate(doc, 1):
    for block in page.get_text("dict", flags=0)["blocks"]:
        for line in block["lines"]:
            for span in line["spans"]:
                if 'Bold' in span['font'] and span['bbox'][1] > 28:
                    headings.append((number, norm(span['text']), round(span['bbox'][1]/page.rect.height, 4)))

toc = norm(re.sub(r'\.{3,}', ' ', doc[2].get_text()))
entries = []
for i,(start,title,old_group) in enumerate(sections):
    end = sections[i+1][0]-1 if i+1<len(sections) else len(doc)
    if 6<=start<=186:
        label = norm(title.split(' · ')[0])
        # The printed contents lists nitrogen at 48. Its actual bold heading is on 49.
        printed = 48 if title == "Азот" else start
        assert f'{label} {printed}' in toc, (title,start)
        assert any(p == start and h == label for p,h,y in headings), (start,title)
        assert label in norm(doc[start-1].get_text()), (start,title)
    elements = []
    for symbol in symbols.get(old_group, []):
        name = norm(names[symbol])
        target = next(((p,y) for p,h,y in headings if start<=p<=end and name in h.split(' и ')), None)
        assert target, (symbol, name)
        elements.append(dict(symbol=symbol, page=target[0], y=target[1]))
    entries.append(dict(title=title,start=start,end=end,elements=elements))
result = dict(digest=digest,pages=len(doc),sections=entries)
assert sum(len(s['elements']) for s in entries)==99
(root/'src/content/book-2021-index.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(f"{len(doc)} pages, {len(entries)} sections, 99 element anchors")
