"""Portable inference from plain JSON weights. No pickle files or ML server."""
import math

def layer(x, params):
    return [b+sum(w*v for w,v in zip(row,x)) for row,b in zip(params["w"],params["b"])]

def softmax(values):
    ex=[math.exp(x-max(values)) for x in values]
    return [x/sum(ex) for x in ex]

def predict(model, values):
    if len(values)!=18 or not all(math.isfinite(v) and 0<=v<=100 for v in values):
        raise ValueError('Expected 18 finite measurements between 0 and 100.')
    x=[(v-m)/s for v,m,s in zip(values,model['mean'],model['scale'])]
    p=softmax([0,layer(x,model['binary'])[0]])[1]
    h=[max(0,z) for z in layer(x,model['hidden'])]
    ranks=softmax(layer(h,model['output']))
    return dict(failure=p, classes=ranks, linear=softmax(layer(x,model['linear'])))
