# 產生 PWA 圖示（程式自繪：溪水上的踏石）
import os
from PIL import Image, ImageDraw

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
os.makedirs(out, exist_ok=True)


def draw(size, pad):
    # 溪水上的四顆踏石，最後一顆是橘紅色
    s = 4 * size
    im = Image.new('RGB', (s, s), '#1C4F5C')
    d = ImageDraw.Draw(im)
    k = 1 - 2 * pad
    def P(v): return (pad + v * k) * s
    for x, y, rx, c in ((.2, .86, .2, '#8FA3A8'), (.62, .66, .18, '#A9BABD'), (.32, .42, .15, '#C5D2D3'), (.7, .2, .15, '#E2703A')):
        ry = rx * .62
        d.ellipse([P(x - rx), P(y - ry + .05), P(x + rx), P(y + ry + .05)], fill='#12363F')
        d.ellipse([P(x - rx), P(y - ry), P(x + rx), P(y + ry)], fill=c)
    return im.resize((size, size), Image.LANCZOS)


draw(192, .1).save(os.path.join(out, 'icon-192.png'))
draw(512, .1).save(os.path.join(out, 'icon-512.png'))
draw(512, .2).save(os.path.join(out, 'icon-maskable-512.png'))
print('ok')
