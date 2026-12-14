"""Rebuild REWIND offline. Run from the root with the training dependencies."""
import argparse, json, csv, gzip
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, roc_auc_score
from rewind.simulator import dataset, STAGES
from rewind.policy import learn, compare
from rewind.inference import predict

def label(c):
    return 1+c.faults[0] if c.faults else 0

def layer(w,b):
    return dict(w=w.tolist(),b=b.tolist())

def build(out,export=False):
    out.mkdir(exist_ok=True,parents=True)
    cases=list(dataset())
    train=[c for c in cases if c.domain!="Calendar"]
    test=[c for c in cases if c.domain=="Calendar"]
    x=np.array([c.telemetry() for c in train])
    y=np.array(list(map(label,train)))
    scaler=StandardScaler().fit(x)
    z=scaler.transform(x)
    binary=LogisticRegression(max_iter=400).fit(z,y>0)
    linear=LogisticRegression(max_iter=400).fit(z,y)
    mlp=MLPClassifier(hidden_layer_sizes=(32,),early_stopping=True,random_state=37,
                      n_iter_no_change=9,max_iter=120).fit(z,y)
    weights=dict(mean=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),
                 binary=layer(binary.coef_,binary.intercept_),
                 linear=layer(linear.coef_,linear.intercept_),
                 hidden=layer(mlp.coefs_[0].T,mlp.intercepts_[0]),
                 output=layer(mlp.coefs_[1].T,mlp.intercepts_[1]))
    stats=dict(train=len(train),test=len(test),epochs=mlp.n_iter_,labels=["Healthy",*STAGES],
               train_counts=np.bincount(y).tolist(),episodes=70000)
    true=np.array(list(map(label,test)))
    for name,shift in (("calendar",False),("weak",True)):
        raw=np.array([c.telemetry(shift) for c in test])
        z=scaler.transform(raw)
        probs=binary.predict_proba(z)[:,1]
        result=dict(auc=float(roc_auc_score(true>0,probs)),detection=float(accuracy_score(true>0,probs>=.5)),
                    false_positive=float(np.mean(probs[true==0]>=.5)),positive_count=int(sum(true>0)))
        for kind, pred in (("majority",np.full(len(test),np.argmax(np.bincount(y)))),
                           ("linear",linear.predict(z)),("mlp",mlp.predict(z))):
            result[kind]=dict(accuracy=float(accuracy_score(true,pred)),macro_f1=float(f1_score(true,pred,average='macro')),
                              matrix=confusion_matrix(true,pred).tolist())
        for i in range(100):
            p=predict(weights,raw[i])
            np.testing.assert_allclose(p['classes'],mlp.predict_proba(z[i:i+1])[0],atol=1e-9)
            np.testing.assert_allclose(p['linear'],linear.predict_proba(z[i:i+1])[0],atol=1e-9)
            np.testing.assert_allclose(p['failure'],probs[i],atol=1e-9)
        stats[name]=result
        print(name, result['auc'], result['linear']['accuracy'], result['mlp']['accuracy'],flush=True)
    weights['q']=learn()
    stats['policy']=compare(weights['q'])
    for name,obj in [('model',weights),('metrics',stats)]:
        (out/(name+'.json')).write_text(json.dumps(obj,indent=2,allow_nan=False),encoding='utf-8')
    if export:
        with gzip.open(out/'observations.csv.gz','wt',newline='',encoding='utf-8') as handle:
            writer=csv.writer(handle)
            writer.writerow(['domain','split','seed','label']+[s+'_'+k for s in STAGES for k in ('latency','drift','uncertainty')])
            for c in cases:
                writer.writerow([c.domain,'test' if c.domain=='Calendar' else 'train',c.seed,label(c),*c.telemetry()])
    print("Verified portable predictions on 200 inputs and evaluated 32 policy conditions.")

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,default=Path('models'))
    parser.add_argument('--export',action='store_true')
    args=parser.parse_args()
    build(args.out,args.export)
