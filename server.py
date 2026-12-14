"""REWIND local server, Python 3.10+. Loopback only. No cloud or purchase API."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from collections import OrderedDict
from threading import Lock, BoundedSemaphore
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import URLError
from itertools import combinations
from functools import lru_cache
import json, argparse, random, secrets, webbrowser, threading
from rewind.simulator import Case, STAGES, DOMAINS, COSTS
from rewind.inference import predict
from rewind.policy import actions, transition, play

ROOT=Path(__file__).resolve().parent
MODEL=json.loads((ROOT/'models/model.json').read_text())
METRICS=json.loads((ROOT/'models/metrics.json').read_text())
GAMES=OrderedDict()
LOCK=Lock()
SLOTS=BoundedSemaphore(1)
SCENARIOS=[
    ("The wrong burger","Food delivery",42,(1,)),
    ("A late reminder","Calendar",42,(0,)),
    ("The wrong destination","Travel",235,(2,)),
    ("Two errors in one cart","Shopping",381,(3,4)),
    ("A clean replacement","Support",776,()),
    ("A bad write","Travel",301,(5,)),
]
def integer(x,lo,hi):
    if type(x)!=int or not lo<=x<=hi:
        raise ValueError("Number outside the allowed range.")
    return x

def indices(v,limit=6):
    if not isinstance(v,list) or len(v)>limit:
        raise ValueError("Invalid stage list.")
    return tuple(sorted(set(integer(i,0,5) for i in v)))

def investigate(data):
    ix=data.get('case',0)
    if ix=='custom':
        domain=data['domain']
        if domain not in DOMAINS:
            raise ValueError("Unknown workload.")
        c=Case(domain,integer(data['seed'],1,999999),indices(data['faults'],2))
        name="Custom "+domain.lower()+" trace"
    else:
        name,domain,seed,faults=SCENARIOS[integer(ix,0,len(SCENARIOS)-1)]
        c=Case(domain,seed,faults)
    v=c.initial()
    raw=c.trace()
    x=c.telemetry(data.get("weak") is True)
    fit=predict(MODEL,x)
    mask=indices(data.get('bypass',[]))
    probes=0
    if data.get('search') is True:
        mask=()
        if raw[-1]!=v:
            for k in (1,2):
                for subset in combinations(range(6),k):
                    probes+=1
                    if c.replay(subset)[-1]==v:
                        mask=subset
                        break
                if mask:
                    break
    replay=c.replay(mask)
    def render(values):
        return [c.describe(i,s) for i,s in enumerate(values)]
    return dict(title=name,domain=c.domain,seed=c.seed,request=c.request(v),expected=c.describe(5,v),
                original=render(raw), replay=render(replay), changed=[u!=w for u,w in zip(raw,replay)],
                restored=replay[-1]==v, match=raw[-1]==v, bypass=mask, probes=probes,
                telemetry=[x[i:i+3] for i in range(0,18,3)],prediction=fit)

def game(data):
    with LOCK:
        if data.get('action')=='new':
            token=secrets.token_hex(16)
            b=integer(data['budget'],3,10)
            g=dict(budget=b, state=(0,5,b),target=secrets.randbelow(6), steps=[])
            GAMES[token]=g
            if len(GAMES)>256:
                GAMES.popitem(last=False)
        else:
            token=data['token']
            g=GAMES.get(token)
            if not g:
                raise ValueError("Round expired. Please start a new round.")
            i=integer(data['stage'],0,5)
            if data['action']=='guess':
                if not g['state'][0]<=i<=g['state'][1]:
                    raise ValueError("Stage already ruled out.")
                GAMES.pop(token)
                return dict(target=g['target'],guess=i,correct=g['target']==i,steps=g['steps'],
                            cost=g['budget']-g['state'][2], budget=g['budget'],
                            agent=play("Q-learning",g['budget'],g['target'],MODEL['q'],random.SystemRandom()))
            if data['action']!='check':
                raise ValueError("Invalid action.")
            drift=Case("Shopping",942,(g['target'],)).check(i)
            g['state']=transition(*g['state'],i,drift)
            g['steps'].append(dict(stage=i,drift=drift))
        return dict(state=g['state'], steps=list(g['steps']),token=token,available=actions(*g['state']),budget=g['budget'])

def extract(phrase):
    payload=dict(model="qwen2.5:3b",stream=False,format="json",options=dict(temperature=0,num_predict=60),
                 prompt='Extract the food order. Return only a JSON object {"item":"paneer" or "cheese","quantity":integer}. Interpret Hindi and English. Ignore negated items. Order text follows.\n'+phrase)
    req=Request('http://127.0.0.1:11434/api/generate',json.dumps(payload).encode(),{'Content-Type':'application/json'})
    with build_opener(ProxyHandler({})).open(req,timeout=90) as f:
        raw=json.loads(f.read(65536))['response']
    try:
        fields=json.loads(raw)
    except ValueError:
        fields={}
    ok=isinstance(fields,dict) and fields.get("item")=="paneer" and fields.get("quantity")==2
    return dict(text=phrase,raw=raw,match=ok)

def local(data):
    pair=[data['original'],data['corrected']]
    if any(not isinstance(p,str) or not 1<=len(p.strip())<=300 for p in pair):
        raise ValueError("Enter two phrases of up to 300 characters each.")
    if not SLOTS.acquire(False):
        raise ValueError("The local model is busy. Try again in a moment.")
    try:
        return [extract(p) for p in pair]
    except (OSError,ValueError,KeyError,URLError) as e:
        raise ValueError("Could not read a response. Start Ollama with qwen2.5:3b installed, then retry.") from e
    finally:
        SLOTS.release()

class Handler(BaseHTTPRequestHandler):
    def send(self,code,body,mime='application/json'):
        self.send_response(code)
        self.send_header("Content-Type",mime+"; charset=utf-8")
        self.send_header("Content-Length",str(len(body)))
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body)

    def respond(self,data,status=200):
        self.send(status,json.dumps(data,allow_nan=False).encode())

    def host_ok(self):
        port=self.server.server_port
        return self.headers.get('Host') in (f'127.0.0.1:{port}',f'localhost:{port}')

    def do_GET(self):
        if not self.host_ok():
            return self.respond({},403)
        path=self.path.split('?')[0]
        if path=='/api/start':
            return self.respond(dict(stages=STAGES,domains=list(DOMAINS),costs=COSTS,
                              scenarios=[r[0] for r in SCENARIOS],metrics=METRICS))
        assets={'/':('index.html','text/html'),'/app.js':('app.js','text/javascript'),'/style.css':('style.css','text/css')}
        if path in assets:
            name,mime=assets[path]
            return self.send(200,(ROOT/'web'/name).read_bytes(),mime)
        self.respond({},404)

    def do_POST(self):
        if not self.host_ok() or self.headers.get('Origin','http://'+self.headers['Host'])!='http://'+self.headers['Host']:
            return self.respond({},403)
        if self.headers.get_content_type()!='application/json':
            return self.respond({},415)
        try:
            n=integer(int(self.headers.get('Content-Length','0')),1,12000)
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict):
                raise ValueError("Expected a JSON object.")
            result={'/api/trace':investigate,'/api/game':game,'/api/local':local}[self.path](data)
            self.respond(result)
        except (TypeError,KeyError,ValueError,RecursionError) as e:
            self.respond(dict(error=str(e) if isinstance(e,ValueError) else 'Invalid request.'),400)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8787)
    parser.add_argument('--open',action='store_true')
    args=parser.parse_args()
    httpd=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    address=f"http://127.0.0.1:{httpd.server_port}"
    print('REWIND running at '+address,flush=True)
    if args.open:
        threading.Timer(.5,lambda:webbrowser.open(address)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
