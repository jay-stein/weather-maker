"""Small file with what the temperature fingerprints of the main cities need. usage: prints.py SITE"""
import sys,json,glob,os;S=sys.argv[1]+'/data/';o={}
for f in sorted(glob.glob(S+'city/*.json')):
    c=json.load(open(f));n=c['numbers'];r=lambda v,d=1:[round(x,d) for x in v]
    o[os.path.basename(f)[:-5]]=dict(period=c['period'],warm=dict(max=r(c['warm']['max'],2),min=r(c['warm']['min'],2)),numbers=dict(max=r(n['max']),min=r(n['min']),lat=round(n['lat'],2),noon=n['noon'],shape=[r(v,3) for v in n['shape']]))
json.dump(o,open(S+'prints.json','w'),separators=(',',':'));print(len(o),os.path.getsize(S+'prints.json')//1000,'kB')
