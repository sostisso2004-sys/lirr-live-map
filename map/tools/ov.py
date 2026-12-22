import os,sys,time,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.fs as fs,pyarrow.parquet as pq
import pyarrow; ca=os.path.expanduser('~/.ccr/ca-bundle.crt')
fs.initialize_s3
kw={}
try: s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy'),tls_ca_file_path=ca)
except TypeError: s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ['HTTPS_PROXY'])
R='overturemaps-us-west-2/release/2026-12-16.0/'
X0,Y0,X1,Y1=-74.12,40.48,-71.80,41.33
def get(path,cols,extra=None,out=None):
    t=time.time(); d=ds.dataset(R+path,filesystem=s3,format='parquet')
    if cols is None: print(d.schema);return
    b=lambda k:ds.field('bbox',k)
    f=(b('xmin')<X1)&(b('xmax')>X0)&(b('ymin')<Y1)&(b('ymax')>Y0)
    if extra is not None:f&=extra
    tb=d.to_table(columns=cols,filter=f); pq.write_table(tb,out); print(out,tb.num_rows,round(time.time()-t),flush=True)
F=ds.field
w=sys.argv[1]
if w=='water': get('theme=base/type=water/',['subtype','class','names','geometry'],None,'water.pq')
if w=='land': get('theme=base/type=land/',['subtype','class','geometry'],F('subtype')=='land','land.pq')
if w=='use': get('theme=base/type=land_use/',['subtype','class','names','geometry'],F('subtype').isin(['park','recreation','protected','golf','airport','cemetery','military']),'use.pq')
if w=='road': get('theme=transportation/type=segment/',['class','subtype','geometry'],F('class').isin(['motorway','trunk','primary']),'road.pq')
if w=='road2': get('theme=transportation/type=segment/',['class','subtype','geometry'],F('class').isin(['secondary','tertiary','residential']),'road2.pq')
if w=='allb': get('theme=buildings/type=building/',['height','geometry','bbox'],None,'allb.pq')
if w=='bld': get('theme=buildings/type=building/',['height','geometry'],F('height')>=30,'bld.pq')
