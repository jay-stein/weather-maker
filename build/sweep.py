"""Open every city on the page, collect errors and the generated sentences, and check extreme dial settings for broken numbers. usage: sweep.py URL OUT"""
import sys,json,subprocess
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
U=sys.argv[1];K=[c['key'] for c in json.load(open('site/data/cities.json'))['cities']]
def go(part):
    o={};E=[]
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport=dict(width=1100,height=800));g.on('pageerror',lambda e:E.append(str(e)));g.goto(U);g.wait_for_function("document.querySelectorAll('#figs div').length>3",timeout=60000)
        g.click('[data-t=whatif]');g.click('#events button:nth-child(4)');g.wait_for_timeout(1500)
        for k in part:
            g.evaluate("document.getElementById('figs').innerHTML=''");g.evaluate("k=>{const s=document.getElementById('city');s.value=k;s.onchange({target:s})}",k);g.wait_for_function("document.querySelectorAll('#figs div').length>3",timeout=60000)
            o[k]=dict(seasons=g.inner_text('#seasons'),cyc=[g.locator('#cycles p').nth(i).inner_text() for i in(0,2,4)],figs=g.inner_text('#figs').replace('\n',' '),rec=g.inner_text('#rectext'),wind=g.inner_text('#windnote'),type=g.inner_text('#climtype'),bad=g.evaluate("/NaN|undefined|Infinity/.test(document.body.innerText)"))
        b.close()
    return o,E
with ThreadPoolExecutor(3) as x: R=list(x.map(go,[K[i::3] for i in range(3)]))
o={};[o.update(r) for r,_ in R];json.dump(o,open(sys.argv[2],'w'),ensure_ascii=False,indent=0);print(len(o),'cities; errors',[e for _,E in R for e in E][:5],'bad',[k for k,v in o.items() if v['bad']])
