"""Rechnet aus werkzeug/symbol.webp und werkzeug/symbol-rand.webp alle Fassungen des App-Bilds:
python werkzeug/symbol.py (braucht Pillow)

Gegenstück zum Rotkehlchen der Sänger-App (Daniel, 25.12.2026): Hand mit Dirigentenstab, Blau als Hauptfarbe, dieselben
drei goldenen Noten. Die Hand ist wie das Rotkehlchen mit Z-Image-Turbo (Apache 2.0) gemalt, Seed 8, 1024 x 1024. Eingabe:
Close-up gouache storybook painting filling the entire image to all edges, plain muted dark navy blue background.
A conductor's raised right hand, very large in the frame, back of the hand toward the viewer, relaxed curved fingers,
holding a slim white conductor's baton with a teardrop-shaped light cork handle, the thin baton tapering to a fine point at
the upper right. White shirt cuff with gold cufflink and black tailcoat sleeve cropped at the bottom left corner. Warm
orange and golden light on the hand, visible brush strokes, no border, no text, no letters.

Danach zusammengesetzt: Hintergrund und Noten stammen aus dem Bild der Sänger-App (Hintergrund auf Blau umgefärbt), der Stab
läuft spitz zu. symbol-rand.webp zeigt dasselbe kleiner, weil Android bis auf einen Kreis mit 80 % Durchmesser zuschneidet.
"""
from pathlib import Path

from PIL import Image, ImageDraw

WURZEL = Path(__file__).resolve().parent.parent
ZIEL = WURZEL / 'public'
bild = Image.open(WURZEL / 'werkzeug/symbol.webp').convert('RGB')
rand = Image.open(WURZEL / 'werkzeug/symbol-rand.webp').convert('RGB')


def rund(i, n):
    """Runde Ecken, für den Browser und Geräte, die nichts zuschneiden"""
    maske = Image.new('L', (n * 4, n * 4), 0)
    ImageDraw.Draw(maske).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * 0.9, fill=255)
    i = i.resize((n, n), Image.LANCZOS)
    i.putalpha(maske.resize((n, n), Image.LANCZOS))
    return i


rund(bild.crop((290, 240, 900, 850)), 48).save(ZIEL / 'favicon.png', optimize=True)  # Browser-Tab: nur die Hand
rund(bild, 192).save(ZIEL / 'icons/icon-192.png', optimize=True)
rund(bild, 512).save(ZIEL / 'icons/icon-512.png', optimize=True)
bild.resize((180, 180), Image.LANCZOS).save(ZIEL / 'apple-touch-icon.png', optimize=True)  # iPhone rundet selbst
rand.resize((512, 512), Image.LANCZOS).save(ZIEL / 'icons/icon-maskable-512.png', optimize=True)
