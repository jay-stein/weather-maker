"""Adds real extremes to data/twins.json for the twins' chat: the hottest day and coldest night of a usual year, and the record where a long one exists. usage: twinpeaks.py SITE"""
import sys,json,os
S=sys.argv[1]+'/data/';T=json.load(open(S+'twins.json'));hot=[];cold=[];rec=[]
for k in T['keys']:
    c=json.load(open(next(f for f in(S+f'city/{k}.json',S+f'air/{k}.json') if os.path.exists(f))));t=c['numbers'].get('tail') or {};g=lambda q:round(t[q][0]+t[q][1]*t[q][3],1) if t.get(q) else None;h=c.get('history') or {}
    hot.append(g('hot'));cold.append(-g('cold') if g('cold') is not None else None);own=h.get('station') and h['station']!='airport reports';rec.append([h['hiday'][0],h['loday'][0]] if own else None)
T.update(hot=hot,cold=cold,rec=rec);json.dump(T,open(S+'twins.json','w'),separators=(',',':'));print(len(hot),sum(r is not None for r in rec),hot.count(None))
