from itertools import combinations
import unittest
import json
import random
from pathlib import Path
from rewind.simulator import Case, DOMAINS, dataset
from rewind.policy import play, transition, learn
from rewind.inference import predict
from server import investigate, game, MODEL, METRICS

class RewindTest(unittest.TestCase):
    def test_paneer(self):
        t=investigate(dict(case=0,bypass=[1]))
        self.assertFalse(t["match"])
        self.assertTrue(t["restored"])
        self.assertEqual(t["changed"],[False]+[True]*5)
        self.assertFalse(investigate(dict(case=0,bypass=[4]))["restored"])

    def test_preserve_prefix(self):
        c=Case("Travel",37,(1,4))
        self.assertEqual(c.replay([4])[:4],c.trace()[:4])
        self.assertNotEqual(c.replay([4])[-1],c.initial())

    def test_repair_exhaustive(self):
        for domain in DOMAINS:
            for seed in (42,237,9991):
                for k in range(3):
                    for faults in combinations(range(6),k):
                        result=investigate(dict(case="custom",seed=seed,domain=domain,
                                                faults=list(faults),search=True))
                        self.assertEqual(result['bypass'],faults)
                        self.assertTrue(result['restored'])
                        self.assertLessEqual(result['probes'],21)

    def test_repeated_observation(self):
        a=Case("Food delivery",42,(1,))
        self.assertEqual(a.telemetry(),a.telemetry())
        self.assertNotEqual(a.telemetry(),a.telemetry(True))
        self.assertEqual(len(a.telemetry()),18)

    def test_shift_and_reproduction(self):
        for name,weak in (('calendar',False),('weak',True)):
            matrix=[[0]*7 for _ in range(7)]
            for c in dataset():
                if c.domain=="Calendar":
                    p=predict(MODEL,c.telemetry(weak))['linear']
                    matrix[c.faults[0]+1 if c.faults else 0][p.index(max(p))]+=1
            self.assertEqual(matrix,METRICS[name]['linear']['matrix'])

    def test_invalid(self):
        for bad in (dict(case=-1),dict(case=True),dict(bypass=[9]),dict(bypass=["1"])):
            with self.assertRaises(ValueError):
                investigate(bad)
        with self.assertRaises(ValueError):
            transition(0,5,1,2,True)
        with self.assertRaises(ValueError):
            predict(MODEL,[float('nan')]*18)

    def test_game_privacy_and_reuse(self):
        new=game(dict(action='new',budget=7))
        self.assertNotIn('target',new)
        used=game(dict(action='check',stage=2,token=new['token']))
        self.assertNotIn('target',used)
        self.assertEqual(used['state'][2],5)
        choice=dict(action='guess',stage=used['state'][0],token=new['token'])
        self.assertIn('agent',game(choice))
        with self.assertRaises(ValueError):
            game(choice)

    def test_agent_within_budget(self):
        for budget in range(3,11):
            for target in range(6):
                r=play('Q-learning',budget,target,MODEL['q'],random.Random(0))
                self.assertLessEqual(r['cost'],budget)
                if budget==8:
                    self.assertTrue(r['correct'] and r['resolved'])

    def test_reproducible_q(self):
        self.assertEqual(learn(800),learn(800))

if __name__=='__main__':
    unittest.main()
