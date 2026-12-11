"""Rebuild references only, using the supplied edition: python scripts/book-index.py FILE.pdf"""
from pathlib import Path
import hashlib
import json
import re
import sys
import fitz

root = Path(__file__).resolve().parents[1]
pdf = Path(sys.argv[1])
doc = fitz.open(pdf)
names = dict(re.findall(r'"([A-Z][a-z]?)\|([^|]+)\|', (root/'src/content/elements.ts').read_text()))
chapters = [
    (1, "Оглавление", ""), (3, "Предисловие", ""),
    (4, "Водород", "H"), (8, "Щелочные металлы", "Li Na K Rb Cs"),
    (13, "Be, Mg и щелочноземельные металлы", "Be Mg Ca Sr Ba"), (18, "Бор", "B"),
    (25, "Al, Ga, In, Tl", "Al Ga In Tl"), (32, "Углерод", "C"),
    (38, "Si, Ge, Sn, Pb", "Si Ge Sn Pb"), (45, "Азот", "N"),
    (56, "Фосфор", "P"), (62, "As, Sb, Bi", "As Sb Bi"),
    (69, "Кислород", "O"), (72, "S, Se, Te", "S Se Te"),
    (83, "Галогены", "F Cl Br I"), (90, "Инертные газы", "He Ne Ar Kr Xe Rn"),
    (94, "Sc, Y, La, Ac", "Sc Y La Ac"),
    (97, "Лантаниды", "Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu"),
    (106, "Актиниды", "Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr"),
    (115, "Ti, Zr, Hf", "Ti Zr Hf"), (121, "V, Nb, Ta", "V Nb Ta"),
    (128, "Cr, Mo, W", "Cr Mo W"), (137, "Mn, Tc, Re", "Mn Tc Re"),
    (144, "Fe, Co, Ni", "Fe Co Ni"), (153, "Cu, Ag, Au", "Cu Ag Au"),
    (159, "Zn, Cd, Hg", "Zn Cd Hg"), (164, "Платиноиды", "Ru Rh Pd Os Ir Pt"),
    (174, "Сокращённые обозначения лигандов", ""), (175, "Список используемой литературы", ""),
]
def norm(value):
    return value.strip().lower().replace('ё','е').replace('йод','иод')

headings = []
for number, page in enumerate(doc, 1):
    for block in page.get_text("dict", flags=0)["blocks"]:
        for line in block["lines"]:
            for span in line["spans"]:
                if 'Bold' in span['font']:
                    headings.append((number, norm(span['text']).rstrip(': '), round(span['bbox'][1]/page.rect.height, 4)))

sections = []
for i,(start,title,symbols) in enumerate(chapters):
    end = chapters[i+1][0]-1 if i+1<len(chapters) else len(doc)
    assert norm(title) in norm(doc[start-1].get_text()), (start,title)
    elements = []
    for symbol in symbols.split():
        name = norm(names[symbol])
        target = next(((p,y) for p,h,y in headings if start<=p<=end and name in h.split(' и ')), None)
        assert target, (symbol, name)
        elements.append(dict(symbol=symbol, page=target[0], y=target[1]))
    sections.append(dict(title=title,start=start,end=end,elements=elements))
result = dict(digest=hashlib.sha256(pdf.read_bytes()).hexdigest(),pages=len(doc),sections=sections)
(root/'src/content/book-index.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(f"{len(doc)} pages, {len(sections)} sections, {sum(len(s['elements']) for s in sections)} elements")
