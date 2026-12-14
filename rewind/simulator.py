"""Controlled, deterministic pipeline. All values describe fictional actions."""
from dataclasses import dataclass, replace
import random

STAGES = ("Speech", "Translation", "Memory", "Planner", "Tool call", "Execution")
COSTS = (2, 3, 2, 4, 2, 3)
DOMAINS = {
    "Food delivery": ("Order {n} {x}", ("paneer burgers", "cheese burgers", "veggie wraps", "tacos", "dosas", "noodle bowls"), "place_order"),
    "Travel": ("Book {n} seats to {x}", ("Pune", "Jaipur", "Delhi", "Kochi", "Mumbai", "Goa"), "reserve"),
    "Shopping": ("Add {n} {x} to my basket", ("blue notebooks", "black pens", "yellow folders", "USB cables", "red pens", "bottles"), "add_item"),
    "Support": ("Replace {n} {x}", ("headphones", "chargers", "keyboards", "speakers", "cases", "watches"), "request_replacement"),
    "Calendar": ("Remind me about {x} in {n} minutes", ("lunch", "class", "the meeting", "the train", "the call", "football"), "set_reminder")
}
LABELS = ("Recognition error", "Meaning changed", "Stale context", "Wrong plan", "Wrong parameter", "Incorrect write")
NUMBERS = (1, 2, 3, 4, 5, 8, 10, 15, 20, 30, 50)
WORDS = ("one","two","three","four","five","eight","ten","fifteen","twenty","thirty","fifty")

@dataclass(frozen=True)
class Case:
    domain: str
    seed: int
    faults: tuple
    # The benchmark hides faults and reference values from all predictors.
    def initial(self):
        rng = random.Random(self.seed)
        if self.seed == 42:
            return (15 if self.domain == "Calendar" else 2, 0)
        return rng.choice(NUMBERS), rng.randrange(6)

    def request(self, value):
        n, j = value
        template, items, _ = DOMAINS[self.domain]
        text = template.format(n=WORDS[NUMBERS.index(n)], x=items[j])
        if self.domain == "Food delivery" and j == 0:
            text += ", no cheese"
        return text

    def describe(self, stage, value):
        n, j = value
        _, items, tool = DOMAINS[self.domain]
        unit = "minutes" if self.domain == "Calendar" else "quantity"
        if stage == 0 and self.domain == "Food delivery" and self.seed == 42:
            return "Do paneer burgers, cheese wala nahi." if j == 0 else "Do cheese burgers."
        if stage < 2:
            return self.request(value) + "."
        if stage == 2:
            return f"Active context  ·  {items[j]}  ·  {unit} {n}"
        if stage == 3:
            return f"{self.request(value)}."
        if stage == 4:
            return f'{tool}(item="{items[j]}", {unit}={n})'
        return f"Recorded  ·  {items[j]}  ·  {unit} {n}"

    def advance(self, i, value):
        # An ideal stage preserves the canonical intent. Each planted fault
        # alters a slot. Consecutive corruptions cannot cancel in the lab.
        if i not in self.faults:
            return value
        n, j = value
        if self.seed == 42 and self.domain=="Calendar" and n==15:
            return (50, j)
        if self.seed == 42 and self.domain=="Food delivery" and j==0:
            return (n, 1)
        if (self.seed + i) % 2:
            return n, (j + 1) % 6
        return NUMBERS[(NUMBERS.index(n)+1) % len(NUMBERS)], j

    def trace(self):
        value = self.initial()
        chain = []
        for i in range(6):
            value = self.advance(i, value)
            chain.append(value)
        return chain

    def check(self, i):
        """A reference check purchases one bit, correct or drifted at a boundary."""
        return self.trace()[i] != self.initial()

    def replay(self, bypass=()):
        """Retain the original prefix and replay the suffix with selected faults disabled."""
        first = min(bypass, default=6)
        trace = self.trace()
        new = replace(self, faults=tuple(i for i in self.faults if i not in bypass))
        prev = trace[first-1] if first else self.initial()
        for i in range(first, 6):
            prev = new.advance(i, prev)
            trace[i] = prev
        return trace

    def telemetry(self, shifted=False):
        """Only noisy proxies leave the simulator. No labels, identifiers or truth bits."""
        r = random.Random(self.seed + 177509)
        before = self.initial()
        measurements = []
        for i, after in enumerate(self.trace()):
            changed = before != after
            carried = before != self.initial()
            # Failed transformations tend to be slower and less internally consistent.
            # Calendar is a withheld workload with a different base latency.
            latency = 1.0 + .14*(self.domain=="Calendar") + .29*changed + .09*carried + r.gauss(0,.26)
            drift = .14 + (.23 if shifted else .40)*changed + .12*carried + r.gauss(0,.20)
            uncertainty = .20 + (.09 if shifted else .27)*changed + .09*carried + r.gauss(0,.17)
            measurements.extend((round(max(.05,latency),4), round(min(1,max(0,drift)),4),
                                 round(min(1,max(0,uncertainty)),4)))
            before = after
        return measurements

def dataset(size=25000, seed=730):
    """One independent random draw per seed. 80% development, 20% withheld calendar."""
    rng = random.Random(seed)
    for i in range(size):
        domain = list(DOMAINS)[i%5]
        faults = () if rng.random()<.20 else (rng.randrange(6),)
        yield Case(domain, 10_000 + i, faults)
