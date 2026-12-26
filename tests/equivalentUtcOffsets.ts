import { expect } from "@jest/globals";

// Luxon can serialize the system zone as +00:00 and a parsed UTC offset as Z.
// Require identical date, time and precision in both representations.
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}(?:Z|\+00:00)$/;

expect.addEqualityTesters([
  (a, b) => {
    if (typeof a !== "string" || typeof b !== "string") return undefined;
    if (!utcTimestamp.test(a) || !utcTimestamp.test(b)) return undefined;
    return a.replace(/\+00:00$/, "Z") === b.replace(/\+00:00$/, "Z");
  },
]);
