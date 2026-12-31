# Shift planner

Load `engine.js` with a classic script tag. It defines a single global function, `plan`. Node callers can use `const { plan } = require("./engine.js")`. The function runs locally with no dependencies, storage, clock, random input, or network calls.

## Try it

```js
const request = {
  slots: 12, need: 2,
  people: [
    { name: "Maya", from: 0, to: 6, max: 6 },
    { name: "Dev",  from: 0, to: 6, max: 6 },
    { name: "Noor", from: 6, to: 12, max: 6 },
    { name: "Ravi", from: 7, to: 12, max: 6 }
  ]
};
const before = plan(request);    // 23/24, gaps = [{ from: 6, to: 7, missing: 1 }]
request.people[3].from = 6;      // Ravi confirms a half-hour earlier start
const after = plan(request);     // 24/24, no gaps
```

All times count half-hours from opening. An event starting at 09:00 has a gap from 12:00 to 12:30 in the example. `from` is inclusive and `to` exclusive. The cap `max` is a duration, so a cap of 6 permits up to three hours. A person may work one uninterrupted shift or none. Availability and caps are hard limits. Never change them without the volunteer's agreement.

- Use 1–16 slots, constant demand of 1 or 2, and 0–6 people. Empty rosters show total unmet demand.
- Each name is a string. Integer offsets satisfy `0 <= from <= to <= slots` and `0 <= max <= slots`. An empty window or zero cap means unavailable. Invalid ranges raise `RangeError`.
- Each shift reports `{ person, from, to }`. The zero-based roster index identifies the volunteer even when names match. Names never decide the result.
- `required` and `covered` count person-slots. Divide by two for person-hours. Each gap reports `{ from, to, missing }` for a maximal interval with the same positive shortfall. Multiplying missing headcount by gap length and summing gives `required - covered`.

## What the planner optimizes

1. Maximize assigned person-slots without exceeding demand anywhere.
2. Among schedules with that coverage, minimize people needed.
3. Among remaining schedules, minimize the sum of squared shift lengths. With total work and headcount fixed, this minimizes variance among selected volunteers. It does not balance historical work, preferences, or the frequency with which a person is chosen.

Tied schedules favor the earliest next start, then lower input index, then longer next shift. Changing roster order can change who works a tie.

## Why the answer is exact

The search records which people have already taken a shift and the next free time for each interchangeable position. Let `t` be the earlier free time and `b` the later. For single coverage use `b = t`. A feasible continuation can either leave the next free slot unused or start an unused person at `t`. The search checks every legal duration and updates the sorted free times. If two people can start together, the second position remains free at `t` until another decision is made. Each step advances time or consumes an unused person. These cases include every feasible schedule. Memoizing the best remaining score per state avoids recomputing equivalent continuations.

For `n` people and `s` slots the sum of squared lengths is at most `n × s²`. The score subtracts `A = n × s² + 1` for each person used and adds `(n + 1) × A` for each covered slot. These weights make any improvement in a higher priority worth more than every possible lower-priority change combined. Scores fit safely in signed 32-bit integers at the stated limits.

At most `2^n × (s + 1)(s + 2) / 2` states are reachable. Each checks up to `n × s` shifts and one wait. The three typed arrays use at most 110,976 bytes in total. The planner never keeps a previous run's results.

## Verify

Run `node --test` in this directory. The tests compare feasibility, reconstructed gaps and all three objective values against independent brute-force interval enumeration. This covers 3,542 combinations of three-person rosters and demand over four slots, plus 300 seeded four-to-six-person cases. Separate cases cover the maximum dimensions, deterministic ties, duplicate names, no availability, input immutability, contiguous shifts and the example above.
