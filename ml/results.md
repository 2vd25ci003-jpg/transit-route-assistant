# TransitAI Benchmark Results

> **Note**: All metrics below are measured from real runs on **synthetic Hubli-Dharwad data** (`data/generate.py`) and **simulated** bus operations. Generated: `2026-12-05 12:56 UTC`.

## 1. Demand Forecast (Random Forest vs Previous-Week Baseline)
| Model | Test MAE | Test RMSE |
| :--- | ---: | ---: |
| Naive Baseline (Prev Week) | 3.92 | 6.06 |
| Random Forest | 3.44 | 5.28 |

- **MAE improvement**: `+12.2%`
- **RMSE improvement**: `+12.9%`

## 2. Fleet Dispatch Optimizer (OR-Tools vs Nearest-Neighbor Baseline)
| Instance | Nearest-Neighbor Baseline | OR-Tools Distance | Savings |
| :--- | ---: | ---: | ---: |
| 2 buses (15 stops) | 73.707 km | 69.707 km | +5.43% |
| 3 buses (15 stops) | 105.004 km | 73.847 km | +29.67% |
| 4 buses (15 stops) | 137.219 km | 81.793 km | +40.39% |

## 3. Bus Bunching & Holding Strategy (Simulated, 5 Seeds: [42, 43, 44, 45, 46])
| Mode | Headway Mean (min) | Headway StdDev (min) | Bunching Events (<4m) |
| :--- | ---: | ---: | ---: |
| Without Holding (Simulated) | 6.7 | 5.86 | 35 |
| With Holding (Simulated) | 6.38 | 4.8 | 31 |

- **Headway StdDev reduction**: `18.1%`

## 4. `/routes/search` Latency (60 stop-pair queries)
- **p50 latency**: `10.9 ms`
- **p95 latency**: `13.67 ms` (Target: `< 1000 ms` — **PASS**)
- **Max latency**: `25.67 ms`
