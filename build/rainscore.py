"""Downpours in the simulation against long gauges. usage: rainscore.py ROOT RUN ..."""
import sys,json,glob,pickle,numpy as np;R=sys.argv[1];A=sys.argv[2:];sys.argv=['x',R];exec(open(R+'/code/rainpool.py').read().split("if __name__")[0]);Z=pickle.load(open(R+'/build/rainpool.pkl','rb'));IX={k:i for i,k in enumerate(Z['K'])}
for a in A:
    M={};[M.update(json.load(open(f))) for f in glob.glob(a+'.[0-9]')];r=[];y=[]
    for k,o in M.items():
        d='air' if k.isupper() else 'city';n=json.load(open(f'{R}/v6/site/data/{d}/{k}.json'))['numbers'];u=sum(n['rain'])/sum(n['wet']);g=gev(np.array(o['top'])/u);r.append(([np.mean(o['top'])/u,level(g,20),level(g,50)]-Z['T']['all'][IX[k]])/Z['T']['all'][IX[k]]);y.append([o['mm']/sum(n['rain'])-1,o['wet']/sum(n['wet'])-1])
    r=np.array(r)*100;y=np.array(y)*100;print(a,len(M),'places; % bias yearly max, 1 in 20, 1 in 50',r.mean(0).round(1),'miss',np.abs(r).mean(0).round(1),'| yearly rain % bias, miss',y[:,0].mean().round(1),np.abs(y[:,0]).mean().round(1),'wet days',y[:,1].mean().round(1),np.abs(y[:,1]).mean().round(1),'| wettest half hour mm',np.median([o['half'] for o in M.values()]).round())
