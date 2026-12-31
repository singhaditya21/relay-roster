"use strict";

/**
 * Plan at most one contiguous shift per person. All times are integer, half-open
 * slot ranges. Optimize coverage, then headcount, then squared shift lengths.
 * The function never mutates the request or retains schedules across calls.
 */
function plan({ people, slots, need }) {
  if (!Number.isInteger(slots) || slots < 1 || slots > 16) {
    throw new RangeError("slots must be an integer from 1 through 16");
  }
  if (need !== 1 && need !== 2) {
    throw new RangeError("need must be 1 or 2");
  }
  if (!Array.isArray(people) || people.length > 6) {
    throw new RangeError("people must be an array with at most six entries");
  }
  for (const p of people) {
    if (!p || typeof p.name !== "string" ||
        !Number.isInteger(p.from) || !Number.isInteger(p.to) ||
        !Number.isInteger(p.max) || p.from < 0 || p.from > p.to ||
        p.to > slots || p.max < 0 || p.max > slots) {
      throw new RangeError("Each volunteer needs a name, 0 <= from <= to <= slots and 0 <= max <= slots");
    }
  }

  const n = people.length;
  // One staff change outweighs every possible change in sum(length²).
  // One covered slot then outweighs every possible secondary change.
  const staffCost = n * slots * slots + 1;
  const coverageValue = (n + 1) * staffCost;

  // t is the first free position. With two positions, b is the time the
  // other one becomes free (b == t if both are free). Their identities don't
  // matter. All earlier decisions are summarized by these times and the mask.
  const width = slots + 1;
  const size = (1 << n) * width * width;
  const memo = new Int32Array(size).fill(-1);
  const picked = new Int8Array(size).fill(-1);
  const end = new Uint8Array(size);
  const index = (mask, t, b) => (mask * width + t) * width + b;

  function best(mask, t, b) {
    if (t === slots || mask === (1 << n) - 1) return 0;
    const state = index(mask, t, b);
    if (memo[state] !== -1) return memo[state];

    // Strict comparisons break ties by earliest start, then input order,
    // then longer first shift. Waiting is considered last.
    let score = 0;
    for (let i = 0; i < n; i++) {
      const p = people[i];
      if ((mask & (1 << i)) || t < p.from) continue;
      for (let until = Math.min(p.to, t + p.max); until > t; until--) {
        const len = until - t;
        const first = need === 1 ? until : Math.min(until, b);
        const future = best(mask | (1 << i), first, Math.max(until, b));
        const total = len * coverageValue - staffCost - len * len + future;
        if (total > score) {
          score = total;
          picked[state] = i;
          end[state] = until;
        }
      }
    }

    const wait = best(mask, t + 1, Math.max(t + 1, b));
    if (wait > score) {
      score = wait;
      picked[state] = -1;
    }
    memo[state] = score;
    return score;
  }

  best(0, 0, 0);
  const shifts = [];
  const missing = new Uint8Array(slots).fill(need);
  let covered = 0;
  let mask = 0, t = 0, b = 0;
  while (t < slots) {
    const state = index(mask, t, b);
    const person = picked[state];
    if (person === -1) {
      t++;
      b = Math.max(b, t);
      continue;
    }
    const to = end[state];
    shifts.push({ person, from: t, to });
    for (let j = t; j < to; j++) missing[j]--;
    covered += to - t;
    mask |= 1 << person;
    t = need === 1 ? to : Math.min(to, b);
    b = Math.max(to, b);
  }

  // Keep each maximal constant shortfall together, even when one slot is
  // missing two people and the next slot is missing just one.
  const gaps = [];
  for (let from = 0; from < slots;) {
    let to = from + 1;
    while (to < slots && missing[to] === missing[from]) to++;
    if (missing[from]) gaps.push({ from, to, missing: missing[from] });
    from = to;
  }
  return { shifts, gaps, covered, required: slots * need };
}

if (typeof module !== "undefined") module.exports = { plan };
