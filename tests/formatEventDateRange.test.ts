import { DateTime } from "luxon";
import { stringify } from "yaml";
import {
  parse,
  formatEventDateRange,
  toDateRange,
  isEvent,
  iter,
  expand,
  type CustomDateSyntaxRule,
  type DateRange,
} from "../src";

const dayRule: CustomDateSyntaxRule = {
  pattern: "^release (\\d{4}_\\d{2}_\\d{2})$",
  from: { group: 1, format: "yyyy_MM_dd" },
  duration: "2 days",
};
const rangeRule: CustomDateSyntaxRule = {
  pattern: "^(\\d{2}\\.\\d{2}\\.\\d{4}) - (\\d{2}\\.\\d{2}\\.\\d{4})$",
  from: { group: 1, format: "MM.dd.yyyy" },
  to: { group: 2, format: "MM.dd.yyyy" },
  output: { template: "{from} - {to}" },
};

function document(body: string, dateFormat?: unknown, timezone = "UTC") {
  const header = { timezone, ...(dateFormat ? { dateFormat } : {}) };
  const prefix = `---\n${stringify(header)}---\n`;
  const timeline = parse(prefix + body);
  const events = [...iter(timeline.events)]
    .map((e) => e.eventy)
    .filter(isEvent);
  const event = events[events.length - 1];
  expect(event).toBeDefined();
  const original = toDateRange(event.dateRangeIso);
  return {
    timeline,
    event,
    original,
    format: (range: DateRange, candidates?: string[]) =>
      formatEventDateRange(event, range, timeline, { candidates }),
    expectRoundTrip(text: string | undefined, range: DateRange) {
      expect(text).toBeDefined();
      // Reparse the complete document, including prior events and group zones.
      const edited =
        prefix +
        body.slice(0, event.textRanges.datePart.from - prefix.length) +
        text +
        body.slice(event.textRanges.datePart.to - prefix.length);
      const reparsed = parse(edited);
      expect(reparsed.parseMessages.filter((m) => m.type === "error")).toEqual(
        [],
      );
      const reparsedEvents = [...iter(reparsed.events)]
        .map((e) => e.eventy)
        .filter(isEvent);
      expect(reparsedEvents).toHaveLength(events.length);
      const actual = reparsedEvents[reparsedEvents.length - 1];
      expect(actual.firstLine.rest).toBe(event.firstLine.rest);
      expect(actual.recurrence).toEqual(event.recurrence);
      expect(+toDateRange(actual.dateRangeIso).fromDateTime).toBe(
        +range.fromDateTime,
      );
      expect(+toDateRange(actual.dateRangeIso).toDateTime).toBe(
        +range.toDateTime,
      );
    },
  };
}

function shifted(range: DateRange, days: number): DateRange {
  return {
    fromDateTime: range.fromDateTime.plus({ days }),
    toDateTime: range.toDateTime.plus({ days }),
  };
}

describe("Formatting timeline edits", () => {
  test("validates custom replacements with the existing recurrence suffix intact", () => {
    const doc = document("2026-04-03 every year: Anniversary", [
      {
        ...dayRule,
        duration: "1 day",
        output: { template: "release {from}", fromFormat: "yyyy_MM_dd" },
      },
    ]);
    const range = shifted(doc.original, 1);
    const text = doc.format(range);
    expect(text).toBe("2026-04-04");
    doc.expectRoundTrip(text, range);
  });

  test("allows editing recurring events after expansion populates dtstart", () => {
    const doc = document("2026-04-03 every year: Anniversary");
    expand(doc.original, doc.event.recurrence!, 2);
    expect(doc.event.recurrence!.dtstart).toBeDefined();
    const before = JSON.stringify(doc.timeline);
    expect(doc.format(shifted(doc.original, 1))).toBe("2026-04-04");
    expect(JSON.stringify(doc.timeline)).toBe(before);
  });

  test.each(["// ", "section ", "  // ", "  section "])(
    "rejects output templates that become comments or sections: %s",
    (prefix) => {
      const doc = document("2026-04-03: Event", [
        {
          pattern: `^${prefix}(\\d{4}-\\d{2}-\\d{2})$`,
          from: "$1",
          fromFormat: "yyyy-MM-dd",
          output: { template: `${prefix}{from}` },
        },
      ]);
      const range = shifted(doc.original, 1);
      const text = doc.format(range);
      expect(text).toBe("2026-04-04");
      doc.expectRoundTrip(text, range);
    },
  );

  test.each(["// ", "section "])(
    "leaves the document unchanged when priority only permits unsafe output: %s",
    (prefix) => {
      const doc = document("release 2026_04_03: Event", {
        priority: "only",
        rules: [
          {
            pattern: `^(?:release |${prefix})(\\d{4})_(\\d{2})_(\\d{2})$`,
            from: "$1-$2-$3",
            fromFormat: "yyyy-MM-dd",
            output: { template: `${prefix}{from}`, fromFormat: "yyyy_MM_dd" },
          },
        ],
      });
      const before = JSON.stringify(doc.timeline);
      expect(doc.format(shifted(doc.original, 1))).toBeUndefined();
      expect(JSON.stringify(doc.timeline)).toBe(before);
    },
  );

  test("rejected section candidates do not alter nested groups or prior IDs", () => {
    const doc = document(
      "section Group\ntimezone: America/New_York\n2026-04-01: Previous !previous\nsection Nested\n  2026-04-03 every year: Anniversary !anniversary\nendSection\nendSection",
      [
        {
          pattern: "^section (\\d{4}-\\d{2}-\\d{2}) every year$",
          from: "$1",
          fromFormat: "yyyy-MM-dd",
          output: { template: "section {from}" },
        },
      ],
    );
    const before = JSON.stringify(doc.timeline);
    const range = shifted(doc.original, 1);
    const text = doc.format(range);
    expect(text).toBe("2026-04-04");
    expect(JSON.stringify(doc.timeline)).toBe(before);
    doc.expectRoundTrip(text, range);
  });

  test("preserves a custom prefix, date capture and fixed duration on moves", () => {
    const doc = document("release 2026_04_03: Ship it", [dayRule]);
    const range = shifted(doc.original, 3);
    const text = doc.format(range);
    expect(text).toBe("release 2026_04_06");
    expect(doc.event.customDateRule).toBe(0);
    doc.expectRoundTrip(text, range);
  });

  test("updates a full-match date format without additional configuration", () => {
    const doc = document("03.04.2026: Day", [
      { pattern: "^\\d{2}\\.\\d{2}\\.\\d{4}$", fromFormat: "dd.MM.yyyy" },
    ]);
    const range = shifted(doc.original, 1);
    expect(doc.format(range)).toBe("04.04.2026");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("preserves literal separators and inclusive written ends when resizing", () => {
    const doc = document("01.15.2026 - 01.18.2026: Range", [
      { ...rangeRule, output: undefined },
    ]);
    const range = {
      ...doc.original,
      toDateTime: doc.original.toDateTime.plus({ days: 2 }),
    };
    expect(doc.format(range)).toBe("01.15.2026 - 01.20.2026");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("supports shorthand capture references and identical captures", () => {
    const doc = document("01.15.2026 - 01.15.2026: Same day", [
      {
        ...rangeRule,
        from: "$1",
        to: "$2",
        fromFormat: "MM.dd.yyyy",
        toFormat: "MM.dd.yyyy",
        output: undefined,
      },
    ]);
    const range = {
      ...doc.original,
      toDateTime: doc.original.toDateTime.plus({ days: 1 }),
    };
    expect(doc.format(range)).toBe("01.15.2026 - 01.16.2026");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("uses an explicit output template for rearranged captures", () => {
    const doc = document("week 03/2026: Week", [
      {
        pattern: "^week (\\d{2})/(\\d{4})$",
        from: "$2-W$1",
        fromFormat: "kkkk-'W'WW",
        duration: "1 week",
        output: { template: "week {from}", fromFormat: "WW/kkkk" },
      },
    ]);
    const range = shifted(doc.original, 7);
    expect(doc.format(range)).toBe("week 04/2026");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("can switch to another custom rule to express a resize under priority only", () => {
    const doc = document("release 2026_04_03: Release", {
      priority: "only",
      rules: [dayRule, rangeRule],
    });
    const range = {
      ...doc.original,
      toDateTime: doc.original.toDateTime.plus({ days: 1 }),
    };
    expect(doc.format(range)).toBe("04.03.2026 - 04.05.2026");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("refuses an unrepresentable resize under priority only", () => {
    const doc = document("release 2026_04_03: Release", {
      priority: "only",
      rules: [dayRule],
    });
    expect(
      doc.format({
        ...doc.original,
        toDateTime: doc.original.toDateTime.plus({ days: 1 }),
      }),
    ).toBeUndefined();
  });

  test("falls back to a built-in range when custom syntax cannot express a resize", () => {
    const doc = document("release 2026_04_03: Release", [dayRule]);
    const range = {
      ...doc.original,
      toDateTime: doc.original.toDateTime.plus({ days: 1 }),
    };
    expect(doc.format(range)).toBe("2026-04-03 / 2026-04-05");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("priority last still accepts custom syntax when no built-in matches", () => {
    const doc = document("release 2026_04_03: Release", {
      priority: "last",
      rules: [dayRule],
    });
    const range = shifted(doc.original, 1);
    expect(doc.format(range)).toBe("release 2026_04_04");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("rejects generated strings overridden by a higher-priority custom rule", () => {
    const doc = document("release 2026_04_03: Release", [
      dayRule,
      {
        pattern: "^2026.*$",
        from: "1999-01-01",
        fromFormat: "yyyy-MM-dd",
      },
    ]);
    const range = {
      ...doc.original,
      toDateTime: doc.original.toDateTime.plus({ days: 1 }),
    };
    expect(doc.format(range)).toBeUndefined();
  });

  test("uses named document zones across DST and handles 23-hour days", () => {
    const doc = document(
      "release 2026_03_06: Release",
      [dayRule],
      "America/New_York",
    );
    const range = {
      fromDateTime: DateTime.fromISO("2026-03-08", {
        zone: "America/New_York",
      }),
      toDateTime: DateTime.fromISO("2026-03-10", { zone: "America/New_York" }),
    };
    expect(doc.format(range)).toBe("release 2026_03_08");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test.each([
    "section New York\ntimezone: America/New_York\nrelease 2026_03_06: Release\nendSection",
    "release 2026_03_06: Release\ntimezone: America/New_York",
  ])("uses group and event timezone properties: %s", (body) => {
    const doc = document(body, [dayRule]);
    const range = {
      fromDateTime: DateTime.fromISO("2026-03-08", {
        zone: "America/New_York",
      }),
      toDateTime: DateTime.fromISO("2026-03-10", { zone: "America/New_York" }),
    };
    expect(doc.format(range)).toBe("release 2026_03_08");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("preserves minute and second precision instead of truncating to dates", () => {
    const doc = document("2026-04-03: Day");
    const range = {
      fromDateTime: DateTime.fromISO("2026-04-04T09:32:15.123Z"),
      toDateTime: DateTime.fromISO("2026-04-04T11:07:48.456Z"),
    };
    const text = doc.format(range, ["2026-04-04"]);
    expect(text).toContain("09:32:15.123Z");
    doc.expectRoundTrip(text, range);
  });

  test("retains whole-month precision and adjusts the written inclusive end", () => {
    const doc = document("2026-01 / 2026-03: Quarter");
    const range = shifted(doc.original, 0);
    range.fromDateTime = range.fromDateTime.plus({ months: 3 });
    range.toDateTime = range.toDateTime.plus({ months: 3 });
    expect(doc.format(range)).toBe("2026-04 / 2026-06");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("validates relative-date candidates against the actual prior event", () => {
    const doc = document("2026-01-01: First\n1 day: Next");
    const range = {
      ...doc.original,
      toDateTime: doc.original.toDateTime.plus({ days: 2 }),
    };
    expect(doc.format(range, ["3 days"])).toBe("3 days");
    doc.expectRoundTrip(doc.format(range, ["3 days"]), range);
  });

  test("preserves unedited syntax and does not mutate the source timeline", () => {
    const doc = document("release 2026_04_03: Release", [dayRule]);
    const before = JSON.stringify(doc.timeline);
    expect(doc.format(doc.original)).toBe("release 2026_04_03");
    doc.format(shifted(doc.original, 1));
    expect(JSON.stringify(doc.timeline)).toBe(before);
  });

  test("malformed output formats cannot cause an unsafe edit", () => {
    const doc = document("release 2026_04_03: Release", [
      { ...dayRule, output: { template: "{from}", fromFormat: "invalid" } },
    ]);
    const range = shifted(doc.original, 1);
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("invalid or reversed ranges are rejected", () => {
    const doc = document("2026-04-03: Day");
    expect(
      doc.format({ ...doc.original, fromDateTime: DateTime.invalid("test") }),
    ).toBeUndefined();
    expect(
      doc.format({
        fromDateTime: doc.original.toDateTime,
        toDateTime: doc.original.fromDateTime,
      }),
    ).toBeUndefined();
  });

  test("updates custom timestamps and records the event delimiter after the time", () => {
    const body = "at 2026-04-03 09:30: Meeting";
    const doc = document(body, [
      {
        pattern: "^at (\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2})$",
        from: "$1",
        fromFormat: "yyyy-MM-dd HH:mm",
        duration: "1 hour",
      },
    ]);
    const range = shifted(doc.original, 1);
    expect(doc.format(range)).toBe("at 2026-04-04 09:30");
    const colon = doc.timeline.ranges.find((r) => r.type === "dateRangeColon")!;
    expect(colon.from).toBe(doc.event.textRanges.datePart.to);
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("handles explicit ISO capture offsets independently of the document zone", () => {
    const doc = document(
      "at 2026-04-03T09:30:15.123+09:00: Meeting",
      [
        {
          pattern: "^at (.+[+-]\\d{2}:\\d{2})$",
          from: "$1",
          fromFormat: "iso",
          duration: "1 hour",
        },
      ],
      "America/New_York",
    );
    const range = shifted(doc.original, 1);
    expect(doc.format(range)).toBe("at 2026-04-04T09:30:15.123+09:00");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("retains distinct event endpoint zones", () => {
    const doc = document(
      "2026-04-03 / 2026-04-04: Trip\ntimezone:\n  from: America/New_York\n  to: America/Los_Angeles",
    );
    const range = {
      fromDateTime: DateTime.fromISO("2026-04-06T09:30:15.123", {
        zone: "America/New_York",
      }),
      toDateTime: DateTime.fromISO("2026-04-06T11:30:48.456", {
        zone: "America/Los_Angeles",
      }),
    };
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("does not accept a relative candidate referring to a later event", () => {
    const timeline = parse(
      "---\ntimezone: UTC\n---\n2026-01-01: First\n2026-01-10: Later !later",
    );
    const events = [...iter(timeline.events)]
      .map((e) => e.eventy)
      .filter(isEvent);
    const range = {
      fromDateTime: DateTime.fromISO("2026-01-12T00:00:00Z"),
      toDateTime: DateTime.fromISO("2026-01-13T00:00:00Z"),
    };
    expect(
      formatEventDateRange(events[0], range, timeline, {
        candidates: ["after !later 1 day - 1 day"],
      }),
    ).toBe("2026-01-12");
  });

  test("does not turn an instant into a whole day", () => {
    const doc = document("2026-04-03: Day");
    const instant = DateTime.fromISO("2026-04-04T00:00:00Z");
    const range = { fromDateTime: instant, toDateTime: instant };
    doc.expectRoundTrip(doc.format(range), range);
    expect(doc.format(range)).toBe("2026-04-04 00:00 / 2026-04-04 00:00");
  });

  test("rejects output templates that introduce extra document lines", () => {
    const doc = document("release 2026_04_03: Release", [
      {
        ...dayRule,
        output: { template: "{from}\n2026: Extra event" },
      },
    ]);
    const range = shifted(doc.original, 1);
    expect(doc.format(range)).toBe("release 2026_04_04");
    doc.expectRoundTrip(doc.format(range), range);
  });

  test("recognizes month tokens and ignores quoted literals when inferring precision", () => {
    const doc = document("month 04/2026: Month", [
      {
        pattern: "^month \\d{2}/\\d{4}$",
        fromFormat: "'month' LL/yyyy",
      },
    ]);
    const range = {
      fromDateTime: DateTime.fromISO("2026-05-01T00:00:00Z"),
      toDateTime: DateTime.fromISO("2026-06-01T00:00:00Z"),
    };
    expect(doc.format(range)).toBe("month 05/2026");
    doc.expectRoundTrip(doc.format(range), range);
  });
});
