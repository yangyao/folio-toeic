"""Extract the six numbered Part 1 photos in each classic listening test."""
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

from PIL import Image

# Verified vertical bounds in the 1095 x 1606 scans; question numbers can be
# printed at the foot of the preceding page. Exclude Test 01's sample photo.
PAGE_LAYOUTS = [
    [(25, [(740,1192)]), (26, [(31,483),(544,998),(1060,1464)]), (27, [(31,485),(546,1011)])],
    [(43, [(165,617),(679,1131)]), (44, [(31,483),(544,1137)]), (45, [(31,483),(544,997)])],
    [(61, [(165,617),(679,1131)]), (62, [(31,485),(546,998),(1060,1514)]), (63, [(31,483)])],
    [(78, [(165,619),(680,1133)]), (79, [(31,483),(544,997),(1058,1511)]), (80, [(31,483)])],
    [(95, [(165,617),(679,1131)]), (96, [(31,761),(822,1275)]), (97, [(31,483),(544,997)])],
    [(112,[(165,617),(679,1131)]), (113,[(31,483),(544,998),(1060,1512)]), (114,[(31,483)])],
    [(129,[(165,617),(679,1131)]), (130,[(31,485),(546,1000),(1060,1514)]), (131,[(31,483)])],
    [(146,[(165,619),(680,1134)]), (147,[(31,483),(544,998),(1060,1512)]), (148,[(31,483)])],
    [(164,[(165,617),(679,1409)]), (165,[(31,483),(544,997),(1058,1512)]), (166,[(31,483)])],
    [(181,[(165,617),(679,1409)]), (182,[(31,483),(544,997),(1058,1512)]), (183,[(31,483)])],
]
SOURCE = 'https://raw.githubusercontent.com/TastyHeadphones/TOEIC/219d18b483ee24e089bd0d608768c2a541f9fc26/'


def prepare_photos(images: Path, cache: Path):
    cache.mkdir(parents=True, exist_ok=True)
    photos = {}
    for test, layout in enumerate(PAGE_LAYOUTS, 1):
        number = 0
        for page, bounds in layout:
            path = images / f'listen_page_{page}.webp'
            if not path.exists():
                path = cache / f'listen_page_{page}.png'
                if not path.exists():
                    with urlopen(SOURCE + quote('TOEIC_精读解析包/images/' + path.name), timeout=45) as response:
                        path.write_bytes(response.read())
            with Image.open(path) as scan:
                if scan.size != (1095, 1606):
                    raise ValueError(f'Unexpected page dimensions: {path}')
                for top, bottom in bounds:
                    number += 1
                    question_id = f'L{test:02}_Q{number:03}'
                    filename = question_id + '-photo.webp'
                    scan.crop((238, top, 858, bottom)).save(images / filename, quality=92)
                    photos[question_id] = filename
        assert number == 6
    return photos
