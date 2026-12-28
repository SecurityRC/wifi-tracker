"""Draws a made-up building for practice. Nothing here is a real venue."""
import json, base64, io
from PIL import Image, ImageDraw, ImageFont
W, H = 2000, 1430
i = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(i)
f = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", s)
R = []
def box(x, y, w, h, t=None, fill="#fff"): d.rectangle((x, y, x+w, y+h), outline="#333", width=5, fill=fill); t and d.text((x+w/2, y+h-24), t, font=f(24), fill="#777", anchor="mm")
box(60, 60, 1880, 1310, None, "#f6f5f2")
for k in range(8): x = 120 + k*220; box(x, 100, 220, 210); R.append([101+k, round((x+110)/W*100, 2), round(190/H*100, 2)])
for k in range(4): y = 420 + k*190; box(120, y, 300, 190); R.append([201+k, round(270/W*100, 2), round((y+80)/H*100, 2)])
for k in range(4): y = 420 + k*190; box(1580, y, 300, 190); R.append([301+k, round(1730/W*100, 2), round((y+80)/H*100, 2)])
box(560, 440, 880, 480, "Sample ballroom"); box(780, 1010, 440, 170, "Sample cafe")
d.text((1000, 1335), "PRACTICE BUILDING, NOT A REAL VENUE", font=f(26), fill="#777", anchor="mm")
P = [(1,1000,1255,"Main lobby",1,1),(2,1000,365,"North hallway",1,0),(3,490,680,"West hallway",0,0),(4,1510,680,"East hallway",0,0),(5,1000,1070,"Sample cafe",0,1),(6,860,640,"Sample ballroom",1,1),(7,1000,970,"Center concourse",1,0),(8,300,1275,"West entrance",0,0),(9,1700,1275,"East entrance",0,0)]
P = [dict(id=f"p{n}", n=n, x=round(x/W*100, 2), y=round(y/H*100, 2), name=t, first=a, room=r) for n, x, y, t, a, r in P]
P += [dict(id="p19", n=19, name="Sample halls A and B", first=1, room=1)]
b = io.BytesIO(); i.quantize(16).save(b, "PNG")
json.dump(dict(P=P, R=R, AR=round(H/W, 5), img="data:image/png;base64," + base64.b64encode(b.getvalue()).decode()), open("db/practice-floor-plan.json", "w"))
