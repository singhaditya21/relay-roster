"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const { plan } = require("./engine.js");

const volunteer = (from, to, max = to - from, name = "Alex") => ({ name, from, to, max });
const shift = (person, from, to) => ({ person, from, to });
const gap = (from, to, missing) => ({ from, to, missing });

test("loads as a classic script without a bundler or module globals", () => {
  const context = {};
  vm.runInNewContext(readFileSync(require.resolve("./engine.js"), "utf8"), context);
  assert.deepEqual(Object.keys(context), ["plan"]);
  assert.equal(context.plan({ people: [volunteer(0, 1)], slots: 1, need: 1 }).covered, 1);
});

test("one change to an earliest start eliminates a half-hour gap", () => {
  const people = [
    volunteer(0, 6, 6, "Maya"), volunteer(0, 6, 6, "Dev"),
    volunteer(6, 12, 6, "Noor"), volunteer(7, 12, 6, "Ravi"),
  ];
  const request = { people, slots: 12, need: 2 };
  assert.deepEqual(plan(request), {
    shifts: [shift(0, 0, 6), shift(1, 0, 6), shift(2, 6, 12), shift(3, 7, 12)],
    gaps: [gap(6, 7, 1)], covered: 23, required: 24,
  });
  people[3].from = 6;
  assert.deepEqual(plan(request), {
    shifts: [shift(0, 0, 6), shift(1, 0, 6), shift(2, 6, 12), shift(3, 6, 12)],
    gaps: [], covered: 24, required: 24,
  });
});

test("zero availability, zero cap and an empty roster preserve demand", () => {
  for (const people of [[], [volunteer(1, 1), volunteer(0, 3, 0)]]) {
    assert.deepEqual(plan({ people, slots: 3, need: 2 }), {
      shifts: [], gaps: [gap(0, 3, 2)], covered: 0, required: 6,
    });
  }
});

test("gaps coalesce exactly while the shortfall stays constant", () => {
  const people = [volunteer(2, 4), volunteer(4, 5), volunteer(3, 4)];
  assert.deepEqual(plan({ people, slots: 6, need: 2 }).gaps,
    [gap(0, 2, 2), gap(2, 3, 1), gap(4, 5, 1), gap(5, 6, 2)]);
  assert.deepEqual(plan({ people: people.slice(0, 2), slots: 6, need: 2 }).gaps,
    [gap(0, 2, 2), gap(2, 5, 1), gap(5, 6, 2)]);
});

test("saves a flexible volunteer for later rather than taking the longest shift first", () => {
  const people = [volunteer(0, 6, 4), volunteer(0, 2)];
  assert.deepEqual(plan({ people, slots: 6, need: 1 }).shifts, [shift(1, 0, 2), shift(0, 2, 6)]);
});

test("a flexible volunteer cannot split around somebody else's shift", () => {
  const people = [volunteer(0, 6, 4), volunteer(2, 4)];
  assert.equal(plan({ people, slots: 6, need: 1 }).covered, 4);
});

test("minimum headcount outranks balance, then squared lengths favor even shares", () => {
  const people = [volunteer(0, 8, 7), volunteer(0, 8, 7), volunteer(0, 8, 7)];
  assert.deepEqual(plan({ people, slots: 8, need: 1 }).shifts, [shift(0, 0, 4), shift(1, 4, 8)]);
  people.push(volunteer(0, 8));
  assert.deepEqual(plan({ people, slots: 8, need: 1 }).shifts, [shift(3, 0, 8)]);
});

test("identical names are distinct people and tied results are deterministic and pure", () => {
  const people = Object.freeze([volunteer(0, 5, 4), volunteer(0, 5, 4)].map(Object.freeze));
  const input = Object.freeze({ people, slots: 5, need: 1 });
  const first = plan(input);
  assert.deepEqual(first.shifts, [shift(0, 0, 3), shift(1, 3, 5)]);
  first.shifts[0].to = 4;
  assert.deepEqual(plan(input).shifts, [shift(0, 0, 3), shift(1, 3, 5)]);
});

test("full size, simultaneous starts, exact double coverage and no overbooking", () => {
  const people = Array.from({ length: 6 }, () => volunteer(0, 16));
  assert.deepEqual(plan({ people, slots: 16, need: 2 }), {
    shifts: [shift(0, 0, 16), shift(1, 0, 16)], gaps: [], covered: 32, required: 32,
  });
});

test("rejects invalid ranges before allocating schedule state", () => {
  const input = { people: [], slots: 4, need: 1 };
  for (const changes of [{ slots: 17 }, { slots: 0 }, { slots: 1.5 }, { need: 0 }, { need: 3 },
    { people: null }, { people: Array(7).fill(volunteer(0, 1)) }]) {
    assert.throws(() => plan({ ...input, ...changes }), RangeError);
  }
  for (const p of [null, {}, volunteer(-1, 4), volunteer(2, 1), volunteer(0, 5),
    volunteer(0, 3, -1), volunteer(0, 2, 5), volunteer(0, 3, 1.5), volunteer(NaN, 3)]) {
    assert.throws(() => plan({ ...input, people: [p] }), RangeError);
  }
});

// Independent oracle: choose an interval or no work for each person. Track
// actual slot occupancy, never a release-time state or packed objective.
function brute({ people, slots, need }) {
  const counts = Array(slots).fill(0);
  let optimum = [0, 0, 0];
  function enumerate(i, covered, staff, squares) {
    if (i === people.length) {
      const [oldC, oldN, oldS] = optimum;
      if (covered > oldC || (covered === oldC &&
          (staff < oldN || (staff === oldN && squares < oldS)))) {
        optimum = [covered, staff, squares];
      }
      return;
    }
    enumerate(i + 1, covered, staff, squares);
    const p = people[i];
    for (let a = p.from; a < p.to; a++) {
      for (let b = a + 1; b <= p.to && b - a <= p.max; b++) {
        if (counts.slice(a, b).includes(need)) break;
        for (let j = a; j < b; j++) counts[j]++;
        enumerate(i + 1, covered + b - a, staff + 1, squares + (b - a) ** 2);
        for (let j = a; j < b; j++) counts[j]--;
      }
    }
  }
  enumerate(0, 0, 0, 0);
  return optimum;
}

function verify(input) {
  const { people, slots, need } = input;
  const { shifts, gaps, covered, required } = plan(input);
  const used = new Set();
  const open = Array(slots).fill(need);
  let total = 0, squares = 0;
  for (const { person, from, to } of shifts) {
    const p = people[person];
    assert.ok(p && !used.has(person));
    used.add(person);
    assert.ok(Number.isInteger(from) && Number.isInteger(to) && from < to);
    assert.ok(p.from <= from && to <= p.to && to - from <= p.max);
    total += to - from;
    squares += (to - from) ** 2;
    for (let j = from; j < to; j++) assert.ok(--open[j] >= 0);
  }
  const expectedGaps = [];
  open.forEach((missing, j) => {
    if (missing === 0) return;
    if (open[j - 1] === missing) expectedGaps.at(-1).to++;
    else expectedGaps.push(gap(j, j + 1, missing));
  });
  assert.equal(covered, total);
  assert.equal(required, slots * need);
  assert.deepEqual(gaps, expectedGaps);
  assert.deepEqual([covered, shifts.length, squares], brute(input), JSON.stringify(input));
}

test("matches exhaustive search on all 3,542 unordered rosters with three people and four slots", () => {
  // Each nonempty feasible window and cap, plus one unavailable option.
  const choices = [volunteer(0, 0)];
  for (let a = 0; a < 4; a++) {
    for (let b = a + 1; b <= 4; b++) {
      for (let max = 1; max <= b - a; max++) choices.push(volunteer(a, b, max));
    }
  }
  let checked = 0;
  for (let i = 0; i < choices.length; i++) {
    for (let j = i; j < choices.length; j++) {
      for (let k = j; k < choices.length; k++) {
        for (const need of [1, 2]) {
          verify({ people: [choices[i], choices[j], choices[k]], slots: 4, need });
          checked++;
        }
      }
    }
  }
  assert.equal(checked, 3542);
});

test("matches brute force on 300 seeded larger rosters including arbitrary input order", () => {
  let seed = 56123;
  function random(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed * n / 4294967296);
  }
  for (let i = 0; i < 300; i++) {
    const slots = 3 + random(6);
    const people = Array.from({ length: 4 + random(3) }, () => {
      const from = random(slots);
      return volunteer(from, from + 1 + random(slots - from), 1 + random(slots));
    });
    verify({ people, slots, need: 1 + random(2) });
  }
});
