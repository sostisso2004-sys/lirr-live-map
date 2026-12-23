#!/usr/bin/env python3
"""Packs src/ and lib/ into one file, lirr-live-map.html, that opens straight from disk."""
import re,pathlib
root=pathlib.Path(__file__).resolve().parent;src=root/"src";lib=root/"lib"
def put(m):
    f=next(p for p in(src/m[1],lib/m[1]) if p.exists());t=f.read_text(encoding="utf-8")
    return re.sub(r"\n?//# sourceMappingURL=.*","",t).replace("</script","<\\/script") if f.suffix!=".css" else t
for page,out in(("index.html","lirr-live-map.html"),("helicopter.html","helicopter.html")):
    html=re.sub(r"/\*INLINE ([\w.-]+)\*/(?:null)?",put,(src/page).read_text(encoding="utf-8"))
    (root/out).write_text(html,encoding="utf-8");print(out,round(len(html)/1e6,1),"MB")
