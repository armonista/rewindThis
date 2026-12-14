"""Finite-horizon tabular Q-learning. No simulator truth at decision time."""
import random
from collections import defaultdict
from .simulator import COSTS

def actions(low, high, budget):
    return [i for i in range(low,high) if COSTS[i]<=budget]

def transition(low, high, budget, i, drift):
    if i not in actions(low, high, budget):
        raise ValueError("Choose a useful checkpoint within budget.")
    return (low,i,budget-COSTS[i]) if drift else (i+1,high,budget-COSTS[i])

def pick(strategy, state, q, rng):
    lo,hi,b = state
    choices = actions(*state)
    if strategy == "Q-learning":
        row = q.get(key(state),[0]*6)
        return max(choices,key=lambda i:row[i])
    if strategy == "Cheapest":
        return min(choices,key=lambda i:COSTS[i])
    if strategy == "Bisect":
        return min(choices,key=lambda i:abs((i+1-lo)-(hi-i)))
    return rng.choice(choices)

def key(state):
    return ",".join(map(str,state))

def learn(episodes=70000, seed=73):
    rng = random.Random(seed)
    q = defaultdict(lambda:[0.0]*6)
    visits = defaultdict(int)
    for episode in range(episodes):
        fault = rng.randrange(6)
        state = (0,5,rng.randint(3,10))
        while choices:=actions(*state):
            if rng.random()<max(.07,1-episode/(.7*episodes)):
                i = rng.choice(choices)
            else:
                i = pick("Q-learning",state,q,rng)
            nxt = transition(*state,i,fault<=i)
            future = actions(*nxt)
            if future:
                value = max(q[key(nxt)][j] for j in future)
            else:
                value = 10 if rng.randint(*nxt[:2])==fault else -10
            visits[state,i]+=1
            alpha = visits[state,i]**(-.63)
            row = q[key(state)]
            row[i]+=alpha*(value-COSTS[i]-row[i])
            state=nxt
    return {s:[round(x,5) for x in values] for s,values in q.items()}

def play(strategy, budget, fault, q, rng):
    state = (0,5,budget)
    steps = []
    while actions(*state):
        i = pick(strategy,state,q,rng)
        steps.append({"stage":i,"drift":fault<=i})
        state = transition(*state,i,fault<=i)
    guess = rng.randint(*state[:2])
    return dict(steps=steps, guess=guess, correct=guess==fault,
                resolved=state[0]==state[1], cost=budget-state[2])

def compare(q, count=3000):
    results=[]
    for budget in range(3,11):
        for strategy in ("Random","Cheapest","Bisect","Q-learning"):
            rng = random.Random(810+budget)
            trials=[play(strategy,budget,t%6,q,rng) for t in range(count)]
            def mean(k):
                return round(sum(t[k] for t in trials)/count,5)
            results.append(dict(budget=budget, strategy=strategy, trials=count,
                                accuracy=mean('correct'), resolved=mean('resolved'),cost=mean('cost')))
    return results
