# rewindThis

REWIND is a local simulator for investigating where a request went wrong in a six-stage AI pipeline. You can inspect each stage, compare two models' predictions, and replay a proposed repair to see if it fixes the final result.

In the first example, a customer asks for two paneer burgers without cheese. The translation step changes the order to cheese burgers. The tool records exactly what it received. Repairing the tool leaves the order wrong. Repairing the translation and replaying the remaining steps restores the original order.

## Run locally

The simulator runs on Python 3.10 or newer with the standard library. The repository includes the trained weights.

```sh
git clone https://github.com/armonista/rewindThis.git
cd rewindThis
python -B server.py --open
```

Open [127.0.0.1:8787](http://127.0.0.1:8787) if the browser does not open automatically. Use `python3` if needed. On Windows you can also run `Start REWIND.cmd`, which chooses a free port. Press Ctrl+C in the terminal to stop the server.

## Try an investigation

1. In **Trace lab**, open **The wrong burger**. Compare the outputs of Speech and Translation.
2. Select **Tool call** and choose **Repair & replay**. Reset the trace and repeat with **Translation**.
3. Open **Two errors in one cart**. Try a single repair before using **Find smallest fix**. The search tests individual stages and then pairs against the known reference.
4. In **Challenge**, spend a limited budget on checks to locate one hidden fault. Compare your choices with the learned policy.

[View the interface](lab.png)

## How it works

The simulator passes an item and a quantity or time through speech, translation, memory, planning, a tool call and execution. Each stage normally preserves the two values. A planted fault changes one of them. The simulator generates three noisy measurements per stage from those changes and any earlier error.

- **Detection and attribution.** A binary logistic model estimates whether a failure occurred. A multiclass logistic model and a small neural network independently rank six possible fault locations and a healthy state. Both rankers use only the 18 measurements.
- **Replay.** A repair makes the selected stage preserve its input. The simulator keeps the earlier steps fixed, runs the rest again and checks the final values against the reference.
- **Budgeted inspection.** A separate tabular Q-learning agent chooses which stage to check next. Its state consists of the remaining range of possible faults and the credits left. This game assumes a single persistent error and reliable checks.

## Results and limitations

The classifiers trained on 20,000 simulated examples from food delivery, travel, shopping and support. The evaluation used 5,000 held-out Calendar examples. A second pass weakened the drift and uncertainty signals on the same examples.

| Attribution model | Calendar accuracy | Weaker signals |
| --- | ---: | ---: |
| Majority class | 19.56% | 19.56% |
| Multiclass logistic regression | 81.90% | 53.54% |
| Neural network | 80.70% | 52.96% |

The separate binary detector flagged 509 of 978 healthy cases at a 0.5 threshold. At an eight-credit budget, both Q-learning and bisection isolated all six possible fault positions. Their mean costs were 6.33 and 6.67 credits respectively.

These results measure behavior in a controlled simulator. All workloads share the same fault mechanism, and the generator uses the planted errors to create diagnostic signals. The benchmark covers healthy and single-fault traces. Multi-fault replay is available for exploration. Performance on real agent traces remains untested.

The [saved metrics](models/metrics.json) include confusion matrices and inspection results for each budget.

## Optional local language model

With Ollama running on the same computer, run `ollama pull qwen2.5:3b` and open **Local LLM**. It sends two fictional order phrases to the local model on port 11434 and checks the returned item and quantity. The project uses the pretrained model for inference only. These responses are separate from the synthetic benchmark.

## Tests and reproduction

Run the core tests from the repository root.

```sh
python -B -m unittest discover -s tests -v
```

To reproduce training, activate a fresh virtual environment with Python 3.13. The commands below write to a separate directory and leave the bundled models intact.

```sh
python -m pip install -r requirements-train.txt
python -B train.py --out runs/reproduction --export
```

The recorded run used Python 3.13.5, fixed random seeds and one CPU thread per numerical library. Floating-point results can vary across systems. The [compressed dataset](models/observations.csv.gz) includes metadata in the first four columns followed by the 18 model inputs.

The optional browser test requires Node.js, Playwright and Microsoft Edge. With the server on port 8787, run `node tests/interface.cjs`. Set `REWIND_LIVE=1` to include the local language model.

## Project files

| Path | Contents |
| --- | --- |
| [rewind/](rewind/) | Simulator, model inference and Q-learning policy |
| [server.py](server.py) and [web/](web/) | Local HTTP server and browser interface |
| [train.py](train.py) | Dataset generation, model training and evaluation |
| [models/](models/) | Dataset, fitted weights, Q table and metrics |
| [tests/](tests/) | Python unit tests and optional browser checks |

REWIND is an AI-assisted student project.
