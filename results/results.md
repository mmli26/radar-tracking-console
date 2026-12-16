# Tracking results

Simulated radar with illustrative settings. `recorded_*` scenarios follow real flight
paths; the rest are synthetic. Each value is the mean ± standard deviation over
20 seeded runs of 400 s.

| Scenario | Settings | Track error, m | Raw error, m | Coasting error, m | Time tracked | False tracks | ID switches |
|---|---|---|---|---|---|---|---|
| straight | default | 121 ± 13 | 166 ± 12 | 192 ± 53 | 97.8 ± 0.5% | 0.00 ± 0.00 | 0.00 ± 0.00 |
| straight | noise x3 | 306 ± 37 | 499 ± 36 | 421 ± 114 | 97.8 ± 0.5% | 0.00 ± 0.00 | 0.00 ± 0.00 |
| straight | 30% missed | 127 ± 13 | 164 ± 14 | 207 ± 37 | 96.1 ± 2.1% | 0.00 ± 0.00 | 0.05 ± 0.22 |
| straight | 5 clutter | 121 ± 13 | 166 ± 12 | 196 ± 52 | 97.8 ± 0.5% | 0.05 ± 0.22 | 0.00 ± 0.00 |
| straight | all three | 326 ± 33 | 493 ± 42 | 436 ± 67 | 96.1 ± 2.1% | 0.45 ± 0.60 | 0.05 ± 0.22 |
| crossing | default | 103 ± 7 | 138 ± 7 | 166 ± 27 | 97.7 ± 0.4% | 0.00 ± 0.00 | 0.00 ± 0.00 |
| crossing | noise x3 | 261 ± 22 | 414 ± 20 | 368 ± 71 | 97.7 ± 0.4% | 0.00 ± 0.00 | 0.00 ± 0.00 |
| crossing | 30% missed | 106 ± 7 | 138 ± 11 | 180 ± 26 | 96.2 ± 1.9% | 0.00 ± 0.00 | 0.10 ± 0.31 |
| crossing | 5 clutter | 103 ± 7 | 138 ± 7 | 166 ± 27 | 97.7 ± 0.4% | 0.05 ± 0.22 | 0.00 ± 0.00 |
| crossing | all three | 275 ± 21 | 414 ± 32 | 380 ± 51 | 96.1 ± 2.1% | 0.60 ± 0.60 | 0.10 ± 0.31 |
| turning | default | 120 ± 12 | 158 ± 13 | 191 ± 44 | 97.8 ± 0.5% | 0.00 ± 0.00 | 0.00 ± 0.00 |
| turning | noise x3 | 318 ± 37 | 474 ± 40 | 451 ± 93 | 97.8 ± 0.5% | 0.00 ± 0.00 | 0.00 ± 0.00 |
| turning | 30% missed | 125 ± 16 | 156 ± 16 | 230 ± 46 | 96.0 ± 2.0% | 0.00 ± 0.00 | 0.10 ± 0.31 |
| turning | 5 clutter | 120 ± 12 | 158 ± 13 | 191 ± 44 | 97.7 ± 0.6% | 0.05 ± 0.22 | 0.00 ± 0.00 |
| turning | all three | 333 ± 49 | 467 ± 48 | 469 ± 96 | 95.9 ± 2.2% | 0.45 ± 0.60 | 0.10 ± 0.31 |
| recorded_busy | default | 154 ± 7 | 205 ± 6 | 273 ± 56 | 97.6 ± 0.2% | 0.00 ± 0.00 | 0.30 ± 0.57 |
| recorded_busy | noise x3 | 395 ± 21 | 615 ± 19 | 556 ± 50 | 97.5 ± 0.2% | 0.00 ± 0.00 | 0.35 ± 0.74 |
| recorded_busy | 30% missed | 161 ± 8 | 206 ± 5 | 304 ± 37 | 95.6 ± 1.2% | 0.00 ± 0.00 | 1.90 ± 1.41 |
| recorded_busy | 5 clutter | 154 ± 7 | 205 ± 6 | 269 ± 46 | 97.5 ± 0.3% | 0.05 ± 0.22 | 0.25 ± 0.55 |
| recorded_busy | all three | 420 ± 24 | 618 ± 16 | 590 ± 41 | 95.1 ± 1.3% | 0.55 ± 0.83 | 2.20 ± 1.40 |
| recorded_few | default | 135 ± 7 | 183 ± 8 | 229 ± 42 | 97.5 ± 0.5% | 0.00 ± 0.00 | 0.05 ± 0.22 |
| recorded_few | noise x3 | 341 ± 20 | 548 ± 23 | 491 ± 56 | 97.4 ± 0.5% | 0.00 ± 0.00 | 0.05 ± 0.22 |
| recorded_few | 30% missed | 142 ± 7 | 183 ± 8 | 248 ± 33 | 95.8 ± 1.6% | 0.00 ± 0.00 | 0.35 ± 0.59 |
| recorded_few | 5 clutter | 135 ± 7 | 183 ± 8 | 228 ± 42 | 97.3 ± 0.5% | 0.15 ± 0.37 | 0.05 ± 0.22 |
| recorded_few | all three | 367 ± 22 | 550 ± 25 | 519 ± 40 | 95.3 ± 1.7% | 0.50 ± 1.00 | 0.50 ± 0.69 |

Each scan, aircraft and established (confirmed or coasting) tracks are paired one to one
within 2 km. Pairs from the previous scan are kept while they still fit.

- **Track error** is the RMS distance from the reference path, over paired tracks with a
  fresh detection. Paired tracks without one are in **coasting error**.
- **Raw error** is the same measure for the detections themselves, without clutter.
- **Time tracked** is the share of aircraft-scans that have a paired track. A track more
  than 2 km off counts as not tracking, and is left out of the error columns.
- **False tracks** is how many established tracks never matched an aircraft, per run.
- **ID switches** is how often an aircraft's track changed number, per run.

## Maneuver setting

The filter's process noise (`MANEUVER_Q`) sets how hard it expects aircraft to turn.
Default radar settings, same seeds.

| Scenario | Setting | Track error, m | ID switches |
|---|---|---|---|
| straight | 1 | 85 ± 12 | 0.00 ± 0.00 |
| straight | 20 | 109 ± 13 | 0.00 ± 0.00 |
| straight | 80 | 121 ± 13 | 0.00 ± 0.00 |
| straight | 320 | 133 ± 13 | 0.00 ± 0.00 |
| turning | 1 | 182 ± 22 | 8.80 ± 0.77 |
| turning | 20 | 128 ± 14 | 0.00 ± 0.00 |
| turning | 80 | 120 ± 12 | 0.00 ± 0.00 |
| turning | 320 | 128 ± 12 | 0.00 ± 0.00 |
| recorded_busy | 1 | 161 ± 11 | 38.15 ± 1.60 |
| recorded_busy | 20 | 158 ± 8 | 9.95 ± 2.09 |
| recorded_busy | 80 | 154 ± 7 | 0.30 ± 0.57 |
| recorded_busy | 320 | 164 ± 6 | 0.05 ± 0.22 |

Regenerate with `.venv/bin/python backend/scripts/run_results.py`.
