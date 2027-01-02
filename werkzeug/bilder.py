"""Schneidet die gemalten Bilder der App frei: python werkzeug/bilder.py (braucht Pillow, numpy und opencv-python)

Quellen: werkzeug/bilder/*.webp und das App-Bild werkzeug/symbol.webp (Hand mit Stab). Ziel: src/bilder/*.webp mit
durchsichtigem Grund. Gemalt mit Z-Image-Turbo (Apache 2.0), Seeds 11 (Liederbuch), 12 (Stimmgabel), 13 (Pult),
14 (Metronom), 21 (Kalender). Gemeinsame Eingabe: "Painterly oil painting with visible brush strokes, <Gegenstand>. Complete object,
centered, nothing cut off, warm light from the upper left, isolated on a plain uniform solid dark navy blue background,
no text, no letters".
"""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HIER = Path(__file__).resolve().parent
ZIEL = HIER.parent / 'src/bilder'
ZIEL.mkdir(exist_ok=True)


def frei(quelle, name, rahmen, breite, sicher_grund=(), sicher_drin=(), schwelle=30):
    """rahmen: Ausschnitt um den Gegenstand (links, oben, rechts, unten); sicher_grund: Rechtecke, die sicher Hintergrund
    sind; sicher_drin: Vielecke, die sicher zum Gegenstand gehören (dunkle Stellen, die dem Grund gleichen)"""
    bild = cv2.cvtColor(np.array(Image.open(quelle).convert('RGB')), cv2.COLOR_RGB2BGR)
    h, b = bild.shape[:2]
    l, o, r, u = rahmen
    maske = np.full((h, b), cv2.GC_BGD, np.uint8)
    maske[o:u, l:r] = cv2.GC_PR_BGD
    # Der Grund ist blau; alles, was deutlich wärmer oder heller ist, gehört wahrscheinlich zum Gegenstand
    blau, gruen, rot = (bild[..., i].astype(int) for i in range(3))
    warm = (rot - blau > -schwelle + 10) & (rot + gruen > 70) | (rot + gruen + blau > 330)
    maske[(maske == cv2.GC_PR_BGD) & warm] = cv2.GC_PR_FGD
    for x0, y0, x1, y1 in sicher_grund:
        maske[y0:y1, x0:x1] = cv2.GC_BGD
    for vieleck in sicher_drin:
        cv2.fillPoly(maske, [np.array(vieleck, np.int32)], cv2.GC_FGD)
    cv2.grabCut(bild, maske, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    a = np.where((maske == 1) | (maske == 3), 255, 0).astype(np.uint8)
    # Kleine Flecken weg, Rand um einen Punkt nach innen und weich
    n, teile, werte, _ = cv2.connectedComponentsWithStats(a, connectivity=8)
    for i in range(1, n):
        if werte[i, cv2.CC_STAT_AREA] < 900:
            a[teile == i] = 0
    a = cv2.erode(a, np.ones((3, 3), np.uint8))
    a = cv2.GaussianBlur(a, (0, 0), 1.1)
    rgba = np.dstack([cv2.cvtColor(bild, cv2.COLOR_BGR2RGB), a])
    ys, xs = np.where(a > 20)
    aus = Image.fromarray(rgba).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    aus = aus.resize((breite, round(aus.height * breite / aus.width)), Image.LANCZOS)
    aus.save(ZIEL / f'{name}.webp', quality=82, method=6)
    print(name, aus.size, (ZIEL / f'{name}.webp').stat().st_size // 1024, 'KB')


frei(HIER / 'symbol.webp', 'hand', (0, 100, 940, 1024), 640, sicher_grund=[(0, 0, 360, 430), (360, 0, 640, 200)],
     sicher_drin=[[(222, 832), (300, 880), (352, 940), (400, 1023), (0, 1023), (0, 1008), (52, 990), (104, 922), (160, 868)],
                  [(398, 965), (418, 960), (440, 970), (444, 992), (430, 1010), (408, 1010), (394, 990)]])
frei(HIER / 'bilder/liederbuch.webp', 'liederbuch', (130, 190, 1040, 770), 560)
frei(HIER / 'bilder/stimmgabel.webp', 'stimmgabel', (325, 70, 790, 970), 330)
frei(HIER / 'bilder/pult.webp', 'pult', (90, 210, 810, 1152), 460,
     sicher_drin=[[(125, 552), (690, 593), (718, 622), (150, 574)], [(712, 330), (782, 262), (722, 610), (668, 582)],
                  [(428, 605), (462, 605), (462, 690), (470, 800), (462, 900), (430, 900), (420, 800), (428, 690)]])
frei(HIER / 'bilder/metronom.webp', 'metronom', (190, 80, 700, 1090), 340)
frei(HIER / 'bilder/kalender.webp', 'kalender', (215, 145, 860, 920), 400,
     sicher_drin=[[(735, 240), (790, 225), (835, 775), (730, 880), (715, 890), (745, 740)], [(275, 735), (700, 785), (715, 890), (255, 835)]])
