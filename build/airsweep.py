"""Open a random sample of airports on the page (phone and desktop width), and look for errors, broken numbers and slow loads. usage: airsweep.py URL SITE N"""
import sys,json,random,time
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
U,SITE,N=sys.argv[1],sys.argv[2],int(sys.argv[3]);random.seed(4);K=[a[0] for a in json.load(open(SITE+'/data/airports.json'))];K=random.sample(K,N)
def go(j):
    i,part=j;E=[];bad=[];T=[]
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport=dict(width=[390,1100][i%2],height=800));g.on('pageerror',lambda e:E.append(str(e)[:200]));g.goto(U+'#perth/weather');g.wait_for_function("document.querySelectorAll('#figs div').length>3",timeout=90000)
        for k in part:
            t=time.time();g.evaluate("k=>{document.getElementById('figs').innerHTML='';location.hash='#'+k+'/weather'}",k)
            try: g.wait_for_function("k=>location.hash.includes(k)&&document.querySelectorAll('#figs div').length>3&&document.getElementById('msg').textContent===''",arg=k,timeout=30000)
            except Exception as e: bad.append((k,'timeout',g.inner_text('#msg')));continue
            T.append(time.time()-t)
            for t in('place','weather','climate','future','whatif','about'):
                g.evaluate("t=>document.querySelector(`#tabs [data-t=${t}]`).click()",t)
                for c in g.evaluate("[...document.querySelectorAll('#pages button')].map(b=>b.dataset.p)"):   # every page of the tab
                    g.evaluate("c=>document.querySelector(`#pages [data-p=${c}]`).click()",c);g.wait_for_timeout(20)
                    if g.evaluate("/NaN|undefined|Infinity/.test(document.body.innerText)||document.documentElement.scrollWidth>innerWidth||[...document.querySelectorAll('svg path,svg line,svg rect')].some(e=>/NaN|Infinity/.test(e.outerHTML))"): bad.append((k,t,c))
        b.close()
    return E,bad,T
with ThreadPoolExecutor(3) as x: R=list(x.map(go,[(i,K[i::3]) for i in range(3)]))
T=sorted(t for r in R for t in r[2]);print(len(T),'airports opened; errors',[e for r in R for e in r[0]][:5],'bad',[b for r in R for b in r[1]][:10],'seconds: usual',round(T[len(T)//2],1),'slowest',round(T[-1],1))
