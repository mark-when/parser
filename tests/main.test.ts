import { parse, parseDateRange } from "../src/index";
import {
  ParseResult,
  Event,
  DateRange,
  Block,
  Image,
  toDateRange,
  RangeType,
  RelativeDate,
  Eventy,
  flat,
  toArray,
  iter,
  isEvent,
  isGroup,
  get,
  EventGroup,
} from "../src/Types";
import { DateTime } from "luxon";
import {
  currentYear,
  firstEvent,
  nthEvent,
  sameParse,
  sp,
  checkDateTime,
  getDateRanges,
} from "./testUtilities";
import { readFileSync } from "fs";
import { resolve } from "path";

const europeanDateFormat = `dateFormat:
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4})$'
    fromFormat: d/M/yyyy
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4})\\s+(\\d{1,2}:\\d{2})$'
    from: '$1 $2'
    fromFormat: d/M/yyyy H:mm
  - pattern: '^(\\d{4})\\s+-\\s+(\\d{1,2}/\\d{1,2}/\\d{4})$'
    from:
      group: 1
      format: yyyy
    to:
      group: 2
      format: d/M/yyyy
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4})\\s+-\\s+(\\d{1,2}/\\d{4})$'
    from:
      group: 1
      format: d/M/yyyy
    to:
      group: 2
      format: M/yyyy
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4})\\s+-\\s+(\\d{4}-\\d{2}-\\d{2})$'
    from:
      group: 1
      format: d/M/yyyy
    to:
      group: 2
      format: yyyy-MM-dd
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4})\\s+-\\s+(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d+Z)$'
    from:
      group: 1
      format: d/M/yyyy
    to:
      group: 2
      format: iso
  - pattern: '^(\\d{4}-\\d{2}-\\d{2})\\s+-\\s+(\\d{1,2}/\\d{1,2}/\\d{4})$'
    from:
      group: 1
      format: yyyy-MM-dd
    to:
      group: 2
      format: d/M/yyyy
  - pattern: '^(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d+Z)\\s+-\\s+(\\d{1,2}/\\d{1,2}/\\d{4})$'
    from:
      group: 1
      format: iso
    to:
      group: 2
      format: d/M/yyyy
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4})\\s+(\\d{1,2}:\\d{2})\\s+-\\s+([A-Za-z]+\\s+\\d{1,2}\\s+\\d{4})\\s+(\\d{1,2}(?::\\d{2})?[ap]m)$'
    from: '$1 $2'
    fromFormat: d/M/yyyy H:mm
    to: '$3 $4'
    toFormat: MMMM d yyyy ha
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4}),\\s*(\\d{1,2}:\\d{2})\\s+-\\s+([A-Za-z]+\\s+\\d{1,2}\\s+\\d{4}),\\s*(\\d{1,2}(?::\\d{2})?[ap]m)$'
    from: '$1 $2'
    fromFormat: d/M/yyyy H:mm
    to: '$3 $4'
    toFormat: MMMM d yyyy ha
  - pattern: '^([A-Za-z]+\\s+\\d{1,2}\\s+\\d{4}),\\s*(\\d{1,2}(?::\\d{2})?[ap]m)\\s+-\\s+(\\d{1,2}/\\d{1,2}/\\d{4}),\\s*(\\d{1,2}:\\d{2})$'
    from: '$1 $2'
    fromFormat: MMMM d yyyy ha
    to: '$3 $4'
    toFormat: d/M/yyyy H:mm
  - pattern: '^(\\d{1,2}/\\d{1,2}/\\d{4}),\\s*(\\d{1,2}(?::\\d{2})?[ap]m)\\s+-\\s+(\\d{1,2}/\\d{1,2}/\\d{4}),\\s*(\\d{1,2}:\\d{2})$'
    from: '$1 $2'
    fromFormat: d/M/yyyy ha
    to: '$3 $4'
    toFormat: d/M/yyyy H:mm`;

describe("parsing", () => {
  test.each(sameParse(DateTime.fromISO("2022-05-01T12:13:14.00Z")))(
    "ISO dates",
    async (p, expected) => {
      const markwhen = p("2022-05-01T12:13:14.00Z: some event");

      const { fromDateTime } = toDateRange(
        firstEvent(markwhen).dateRangeIso,
      ) as DateRange;
      expect(+fromDateTime).toBe(+expected);
    },
  );

  test.each(
    sameParse([
      DateTime.fromISO("2022-05-01T12:13:14.00Z"),
      DateTime.fromISO("2024-01-27T18:13:59.00Z"),
    ]),
  )("ISO date range", async (p, [fromDateTime, toDateTime]) => {
    const markwhen = p(
      "2022-05-01T12:13:14.00Z-2024-01-27T18:13:59.00Z: some event",
    );

    const dateRange = toDateRange(
      firstEvent(markwhen).dateRangeIso,
    ) as DateRange;

    expect(+dateRange.fromDateTime).toBe(+fromDateTime);
    expect(+dateRange.toDateTime).toBe(+toDateTime);
  });

  test.each(
    sameParse([
      DateTime.fromISO("2022-05-01T12:13:14.00Z"),
      DateTime.fromISO("2024-01-27T18:13:59.00Z"),
    ]),
  )("ISO date range with space", async (p, [fromDateTime, toDateTime]) => {
    const markwhen = p(
      "2022-05-01T12:13:14.00Z - 2024-01-27T18:13:59.00Z: some event",
    );

    const dateRange = toDateRange(
      firstEvent(markwhen).dateRangeIso,
    ) as DateRange;

    expect(+dateRange.fromDateTime).toBe(+fromDateTime);
    expect(+dateRange.toDateTime).toBe(+toDateTime);
  });

  test.each(
    sameParse([
      DateTime.fromISO("2026-06-27T23:30"),
      DateTime.fromISO("2026-06-28T00:30"),
    ]),
  )("ISO date range crossing midnight", async (p, [fromDateTime, toDateTime]) => {
    const markwhen = p(
      "2026-06-27 23:30 / 2026-06-28 00:30: Did a thing",
    );

    const dateRange = toDateRange(
      firstEvent(markwhen).dateRangeIso,
    ) as DateRange;

    expect(+dateRange.fromDateTime).toBe(+fromDateTime);
    expect(+dateRange.toDateTime).toBe(+toDateTime);
  });

  test.each(sameParse([]))("year by itself", async (p) => {
    const markwhen = p("1999: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(1999);
    expect(from.month).toBe(1);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2000);
    expect(to.month).toBe(1);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("year to year", async (p) => {
    const markwhen = p("1999 - 2099: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(1999);
    expect(from.month).toBe(1);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2100);
    expect(to.month).toBe(1);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("slash month 1", async (p) => {
    const markwhen = p("04/2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2010);
    expect(from.month).toBe(4);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2010);
    expect(to.month).toBe(5);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("slash month 2", async (p) => {
    const markwhen = p("04/2010 - 2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2010);
    expect(from.month).toBe(4);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2011);
    expect(to.month).toBe(1);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("slash month 3", async (p) => {
    const markwhen = p("04/2010 - 08/2012: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2010);
    expect(from.month).toBe(4);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2012);
    expect(to.month).toBe(9);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("slash month 4", async (p) => {
    const markwhen = p("1945- 7/2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(1945);
    expect(from.month).toBe(1);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2010);
    expect(to.month).toBe(8);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("american slash day 1", async (p) => {
    const markwhen = p("04/25/1945- 7/2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(1945);
    expect(from.month).toBe(4);
    expect(from.day).toBe(25);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2010);
    expect(to.month).toBe(8);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("american slash day 2", async (p) => {
    const markwhen = p("12/3/1945 -04/7/2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(1945);
    expect(from.month).toBe(12);
    expect(from.day).toBe(3);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2010);
    expect(to.month).toBe(4);
    expect(to.day).toBe(8);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("american slash day 3", async (p) => {
    const markwhen = p("2000 - 09/22/2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2000);
    expect(from.month).toBe(1);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2010);
    expect(to.month).toBe(9);
    expect(to.day).toBe(23);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("european slash day 1", async (p) => {
    const markwhen = p(europeanDateFormat + "\n2000 - 09/12/2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2000);
    expect(from.month).toBe(1);
    expect(from.day).toBe(1);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2010);
    expect(to.month).toBe(12);
    expect(to.day).toBe(10);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("european slash day 2", async (p) => {
    const markwhen = p(europeanDateFormat + "\n5/9/2009 - 09/2010: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2009);
    expect(from.month).toBe(9);
    expect(from.day).toBe(5);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2010);
    expect(to.month).toBe(10);
    expect(to.day).toBe(1);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("european slash day 3", async (p) => {
    const markwhen = p(
      europeanDateFormat + "\n5/9/2009 - 2024-01-27T18:13:59.00Z: event",
    );

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2009);
    expect(from.month).toBe(9);
    expect(from.day).toBe(5);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2024);
    expect(to.month).toBe(1);
    expect(to.day).toBe(27);

    // we're going to ignore the hour here due to the result
    // being dependent on the tester's current time zone
    // expect(to.hour).toBe(18)
    expect(to.minute).toBe(13);
    expect(to.second).toBe(59);
  });

  test.each(sameParse([]))("european slash day 4", async (p) => {
    const markwhen = p(
      europeanDateFormat + "\n2024-01-27T18:13:59.00Z - 5/9/2009: event",
    );

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;
    const to = dateRange.toDateTime;

    expect(to.year).toBe(2009);
    expect(to.month).toBe(9);
    expect(to.day).toBe(6);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);

    expect(from.year).toBe(2024);
    expect(from.month).toBe(1);
    expect(from.day).toBe(27);

    // we're going to ignore the hour here due to the result
    // being dependent on the tester's current time zone
    // expect(to.hour).toBe(18)
    expect(from.minute).toBe(13);
    expect(from.second).toBe(59);
  });

  test.each(sameParse([]))("european slash day 5", async (p) => {
    const markwhen = p(europeanDateFormat + "\n5/9/2009: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;

    expect(from.year).toBe(2009);
    expect(from.month).toBe(9);
    expect(from.day).toBe(5);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    const to = dateRange.toDateTime;
    expect(to.year).toBe(2009);
    expect(to.month).toBe(9);
    expect(to.day).toBe(6);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);
  });

  test.each(sameParse([]))("relative dates 1", async (p) => {
    const markwhen = p(
      europeanDateFormat + "\n5/9/2009: event\n1 week: next event",
    );

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    let from = dateRange.fromDateTime;

    expect(from.year).toBe(2009);
    expect(from.month).toBe(9);
    expect(from.day).toBe(5);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    let to = dateRange.toDateTime;
    expect(to.year).toBe(2009);
    expect(to.month).toBe(9);
    expect(to.day).toBe(6);
    expect(to.hour).toBe(0);
    expect(to.minute).toBe(0);
    expect(to.second).toBe(0);

    const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);

    // Should start at the end of the last event
    from = secondRange.fromDateTime;
    expect(from.year).toBe(2009);
    expect(from.month).toBe(9);
    expect(from.day).toBe(6);
    expect(from.hour).toBe(0);
    expect(from.minute).toBe(0);
    expect(from.second).toBe(0);

    // to should be the beginning date plus a week
    expect(secondRange.toDateTime.equals(from.plus({ weeks: 1 }))).toBe(true);
  });

  test.each(sameParse([]))("relative dates 2", async (p) => {
    const markwhen = p(
      europeanDateFormat + "\n5/9/2009: event\n1 month 1 day: next event\n3 years 8 days 1 month: third event",
    );

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    let from = dateRange.fromDateTime;
    checkDate(from, 2009, 9, 5, 0, 0, 0);

    let to = dateRange.toDateTime;
    checkDate(to, 2009, 9, 6, 0, 0, 0);

    const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);

    // Should start at the end of the last event
    from = secondRange.fromDateTime;
    checkDate(from, 2009, 9, 6, 0, 0, 0);

    // to should be the beginning date plus a week
    checkDateTime(secondRange.toDateTime, from.plus({ months: 1, days: 1 }));

    const thirdRange = toDateRange(nthEvent(markwhen, 2).dateRangeIso);
    to = secondRange.toDateTime;
    from = thirdRange.fromDateTime;
    // Should start when the last one ends
    checkDate(from, to.year, to.month, to.day, to.hour, to.minute);

    to = thirdRange.toDateTime;
    checkDateTime(to, from.plus({ years: 3, months: 1, days: 8 }));
  });

  test.each(sameParse([]))("relative dates 3", async (p) => {
    const markwhen = p(
      europeanDateFormat + "\n5/9/2009: event\n1 month 1 day: next event\n3 years 8 days 1 month: third event",
    );

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    let from = dateRange.fromDateTime;
    checkDate(from, 2009, 9, 5, 0, 0, 0);

    let to = dateRange.toDateTime;
    checkDate(to, 2009, 9, 6, 0, 0, 0);

    const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);

    // Should start at the end of the last event
    from = secondRange.fromDateTime;
    checkDate(from, 2009, 9, 6, 0, 0, 0);

    // to should be the beginning date plus a week
    expect(
      secondRange.toDateTime.equals(from.plus({ months: 1, days: 1 })),
    ).toBe(true);

    const thirdRange = toDateRange(nthEvent(markwhen, 2).dateRangeIso);
    to = secondRange.toDateTime;
    from = thirdRange.fromDateTime;
    // Should start when the last one ends
    checkDate(from, to.year, to.month, to.day, to.hour, to.minute);

    to = thirdRange.toDateTime;
    expect(to.equals(from.plus({ years: 3, months: 1, days: 8 }))).toBe(true);
  });

  test.each(sameParse([]))("relative by id", (p) => {
    const markwhen = p(`
5/9/2009: event !firstEvent
after !firstEvent 1 month 1 day: next event
after !firstEvent 3 years 8 days 1 month: third event

1 day: after the third event !fourth
!firstEvent 10 days: 5
!fourth 10 days: 6`);

    const [first, second, third, fourth, fifth, sixth] =
      getDateRanges(markwhen);

    checkDateTime(first.toDateTime, second.fromDateTime);
    checkDateTime(first.toDateTime, third.fromDateTime);
    checkDateTime(fourth.fromDateTime, third.toDateTime);
    checkDateTime(fifth.fromDateTime, first.toDateTime);
    checkDateTime(sixth.fromDateTime, fourth.toDateTime);
  });

  test.each(sameParse([]))("event title", (p) => {
    const markwhen = p(
      europeanDateFormat + "\n5/9/2009: event\n1 month 1 day: next event\n3 years 8 days 1 month: third event",
    );
    const first = firstEvent(markwhen);
    expect(first.firstLine.restTrimmed).toBe("event");
    const second = nthEvent(markwhen, 1);
    expect(second.firstLine.restTrimmed).toBe("next event");
    const third = nthEvent(markwhen, 2);
    expect(third.firstLine.restTrimmed).toBe("third event");
  });

  test.each(sameParse([]))("event title", (p) => {
    const markwhen = p(
      europeanDateFormat + "\n5/9/2009: event\n1 month 1 day: next event\n3 years 8 days 1 month: third event\ndec 1 1989 every day for 10 days: recurring event",
    );
    const first = firstEvent(markwhen);
    expect(first.firstLine.restTrimmed).toBe("event");
    const second = nthEvent(markwhen, 1);
    expect(second.firstLine.restTrimmed).toBe("next event");
    const third = nthEvent(markwhen, 2);
    expect(third.firstLine.restTrimmed).toBe("third event");
    const last = nthEvent(markwhen, 3);
    expect(last.firstLine.restTrimmed).toBe("recurring event");
  });

  test.each(sp())("event title 2", (p) => {
    const mw = p(`03/15/2013-04/2015 every 10 years: China  #Work`);

    expect(nthEvent(mw, 0).firstLine.restTrimmed).toBe("China ");
  });

  test.each(sameParse([]))("supplemental descriptions", (p) => {
    const markwhen = p(
      europeanDateFormat + "\n5/9/2009: event\n1 month 1 day: next event\n3 years 8 days 1 month: third event\nmore text\neven more text",
    );
    const third = nthEvent(markwhen, 2);
    expect(third.firstLine.restTrimmed).toBe("third event");
    expect((third.supplemental[0] as Block).raw).toBe("more text");
    expect((third.supplemental[1] as Block).raw).toBe("even more text");
  });

  test.each(sameParse([]))("paragraph breaks in supplemental descriptions", (p) => {
    const markwhen = p(`5/9/2009: event
first paragraph


second paragraph

third paragraph

10/9/2009: next event`);
    const [event] = getEvents(markwhen);

    expect(event.supplemental.map((block) => block.type)).toEqual([
      "text",
      "paragraphBreak",
      "paragraphBreak",
      "text",
      "paragraphBreak",
      "text",
    ]);
    expect((event.supplemental[0] as Block).raw).toBe("first paragraph");
    expect((event.supplemental[3] as Block).raw).toBe("second paragraph");
    expect((event.supplemental[5] as Block).raw).toBe("third paragraph");
  });

  test.each(sameParse([]))("list items", (p) => {
    const markwhen = p(`${europeanDateFormat}
5/9/2009: event
1 month 1 day: next event
- item 1
- item 2

3 years 8 days 1 month: third event

- item 3

- item 4`);

    const [first, second, third] = getEvents(markwhen);
    expect(second.supplemental.length).toBe(2);
    expect(second.supplemental[0].type).toBe("listItem");
    expect((second.supplemental[0] as Block).raw).toBe("item 1");
    expect(second.supplemental[1].type).toBe("listItem");
    expect((second.supplemental[1] as Block).raw).toBe("item 2");

    expect(third.supplemental.map((block) => block.type)).toEqual([
      "paragraphBreak",
      "listItem",
      "paragraphBreak",
      "listItem",
    ]);
    expect((third.supplemental[1] as Block).raw).toBe("item 3");
    expect((third.supplemental[3] as Block).raw).toBe("item 4");
  });

  test.each(sameParse([]))("checkbox items", (p) => {
    const markwhen = p(`${europeanDateFormat}
5/9/2009: event
1 month 1 day: next event
- [] item 1
- [ ] item 2

3 years 8 days 1 month: third event

- [x] item 3

- [x] item 4`);

    const [first, second, third] = getEvents(markwhen);
    expect(second.supplemental.length).toBe(2);
    expect(second.supplemental[0].type).toBe("checkbox");
    expect((second.supplemental[0] as Block).raw).toBe("item 1");
    expect((second.supplemental[0] as Block).value).toBe(false);
    expect(second.supplemental[1].type).toBe("checkbox");
    expect((second.supplemental[1] as Block).raw).toBe("item 2");
    expect((second.supplemental[1] as Block).value).toBe(false);

    expect(third.supplemental.map((block) => block.type)).toEqual([
      "paragraphBreak",
      "checkbox",
      "paragraphBreak",
      "checkbox",
    ]);
    expect((third.supplemental[1] as Block).raw).toBe("item 3");
    expect((third.supplemental[1] as Block).value).toBe(true);
    expect((third.supplemental[3] as Block).raw).toBe("item 4");
    expect((third.supplemental[3] as Block).value).toBe(true);
  });

  test.each(sp())("to now", (p) => {
    const markwhen = p("June 4 1999 - now: event");

    const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
    const from = dateRange.fromDateTime;
    checkDate(from, 1999, 6, 4, 0, 0, 0);

    const to = dateRange.toDateTime;
    const now = DateTime.now();
    checkDate(to, now.year, now.month, now.day, now.hour, now.minute);
  });

  describe("casual dates", () => {
    test.each(sp())("casual dates via month words 1", (p) => {
      const markwhen = p(europeanDateFormat + "\n5 June 2009: event");
      const first = firstEvent(markwhen);
      const startOfDay = DateTime.fromISO("2009-06-05");
      expect(+toDateRange(first.dateRangeIso).fromDateTime).toBe(+startOfDay);
      expect(+toDateRange(first.dateRangeIso).toDateTime).toBe(
        +startOfDay.plus({ day: 1 }),
      );
    });

    test.each(sp())("casual dates via month words 2", (p) => {
      const markwhen = p(europeanDateFormat + "\nJune 5 2009: event");
      const first = firstEvent(markwhen);
      const startOfDay = DateTime.fromISO("2009-06-05");
      expect(+toDateRange(first.dateRangeIso).fromDateTime).toBe(+startOfDay);
      expect(+toDateRange(first.dateRangeIso).toDateTime).toBe(
        +startOfDay.plus({ day: 1 }),
      );
    });

    test.each(sp())("casual dates via month words 3", (p) => {
      const markwhen = p(europeanDateFormat + "\nJun 5 2009: event");
      const first = firstEvent(markwhen);
      const startOfDay = DateTime.fromISO("2009-06-05");
      expect(+toDateRange(first.dateRangeIso).fromDateTime).toBe(+startOfDay);
      expect(+toDateRange(first.dateRangeIso).toDateTime).toBe(
        +startOfDay.plus({ day: 1 }),
      );
    });

    test.each(sp())("casual dates via month words 4", (p) => {
      const markwhen = p("  5 Jun 2009: event");
      const first = firstEvent(markwhen);
      const startOfDay = DateTime.fromISO("2009-06-05");
      expect(+toDateRange(first.dateRangeIso).fromDateTime).toBe(+startOfDay);
      expect(+toDateRange(first.dateRangeIso).toDateTime).toBe(
        +startOfDay.plus({ day: 1 }),
      );
    });

    test.each(sp())("casual dates via month words 5", (p) => {
      const markwhen = p("June   2009: event");
      const first = firstEvent(markwhen);
      const startOfMonth = DateTime.fromISO("2009-06-01");
      expect(+toDateRange(first.dateRangeIso).fromDateTime).toBe(+startOfMonth);
      expect(+toDateRange(first.dateRangeIso).toDateTime).toBe(
        +DateTime.fromISO("2009-07-01"),
      );
    });

    test.each(sp())("casual dates via month words 6", (p) => {
      const markwhen = p(" Feb  2009: event");
      const first = firstEvent(markwhen);
      const startOfMonth = DateTime.fromISO("2009-02-01");
      expect(+toDateRange(first.dateRangeIso).fromDateTime).toBe(+startOfMonth);
      expect(+toDateRange(first.dateRangeIso).toDateTime).toBe(
        +DateTime.fromISO("2009-03-01"),
      );
    });

    test.each(sp())("casual dates via month words 7", (p) => {
      const markwhen = p("Feb: event");
      const first = firstEvent(markwhen);
      const startOfMonth = DateTime.fromISO(`${currentYear}-02-01`);
      expect(+toDateRange(first.dateRangeIso).fromDateTime).toBe(+startOfMonth);
      expect(+toDateRange(first.dateRangeIso).toDateTime).toBe(
        +DateTime.fromISO(`${currentYear}-03-01`),
      );
    });
  });

  describe("casual times", () => {
    test.each(sp())("casual times 1", (p) => {
      const markwhen = p("June 4 8am: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, currentYear, 6, 4, 8, 0, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 6, 4, 8, 0, 0);
    });

    test.each(sp())("casual times 2", (p) => {
      const markwhen = p("June 4 8:00: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, currentYear, 6, 4, 8, 0, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 6, 4, 8, 0, 0);
    });

    test.each(sp())("casual times 3", (p) => {
      const markwhen = p("June 4 8:00 - 9:30: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, currentYear, 6, 4, 8, 0, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 6, 4, 9, 30, 0);
    });

    test.each(sp())("casual times 4", (p) => {
      const markwhen = p("June 4 8:00 - 19:30: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, currentYear, 6, 4, 8, 0, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 6, 4, 19, 30, 0);
    });

    test.each(sp())("casual times 5", (p) => {
      const markwhen = p("June 4 1990 8am - 9:30pm: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, 1990, 6, 4, 8, 0, 0);

      const to = dateRange.toDateTime;
      checkDate(to, 1990, 6, 4, 21, 30, 0);
    });

    test.each(sp())("casual times 6", (p) => {
      const markwhen = p("June 4 08:00: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, currentYear, 6, 4, 8, 0, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 6, 4, 8, 0, 0);
    });

    test.each(sp())("casual times 7", (p) => {
      const markwhen = p("June 4 8:39: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, currentYear, 6, 4, 8, 39, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 6, 4, 8, 39, 0);
    });

    test.each(sp())("casual times 8", (p) => {
      const markwhen = p("June 4 8:39 - August 8 12:34: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, currentYear, 6, 4, 8, 39, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 8, 8, 12, 34, 0);
    });

    test.each(sp())("casual times 9", (p) => {
      const markwhen = p("June 4 2020 8:39 - 8 August 12:34: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, 2020, 6, 4, 8, 39, 0);

      const to = dateRange.toDateTime;
      checkDate(to, currentYear, 8, 8, 12, 34, 0);
    });

    test.each(sp())("casual times 10", (p) => {
      const markwhen = p("4 Jun 2020 8:39 - 8 aug 2022 12:34: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, 2020, 6, 4, 8, 39, 0);

      const to = dateRange.toDateTime;
      checkDate(to, 2022, 8, 8, 12, 34, 0);
    });

    test.each(sp())("casual times with comma", (p) => {
      const markwhen = p("4 Jun 2020, 8:39 - 8 aug 2022, 12:34: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      const from = dateRange.fromDateTime;
      checkDate(from, 2020, 6, 4, 8, 39, 0);

      const to = dateRange.toDateTime;
      checkDate(to, 2022, 8, 8, 12, 34, 0);
    });
  });

  describe("slash dates and times", () => {
    test.each(sp())("1", (p) => {
      const markwhen = p(
        europeanDateFormat + "\n5/9/2009 18:00: event\n1 month 1 day: next event\n3 years 8 days 1 month: third event",
      );

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2009, 9, 5, 18, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2009, 9, 5, 18, 0, 0);
    });

    test.each(sp())("2", (p) => {
      const markwhen = p(
        europeanDateFormat + "\n5/9/2009 18:00 - May 12 2011 6pm: event\n1 month 1 day: next event\n3 years 8 days 1 month: third event",
      );

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2009, 9, 5, 18, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2011, 5, 12, 18, 0, 0);
    });

    test.each(sp())("with commas", (p) => {
      const markwhen = p(`
${europeanDateFormat}
5/9/2009, 18:00 - May 12 2011, 6pm: event
May 12 2011, 6pm - 5/9/2099, 18:00: event
5/12/2011, 6pm - 5/9/2099, 18:00: event
1 month 1 day: next event
3 years 8 days 1 month: third event`);

      let dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2009, 9, 5, 18, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2011, 5, 12, 18, 0, 0);

      let { fromDateTime, toDateTime } = toDateRange(
        nthEvent(markwhen, 1).dateRangeIso,
      );
      checkDate(fromDateTime, 2011, 5, 12, 18, 0, 0);
      checkDate(toDateTime, 2099, 9, 5, 18, 0, 0);

      let { fromDateTime: fromDateTime1, toDateTime: toDateTime1 } =
        toDateRange(nthEvent(markwhen, 2).dateRangeIso);
      checkDate(fromDateTime1, 2011, 12, 5, 18, 0, 0);
      checkDate(toDateTime1, 2099, 9, 5, 18, 0, 0);
    });

    test.each(sp())("commas 2", (p) => {
      const markwhen = p(`
12/15/2022, 8:00AM - 12/15/2022, 9:30AM: Event`);

      let dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 12, 15, 8, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2022, 12, 15, 9, 30, 0);
    });
  });

  describe("etdf dates", () => {
    test.each(sp())("yyyy", (p) => {
      const markwhen = p("2022: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 1, 1, 0, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2023, 1, 1, 0, 0, 0);
    });

    test.each(sp())("yyyy-mm", (p) => {
      const markwhen = p("2022-06: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 6, 1, 0, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2022, 7, 1, 0, 0, 0);
    });

    test.each(sp())("yyyy-mm-dd", (p) => {
      const markwhen = p("2022-06-07: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 6, 7, 0, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2022, 6, 8, 0, 0, 0);
    });

    test.each(sp())("yyyy-mm-dd/yyyy", (p) => {
      const markwhen = p("2022-06-07/2023: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 6, 7, 0, 0, 0);

      let to = dateRange.toDateTime;
      // to the end of 2023
      checkDate(to, 2024, 1, 1, 0, 0, 0);
    });

    test.each(sp())("yyyy-mm-dd/yyyy-mm", (p) => {
      const markwhen = p("2022-06-07/2023-11: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 6, 7, 0, 0, 0);

      let to = dateRange.toDateTime;
      // to the end of november
      checkDate(to, 2023, 12, 1, 0, 0, 0);
    });

    test.each(sp())("yyyy-mm-dd/yyyy-mm-dd", (p) => {
      const markwhen = p("2022-06-07/2023-02-21: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 6, 7, 0, 0, 0);

      let to = dateRange.toDateTime;
      // to the end of feb 21
      checkDate(to, 2023, 2, 22, 0, 0, 0);
    });

    test.each(sp())("yyyy-mm/yyyy-mm-dd", (p) => {
      const markwhen = p("2022-06/2023-09-09: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 6, 1, 0, 0, 0);

      let to = dateRange.toDateTime;
      // to the end of 2023
      checkDate(to, 2023, 9, 10, 0, 0, 0);
    });

    test.each(sp())("yyyy-mm/relative", (p) => {
      const markwhen = p("2022-06/3 weeks: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 6, 1, 0, 0, 0);

      let to = dateRange.toDateTime;
      checkDateTime(to, from.plus({ weeks: 3 }));
    });

    test.each(sp())("yyyy-mm/relative", (p) => {
      const markwhen = p(
        `2021: a thing
2022-06/3 weeks: am i stupid or what
8 days 6 minutes/2023: event`,
      );

      const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);
      let from = secondRange.fromDateTime;
      checkDate(from, 2022, 6, 1, 0, 0, 0);

      let to = secondRange.toDateTime;
      checkDateTime(to, from.plus({ weeks: 3 }));

      const thirdRange = toDateRange(nthEvent(markwhen, 2).dateRangeIso);
      checkDateTime(
        thirdRange.fromDateTime,
        secondRange.toDateTime.plus({ days: 8, minutes: 6 }),
      );
    });

    test.each(sp())("yyyy-mm/relative", (p) => {
      const markwhen = p("2022-09/3 weeks: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 9, 1, 0, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2022, 9, 22);
    });

    test.each(sp())("yyyy-mm/week day", (p) => {
      const markwhen = p("2022-09/3 weekdays: event");

      const dateRange = toDateRange(firstEvent(markwhen).dateRangeIso);
      let from = dateRange.fromDateTime;
      checkDate(from, 2022, 9, 1, 0, 0, 0);

      let to = dateRange.toDateTime;
      checkDate(to, 2022, 9, 6);
    });
  });

  describe("work/week days", () => {
    test.each(sp())("Less than a week", (p) => {
      const markwhen = p(`
July 10, 2022: Sunday
5 work days: til friday
`);

      const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);
      // Til the end of Friday
      checkDate(secondRange.toDateTime, 2022, 7, 16, 0, 0, 0);
    });

    test.each(sp())("Less than a week (week)", (p) => {
      const markwhen = p(`
July 10, 2022: Sunday
5 week days: til friday
`);

      const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);
      // Til the end of Friday
      checkDate(secondRange.toDateTime, 2022, 7, 16, 0, 0, 0);
    });

    test.each(sp())("Span over a weekend", (p) => {
      const markwhen = p(`
July 10, 2022: Sunday
10 work days: til next friday
`);

      const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);
      // Til the end of Friday
      checkDate(secondRange.toDateTime, 2022, 7, 23, 0, 0, 0);
    });

    test.each(sp())("From middle of week", (p) => {
      const markwhen = p(`
July 13, 2022 - 10 workdays: til next friday
`);

      const firstRange = toDateRange(nthEvent(markwhen, 0).dateRangeIso);
      // Til the end of Friday
      checkDate(firstRange.toDateTime, 2022, 7, 27, 0, 0, 0);
    });

    test.each(sp())("As from and to times", (p) => {
      const markwhen = p(`
July 11, 2022: Monday

// This is 10 work days after July 10, lasting for 10 work days
10 work days - 10 work days: til next friday
`);

      const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);
      checkDate(secondRange.fromDateTime, 2022, 7, 26);
      checkDate(secondRange.toDateTime, 2022, 8, 9);
    });

    test.each(sp())("As from and to times (week)", (p) => {
      const markwhen = p(`
July 11, 2022: Monday

// This is 10 work days after July 10, lasting for 10 work days
10 week days - 10 week days: til next friday
`);

      const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);
      checkDate(secondRange.fromDateTime, 2022, 7, 26);
      checkDate(secondRange.toDateTime, 2022, 8, 9);
    });

    test.each(sp())("Business/week/work days", (p) => {
      const markwhen = p(`
July 11, 2022: Monday

// This is 10 work days after July 10, lasting for 10 work days
10 business days - 10 week days: til next friday

// beginning of the 13th til beginning of 20th
4 week days - 1 week: third event
`);

      const secondRange = toDateRange(nthEvent(markwhen, 1).dateRangeIso);
      checkDate(secondRange.fromDateTime, 2022, 7, 26);
      checkDate(secondRange.toDateTime, 2022, 8, 9);

      const thirdRange = toDateRange(nthEvent(markwhen, 2).dateRangeIso);
      checkDate(thirdRange.fromDateTime, 2022, 8, 13);
      checkDate(thirdRange.toDateTime, 2022, 8, 20);
    });

    test.each(sp())("Before 1", (p) => {
      const markwhen = p(`
July 11 2022: !monday Monday

by !monday 7 work days: event
`);

      const [first, second] = getDateRanges(markwhen);

      checkDate(second.fromDateTime, 2022, 6, 30);
      checkDateTime(second.toDateTime, first.fromDateTime);
    });

    test.each(sp())("Before 2", (p) => {
      const markwhen = p(`
July 11 2022: !monday Monday

August 18 2022: another event

by !monday 7 work days: event
`);

      const [first, , third] = getDateRanges(markwhen);

      checkDate(third.fromDateTime, 2022, 6, 30);
      checkDateTime(third.toDateTime, first.fromDateTime);
    });

    test.each(sp())("Before 3", (p) => {
      const markwhen = p(`
July 11 2022: !monday Monday

August 18 2022: another event

by 7 work days: event
`);

      const [, second, third] = getDateRanges(markwhen);

      checkDate(third.fromDateTime, 2022, 8, 9);
      checkDateTime(third.toDateTime, second.fromDateTime);
    });

    test.each(sp())("Before 4", (p) => {
      const markwhen = p(`
July 11 2022: !monday Monday

August 18 2022: another event

by !monday 7 work days: event
`);

      const [first, , third] = getDateRanges(markwhen);

      checkDate(third.fromDateTime, 2022, 6, 30);
      checkDateTime(third.toDateTime, first.fromDateTime);
    });

    test.each(sp())("Before 5", (p) => {
      const markwhen = p(`
section
July 11 2022: !monday Monday
endSection
August 18 2022: another event
section
by !monday 7 work days: event
endSection
`);

      const [first, , third] = getDateRanges(markwhen);

      checkDate(third.fromDateTime, 2022, 6, 30);
      checkDateTime(third.toDateTime, first.fromDateTime);
    });

    test.each(sp())("Before 6", (p) => {
      const markwhen = p(`${europeanDateFormat}
#announcements: red
10/4/2023: ANNUAL CHURCH MEETING !ACM

10/2/2023: Event !event
before !event 10 week days: revise voting eligibility list
January 27 2023 - 10 week days: something`);

      const [, , third, fourth] = getDateRanges(markwhen);

      checkDateTime(fourth.fromDateTime, third.fromDateTime);
      checkDateTime(fourth.toDateTime, third.toDateTime);
    });

    test.each(sp())("Before with buffer", (p) => {
      const markwhen = p(`
section
July 11 2022: !monday Monday
endSection
August 18 2022: another event
section

// 3 work days before !monday, for 7 business days
by !monday 3 week days - 7 business days: event
endSection
`);

      const [first, , third] = getDateRanges(markwhen);

      checkDate(third.fromDateTime, 2022, 6, 27);
      checkDate(third.toDateTime, 2022, 7, 6);
    });

    test.each(sp())("Before with buffer", (p) => {
      const markwhen = p(`
section
July 11 2022: !monday Monday
endSection
August 18 2022: another event
section

// 3 work days before !monday, for 7 business days
by !monday 3 week days - 7 business days: event
endSection
`);

      const [first, , third] = getDateRanges(markwhen);

      checkDate(third.fromDateTime, 2022, 6, 27);
      checkDate(third.toDateTime, 2022, 7, 6);
    });
  });

  describe("tags", () => {
    test.each(sp())("skips number only", (p) => {
      const markwhen = p(`title: my timelines
description: my description
now - 10 years: an event #1
1 year: event #2
3 years: event #third`);

      const tagLiterals = nthEvent(markwhen, 0).tags.filter((k) =>
        k.startsWith(")"),
      );
      expect(tagLiterals).toHaveLength(0);
      expect(nthEvent(markwhen, 2).tags).toContainEqual("third");
    });

    test.each(sp())(
      "tags are picked up when they're not on the first line",
      (p) => {
        const markwhen = p(`title: my timelines
description: my description
now - 10 years: an event #1 #3342 #098
1 year: event #2 
#another 
#tag with text after it
3 years: event #third #fourth 
#fifth #332334b #5
#other`);
        const second = nthEvent(markwhen, 1);
        expect(second.tags).toContain("another");
        expect(second.tags).toContain("tag");
        expect(nthEvent(markwhen, 2).tags).toContain("fifth");
        expect(nthEvent(markwhen, 2).tags).toContain("other");
      },
    );
  });

  describe("due dates & relative dates", () => {
    test.each(sp())("to event 1", (p) => {
      const markwhen = p(`
2024: !event1 event
2022 / !event1: from 2022 to !event1
      `);

      const [first, second] = getDateRanges(markwhen);

      checkDate(second.fromDateTime, 2022, 1, 1);
      checkDate(second.toDateTime, 2024, 1, 1);
    });

    test.each(sp())("to event 2", (p) => {
      const markwhen = p(`
2024: !event1 event
2022 - !event1: from 2022 to !event1
      `);

      const [first, second] = getDateRanges(markwhen);

      checkDate(second.fromDateTime, 2022, 1, 1);
      checkDate(second.toDateTime, 2024, 1, 1);
    });

    test.each(sp())("to event 3", (p) => {
      const markwhen = p(`
2024: !event1 event
!event1/2025: from 2024 to 2025
`);

      const [first, second] = getDateRanges(markwhen);

      checkDate(second.fromDateTime, 2025, 1, 1);
      checkDate(second.toDateTime, 2026, 1, 1);
    });

    test.each(sp())("to event 4", (p) => {
      const markwhen = p(`
2024: !event1 event
!event1 - 2025: from 2024 to 2025
`);

      const [first, second] = getDateRanges(markwhen);

      checkDate(second.fromDateTime, 2025, 1, 1);
      checkDate(second.toDateTime, 2026, 1, 1);
    });
  });

  describe("viewers and editors", () => {
    test.each(sp())("no viewers specified, none parsed", (p) => {
      const markwhen = p(`title: my timelines
description: my description
now - 10 years: an event`);

      expect(markwhen.header.view).toBeFalsy();
    });

    test.each(sp())("Single viewer", (p) => {
      const markwhen = p(`title: my timelines

view: example@example.com

description: my description
now - 10 years: an event`);

      const viewers = markwhen.header.view;
      expect(typeof viewers).toBe("object"); // array
      expect(viewers.length).toBe(1);
      expect(viewers).toContain("example@example.com");
    });

    test.each(sp())("Multiple viewers", (p) => {
      const markwhen = p(`title: my timelines

view: example@example.com, example2@example.com someoneelse@g.co

description: my description
now - 10 years: an event`);

      const viewers = markwhen.header.view;
      [
        "example@example.com",
        "example2@example.com",
        "someoneelse@g.co",
      ].forEach((e) => expect(viewers).toContain(e));
    });

    test.each(sp())("no editors specified, none parsed", (p) => {
      const markwhen = p(`title: my timelines
description: my description
now - 10 years: an event`);

      expect(markwhen.header.edit).toBeFalsy();
    });

    test.each(sp())("Single editor", (p) => {
      const markwhen = p(`title: my timelines

edit: example@example.com

description: my description
now - 10 years: an event`);

      const editors = markwhen.header.edit;
      expect(typeof editors).toBe("object");
      expect(editors.length).toBe(1);
      expect(editors).toContain("example@example.com");
    });

    test.each(sp())("Multiple editors", (p) => {
      const markwhen = p(`title: my timelines

edit: example@example.com, example2@example.com someoneelse@g.co

description: my description
now - 10 years: an event`);

      const editors = markwhen.header.edit;
      [
        "example@example.com",
        "example2@example.com",
        "someoneelse@g.co",
      ].forEach((e) => expect(editors).toContain(e));
    });

    test.each(sp())("Viewers and editors 1", (p) => {
      const markwhen = p(`title: my timelines

view: me@example.com, someone@google.com b@g.i
edit: example@example.com, example2@example.com someoneelse@g.co

description: my description
now - 10 years: an event`);

      const editors = markwhen.header.edit;
      [
        "example@example.com",
        "example2@example.com",
        "someoneelse@g.co",
      ].forEach((e) => expect(editors).toContain(e));
      const viewers = markwhen.header.view;
      ["me@example.com", "someone@google.com", "b@g.i"].forEach((e) =>
        expect(viewers).toContain(e),
      );
    });

    test.each(sp())("Viewers and editors 2", (p) => {
      const markwhen = p(`title: my timelines

edit: example@example.com, example2@example.com someoneelse@g.co
view: me@example.com, someone@google.com b@g.i

description: my description
now - 10 years: an event`);

      const editors = markwhen.header.edit;
      [
        "example@example.com",
        "example2@example.com",
        "someoneelse@g.co",
      ].forEach((e) => expect(editors).toContain(e));
      const viewers = markwhen.header.view;
      ["me@example.com", "someone@google.com", "b@g.i"].forEach((e) =>
        expect(viewers).toContain(e),
      );
    });
  });

  describe("Date range parsing", () => {
    test("parse now", () => {
      const range = parseDateRange("now:");
      expect(range).toBeTruthy();
      expect(range?.fromDateTime.day).toBe(range?.toDateTime.day);
    });

    test("parse month", () => {
      const range = parseDateRange("10/2022:");
      expect(range).toBeTruthy();
      checkDate(range!.fromDateTime, 2022, 10, 1);
      checkDate(range!.toDateTime, 2022, 11, 1);
    });

    test("parse range", () => {
      const range = parseDateRange("2000-02-21/2001-01-01:");
      expect(range).toBeTruthy();
      checkDate(range!.fromDateTime, 2000, 2, 21);
      checkDate(range!.toDateTime, 2001, 1, 2);
    });

    test("parse relative", () => {
      const range = parseDateRange("2000-02-21 / 3 years:");
      expect(range).toBeTruthy();
      checkDate(range!.fromDateTime, 2000, 2, 21);
      checkDate(range!.toDateTime, 2003, 2, 21);
    });
  });
});
describe("mrakdown style image", () => {
  test.each(sp())("images are parsed", (p) => {
    const mw = p(`
now: hello ![](example.com/image)
![](https://example.com/image2.jpg)

    `);

    const supplemental = (get(mw.events, [0]) as Event)?.supplemental;
    expect(supplemental).toBeTruthy();
    expect(supplemental).toHaveLength(2);
    expect(supplemental?.[0].type).toBe("image");
    expect((supplemental?.[0] as Image).link).toBe("http://example.com/image");
  });

  test.each(sp())("image text is removed from first line", (p) => {
    const mw = p(`
now: hello ![](example.com/image)
![](https://example.com/image2.jpg)

    `);

    const firstEvent = get(mw.events, [0]) as Event;
    expect(firstEvent?.firstLine.restTrimmed).toBe("hello ");
  });

  test.each(sp())("images 3", (p) => {
    const mw = p(
      `10/2010: Barn built across the street ![](https://commons.wikimedia.org/wiki/File:Suzanna_Randall_at_ESO_Headquarters_in_Garching,_Germany.jpg#/media/File:Suzanna_Randall_at_ESO_Headquarters_in_Garching,_Germany.jpg)`,
    );

    const firstEvent = get(mw.events, [0]) as Event;
    expect(firstEvent?.firstLine.restTrimmed).toBe(
      "Barn built across the street ",
    );
  });

  test.each(sp())("supplemental items appear in order", (p) => {
    const mw =
      p(`10/2010: Barn built across the street ![](https://user-images.githubusercontent.com/10823320/199108323-99529603-fab1-485c-ae7f-23c8cbab6918.png)
some text in the middle

![](https://user-images.githubusercontent.com/10823320/199339494-310d9159-238c-4ba6-be8c-57906d77c08e.png)

other middle text

![](https://user-images.githubusercontent.com/10823320/199339494-310d9159-238c-4ba6-be8c-57906d77c08e.png)

- [] checkbox
some text after`);

    const firstEvent = get(mw.events, [0]) as Event;
    const supplemental = firstEvent?.supplemental;
    expect(supplemental).toBeTruthy();
    expect(supplemental?.map((block) => block.type)).toEqual([
      "image",
      "text",
      "paragraphBreak",
      "image",
      "paragraphBreak",
      "text",
      "paragraphBreak",
      "image",
      "paragraphBreak",
      "checkbox",
      "text",
    ]);
  });
});

describe("ranges", () => {
  test("ranges that abut end of string", () => {
    const source = `
timezone: +5

#generalGrievous:
  timezone: +0

#t:
  timezone: -5

section generalGrievous #generalGrievous

section t #t

2023-05-01: this is an event in asia or something

2023-05-01: this is an event in the  uk timezone
#generalGrievous

endSection
endSection
section uk

2023-05-01: this is an event in the UK timezone

#generalGrievous


2023-05-01: this
endSection`;

    expect(parse(source).events.children[1].textRanges.whole.to).toBe(source.length);
  });

  test("ranges that abut the end of the string 1", () => {
    const mw = parse("now: event!");
    expect(mw.events.children[0].textRanges.whole.to).toBe(
      "now: event!".length,
    );
  });

  test("event range starts at beginning of line", () => {
    const mw = parse(`  now: this is an event
    
    1834: this is also an event`);

    expect(nthEvent(mw, 0).textRanges.whole.from).toBe(0);
    expect(nthEvent(mw, 1).textRanges.whole.from).toBe(29);
  });

  test("section ranges 1", () => {
    const s = `section Section
now: this is podracing
endSection`;
    const mw = parse(s);

    expect(mw.events.children[0].textRanges.whole.from).toBe(0);
    expect(mw.events.children[0].textRanges.whole.to).toBe(s.length);
  });

  test("section ranges 2", () => {
    const s = `section Section
now: this is podracing 

section New Group
2025-01-30: hello
endSection
endSection`;
    const mw = parse(s);

    const section = mw.events.children[0] as EventGroup;
    expect(section.textRanges.whole.from).toBe(0);
    expect(section.textRanges.whole.to).toBe(s.length);

    const group = section.children[1] as EventGroup;
    expect(group.textRanges.whole.from).toBe(s.indexOf("section New Group"));
    expect(group.textRanges.whole.to).toBe(s.indexOf("endSection") + "endSection".length);
  });

  test("unfinished sections extend through EOF", () => {
    const s = `section Section
now: this is podracing 

section New Group
2025-01-30: hello`;
    const mw = parse(s);

    const section = mw.events.children[0] as EventGroup;
    expect(section.textRanges.whole.from).toBe(0);
    expect(section.textRanges.whole.to).toBe(s.length);

    const group = section.children[1] as EventGroup;
    expect(group.textRanges.whole.from).toBe(s.indexOf("section New Group"));
    expect(group.textRanges.whole.to).toBe(s.length);
  });
});

describe("completion", () => {
  test.each(sp())(
    "checkbox in event description line indicates completion",
    () => {
      const mw = parse(`
now: [] some item

2 days: [] another item

4 days: third item

6 days: [x] last item`);
      let event = nthEvent(mw, 0);
      expect(event.completed).toBe(false);

      event = nthEvent(mw, 1);
      expect(event.completed).toBe(false);

      event = nthEvent(mw, 2);
      expect(event.completed).toBe(undefined);

      event = nthEvent(mw, 3);
      expect(event.completed).toBe(true);
    },
  );

  test.each(sp())("completion items have correct ranges", () => {
    const mw = parse(`
now:  [] some item

2 days: [] another item

4 days: third item

6 days: [x] last item`);
    let event = nthEvent(mw, 0);
    const ranges = mw.ranges.filter(
      (r) => r.type === RangeType.CheckboxItemIndicator,
    );
    expect(ranges.length).toBe(3);

    expect(ranges[0].from).toBe(5);
    expect(ranges[0].to).toBe(9);
    expect(ranges[0].content).toBe(false);

    expect(ranges[1].from).toBe(28);
    expect(ranges[1].to).toBe(31);
    expect(ranges[1].content).toBe(false);

    expect(ranges[2].from).toBe(73);
    expect(ranges[2].to).toBe(77);
    expect(ranges[2].content).toBe(true);
  });

  // test.each(sp())("checklist item range", () => {
  //   const mw = `1999-09: birthday
  // - [] checklist item
  // - list item`;
  //   const parsed = parse(mw);
  //   let visited = false;
  //   for (const range of parsed.ranges) {
  //     if (range.type === RangeType.CheckboxItemIndicator) {
  //       visited = true;
  //       expect(range.from).toBe(22);
  //       expect(range.to).toBe(23);
  //     }
  //     if (range.type === RangeType.listItemIndicator) {
  //       // expect(range.from).toBe()
  //     }
  //   }
  //   expect(visited).toBe(true);
  // });
});

describe("recurrence", () => {
  test.each(sp())("edtf recurrence 1", (p) => {
    const mw = p(
      `2019-01-01 / 2022-08-07 every 3 days for 3 days: event title`,
    );

    const first = nthEvent(mw, 0);
    expect(first.recurrence).toBeTruthy();
    expect(first.recurrence?.count).toBe(3);
    expect(first.recurrence?.freq).toBe(3);
    // expect(first.recurrence?.every.days).toBe(3);
    // expect(first.recurrence?.for?.days).toBe(3);
  });

  test.each(sp())("edtf recurrence 2", (p) => {
    const mw = p(`2022-08-07 every 12 months x30: event title`);

    const first = nthEvent(mw, 0);
    expect(first.recurrence).toBeTruthy();
    expect(first.recurrence?.interval).toBe(12);
    expect(first.recurrence?.freq).toBe(1);
    expect(first.recurrence?.count).toBe(30);
  });

  test.each(sp())("edtf recurrence 3", (p) => {
    const mw = p(`2022-08-07 every 2 years for 10 times: event title`);

    const first = nthEvent(mw, 0);
    expect(first.recurrence).toBeTruthy();
    expect(first.recurrence?.interval).toBe(2);
    expect(first.recurrence?.count).toBe(10);
    // expect(first.recurrence?.every.years).toBe(2);
    // expect(first.recurrence?.for?.times).toBe(10);
  });

  test.each(sp())("recurrence 1", (p) => {
    const mw = p(`Dec 1 2022 every 2 years: event title`);

    const first = nthEvent(mw, 0);
    expect(first.recurrence).toBeTruthy();
    // expect(first.recurrence?.every.years).toBe(2);
    // expect(first.recurrence?.for).toBeFalsy();
  });

  test.each(sp())("recurrence 2", (p) => {
    const mw = p(`Dec 1 every day for 10 years: event title`);

    const first = nthEvent(mw, 0);
    expect(first.recurrence).toBeTruthy();
    // expect(first.recurrence?.every.days).toBe(1);
    // expect(first.recurrence?.for?.years).toBe(10);
  });

  test.each(sp())("recurrence 3", (p) => {
    const mw = p(`Dec 1 every 40 days for 1 second: event title`);

    const first = nthEvent(mw, 0);
    expect(first.recurrence).toBeTruthy();
    // expect(first.recurrence?.every.days).toBe(40);
    // expect(first.recurrence?.for?.seconds).toBe(1);
  });

  test.each(sp())("recurrence range 1", (p) => {
    const mw = p(`Dec 1 every 40 days for 1 second: event title`);

    const first = nthEvent(mw, 0);
    expect(first.textRanges.recurrence?.from).toBe(6);
    expect(first.textRanges.recurrence?.to).toBe(32);
  });

  test.each(sp())("recurrence range 2", (p) => {
    const mw = p(`2022-08-07 every 12 months x30: event title`);

    const first = nthEvent(mw, 0);
    expect(first.textRanges.recurrence?.from).toBe(11);
    expect(first.textRanges.recurrence?.to).toBe(30);
  });

  test.each(sp())("recurrence with space between colon", (p) => {
    const string = `2022-08-07 every 12 months x30  : event title`;
    const mw = p(string);

    const first = nthEvent(mw, 0);
    expect(first.recurrence).toBeTruthy();
    expect(first.textRanges.recurrence?.from).toBe(11);
    expect(first.textRanges.recurrence?.to).toBe(30);
    expect(first.firstLine.restTrimmed).toBe("event title");

    const colonRange = mw.ranges.find((range) => range.to - range.from === 1);
    expect(colonRange).toBeTruthy();
    expect(colonRange?.from).toBe(32);
    expect(colonRange?.type).toBe(RangeType.DateRangeColon);
  });
});

describe("premature year parsing", () => {
  // A time earlier than now rolls into tomorrow, possibly into the next year.
  beforeAll(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 31, 9) });
  });
  afterAll(() => {
    jest.useRealTimers();
  });

  test.each(sp())("two digits aren't parsed as a year", (p) => {
    const string = "12: this should be noon";
    const mw = p(string);
    const first = nthEvent(mw, 0);
    const fromDt = DateTime.fromISO(first.dateRangeIso.fromDateTimeIso);
    expect(fromDt.hour).toBe(12);
    expect(fromDt.year).toBe(DateTime.now().year);
  });

  test.each(sp())("two digits > 24 aren't parsed as a year", (p) => {
    const string = "20: this should be 8pm";
    const mw = p(string);
    const first = nthEvent(mw, 0);
    const fromDt = DateTime.fromISO(first.dateRangeIso.fromDateTimeIso);
    expect(fromDt.hour).toBe(20);
    expect(fromDt.year).toBe(DateTime.now().year);
  });

  test.each(sp())("standalone digits aren't parsed as date", (p) => {
    const s = "9";
    const mw = p(s);
    expect(mw.events.children.length).toBe(0);
  });

  test.each(sp())("standalone digits aren't parsed as date", (p) => {
    const s = "12 this doesn't work";
    const mw = p(s);
    expect(mw.events.children.length).toBe(0);
  });

  test.each(sp())("standalone digits aren't parsed as date", (p) => {
    const s = "1988 this doesn't work";
    const mw = p(s);
    expect(mw.events.children.length).toBe(0);
  });
});

describe("version", () => {
  test("outputs the right version", () => {
    const pack = readFileSync(resolve("./", "package.json"), "utf-8");
    const version = JSON.parse(pack).version;
    expect(parse("").parser.version).toBe(version);
  });
});

describe("relative dates", () => {
  test("diff obj matches diff string 1", () => {
    const diffOb = RelativeDate.diffFromString("1 day 6 hours");
    expect(diffOb.days).toBe(1);
    expect(diffOb.hours).toBe(6);
  });
  test("diff obj matches diff string 2", () => {
    const diffOb = RelativeDate.diffFromString("now - 3 months 12 seconds");
    expect(diffOb.months).toBe(3);
    expect(diffOb.seconds).toBe(12);
  });
});

describe("edtf casual times", () => {
  test.each(sp())("no range", (p) => {
    const mw = p(`2023-10-30 9am: yes of course`);
    expect(
      DateTime.fromISO(firstEvent(mw).dateRangeIso.fromDateTimeIso).hour,
    ).toBe(9);
  });

  test.each(sp())("range", (p) => {
    const mw = p(`2023-10-30 9pm / 2023-11-11 13:00: yes of course`);
    const e = firstEvent(mw);
    const from = DateTime.fromISO(e.dateRangeIso.fromDateTimeIso);
    const to = DateTime.fromISO(e.dateRangeIso.toDateTimeIso);
    expect(from.hour).toBe(21);
    expect(to.hour).toBe(13);
  });

  test.each(sp())("minute", (p) => {
    const mw = p(`2023-10-30 9:19pm / 2023-11-11 13:00: yes of course`);
    const e = firstEvent(mw);
    const from = DateTime.fromISO(e.dateRangeIso.fromDateTimeIso);
    const to = DateTime.fromISO(e.dateRangeIso.toDateTimeIso);
    expect(from.hour).toBe(21);
    expect(from.minute).toBe(19);
    expect(to.hour).toBe(13);
  });
});

function getEvents(m: ParseResult) {
  return flat(m.events);
}

describe("explicit sections", () => {
  test.each(sp())("single section creates a group", (p) => {
    const mw = p(`
section My Section
2024: event inside section
endSection
`);

    const group = mw.events.children[0] as EventGroup;
    expect(isGroup(group)).toBe(true);
    expect(group.title).toBe("My Section");
    expect(group.children).toHaveLength(1);
    expect(isEvent(group.children[0])).toBe(true);
  });

  test.each(sp())("nested section", (p) => {
    const mw = p(`
section Parent Section
2024: event in parent

section Child Section
2025: event in child
endSection
endSection
`);

    const parent = mw.events.children[0] as EventGroup;
    expect(isGroup(parent)).toBe(true);
    expect(parent.title).toBe("Parent Section");
    expect(parent.children).toHaveLength(2);

    const child = parent.children[1] as EventGroup;
    expect(isGroup(child)).toBe(true);
    expect(child.title).toBe("Child Section");
    expect(child.children).toHaveLength(1);
  });

  test.each(sp())("adjacent sections are siblings", (p) => {
    const mw = p(`
section Section A
2024: event A

endSection
section Section B
2025: event B
endSection
`);

    expect(mw.events.children).toHaveLength(2);

    const sectionA = mw.events.children[0] as EventGroup;
    expect(sectionA.title).toBe("Section A");
    expect(sectionA.children).toHaveLength(1);

    const sectionB = mw.events.children[1] as EventGroup;
    expect(sectionB.title).toBe("Section B");
    expect(sectionB.children).toHaveLength(1);
  });

  test.each(sp())("multiple closers return to the root", (p) => {
    const mw = p(`
section Section A
2024: event A

section Subsection A1
2025: event A1

section Sub-subsection A1a
2026: event A1a

endSection
endSection
endSection
section Section B
2027: event B
endSection
`);

    // Should have 2 top-level sections
    expect(mw.events.children).toHaveLength(2);

    const sectionA = mw.events.children[0] as EventGroup;
    expect(sectionA.title).toBe("Section A");
    // Section A has: event A, Subsection A1
    expect(sectionA.children).toHaveLength(2);

    const subsectionA1 = sectionA.children[1] as EventGroup;
    expect(subsectionA1.title).toBe("Subsection A1");
    // Subsection A1 has: event A1, Sub-subsection A1a
    expect(subsectionA1.children).toHaveLength(2);

    const subsubsection = subsectionA1.children[1] as EventGroup;
    expect(subsubsection.title).toBe("Sub-subsection A1a");
    expect(subsubsection.children).toHaveLength(1);

    const sectionB = mw.events.children[1] as EventGroup;
    expect(sectionB.title).toBe("Section B");
    expect(sectionB.children).toHaveLength(1);
  });

  test.each(sp())("section names do not determine depth", (p) => {
    const mw = p(`
section Starting with level 2
2024: event 1

endSection
section Then level 1
2025: event 2
endSection
`);

    expect(mw.events.children).toHaveLength(2);

    const first = mw.events.children[0] as EventGroup;
    expect(first.title).toBe("Starting with level 2");

    const second = mw.events.children[1] as EventGroup;
    expect(second.title).toBe("Then level 1");
  });

  test.each(sp())("nested siblings share a parent", (p) => {
    const mw = p(`
section Main
section Sub 1
2024: event

endSection
section Sub 2
2025: event
endSection
endSection
`);

    const main = mw.events.children[0] as EventGroup;
    expect(main.title).toBe("Main");
    expect(main.children).toHaveLength(2);

    const sub1 = main.children[0] as EventGroup;
    expect(sub1.title).toBe("Sub 1");

    const sub2 = main.children[1] as EventGroup;
    expect(sub2.title).toBe("Sub 2");
  });

  test.each(sp())("section titles are trimmed", (p) => {
    const mw = p(`
section    Lots of spaces\t
2024: event
endSection
`);

    const section = mw.events.children[0] as EventGroup;
    expect(section.title).toBe("Lots of spaces");
  });

  test.each(sp())("sections support properties", (p) => {
    const mw = p(`
section My Section
color: blue
description: A nice section

2024: event
endSection
`);

    const section = mw.events.children[0] as EventGroup;
    expect(section.title).toBe("My Section");
    expect(section.properties.color).toBe("blue");
    expect(section.properties.description).toBe("A nice section");
    expect(section.children).toHaveLength(1);
  });

  test.each(sp())("style property defaults to group", (p) => {
    const mw = p(`
section My Section
2024: event
endSection
`);

    const section = mw.events.children[0] as EventGroup;
    // style defaults to 'group' when not specified
    expect(section.style).toBe("group");
  });

  test.each(sp())("style: section is respected", (p) => {
    const mw = p(`
section My Section
style: section

2024: event
endSection
`);

    const section = mw.events.children[0] as EventGroup;
    expect(section.style).toBe("section");
  });

  test.each(sp())("style: group is respected", (p) => {
    const mw = p(`
section My Section
style: group

2024: event
endSection
`);

    const section = mw.events.children[0] as EventGroup;
    expect(section.style).toBe("group");
  });

  test.each(sp())("six nested sections", (p) => {
    const mw = p(`
section Level 1
section Level 2
section Level 3
section Level 4
section Level 5
section Level 6
2024: deeply nested event
endSection
endSection
endSection
endSection
endSection
endSection
`);

    let current: EventGroup = mw.events;
    const titles = [
      "Level 1",
      "Level 2",
      "Level 3",
      "Level 4",
      "Level 5",
      "Level 6",
    ];

    for (let i = 0; i < 6; i++) {
      current = current.children[0] as EventGroup;
      expect(isGroup(current)).toBe(true);
      expect(current.title).toBe(titles[i]);
    }

    expect(isEvent(current.children[0])).toBe(true);
  });

  test.each(sp())("events at root level before any section", (p) => {
    const mw = p(`
2024: root event

section Section
2025: section event
endSection
`);

    expect(mw.events.children).toHaveLength(2);
    expect(isEvent(mw.events.children[0])).toBe(true);

    const section = mw.events.children[1] as EventGroup;
    expect(isGroup(section)).toBe(true);
    expect(section.title).toBe("Section");
  });

  test.each(sp())("events after section ends (at root)", (p) => {
    const mw = p(`
section Section A
2024: inside section

endSection
section Section B
2025: in section B
endSection
`);

    // Both sections should be at root level
    expect(mw.events.children).toHaveLength(2);
    const sectionA = mw.events.children[0] as EventGroup;
    const sectionB = mw.events.children[1] as EventGroup;

    expect(sectionA.children).toHaveLength(1);
    expect(sectionB.children).toHaveLength(1);
  });

  test.each(sp())("complex nesting with siblings at multiple levels", (p) => {
    const mw = p(`
section Chapter 1
section Section 1.1
2024: event 1.1

endSection
section Section 1.2
2025: event 1.2

section Subsection 1.2.1
2026: event 1.2.1

endSection
endSection
endSection
section Chapter 2
section Section 2.1
2027: event 2.1
endSection
endSection
`);

    expect(mw.events.children).toHaveLength(2);

    const chapter1 = mw.events.children[0] as EventGroup;
    expect(chapter1.title).toBe("Chapter 1");
    expect(chapter1.children).toHaveLength(2); // Section 1.1 and 1.2

    const section11 = chapter1.children[0] as EventGroup;
    expect(section11.title).toBe("Section 1.1");
    expect(section11.children).toHaveLength(1);

    const section12 = chapter1.children[1] as EventGroup;
    expect(section12.title).toBe("Section 1.2");
    expect(section12.children).toHaveLength(2); // event and Subsection 1.2.1

    const subsection121 = section12.children[1] as EventGroup;
    expect(subsection121.title).toBe("Subsection 1.2.1");
    expect(subsection121.children).toHaveLength(1);

    const chapter2 = mw.events.children[1] as EventGroup;
    expect(chapter2.title).toBe("Chapter 2");
    expect(chapter2.children).toHaveLength(1); // Section 2.1

    const section21 = chapter2.children[0] as EventGroup;
    expect(section21.title).toBe("Section 2.1");
  });

  test.each(sp())(
    "closing intermediate sections returns to the parent",
    (p) => {
      const mw = p(`
section Level 1
section Level 2
section Level 3
section Level 4
2024: deep event

endSection
endSection
endSection
section Back to Level 2
2025: level 2 event
endSection
endSection
`);

      const level1 = mw.events.children[0] as EventGroup;
      expect(level1.title).toBe("Level 1");
      expect(level1.children).toHaveLength(2); // Level 2 and "Back to Level 2"

      const level2 = level1.children[0] as EventGroup;
      expect(level2.title).toBe("Level 2");

      const level3 = level2.children[0] as EventGroup;
      expect(level3.title).toBe("Level 3");

      const level4 = level3.children[0] as EventGroup;
      expect(level4.title).toBe("Level 4");
      expect(level4.children).toHaveLength(1);

      const backToLevel2 = level1.children[1] as EventGroup;
      expect(backToLevel2.title).toBe("Back to Level 2");
      expect(backToLevel2.children).toHaveLength(1);
    },
  );

  test.each(sp())("empty section (no events)", (p) => {
    const mw = p(`
section Empty Section

endSection
section Section With Event
2024: an event
endSection
`);

    expect(mw.events.children).toHaveLength(2);

    const emptySection = mw.events.children[0] as EventGroup;
    expect(emptySection.title).toBe("Empty Section");
    expect(emptySection.children).toHaveLength(0);

    const sectionWithEvent = mw.events.children[1] as EventGroup;
    expect(sectionWithEvent.title).toBe("Section With Event");
    expect(sectionWithEvent.children).toHaveLength(1);
  });

  test.each(sp())(
    "section with only nested sections (no direct events)",
    (p) => {
      const mw = p(`
section Parent
section Child 1
2024: event 1

endSection
section Child 2
2025: event 2
endSection
endSection
`);

      const parent = mw.events.children[0] as EventGroup;
      expect(parent.title).toBe("Parent");
      expect(parent.children).toHaveLength(2);

      // Both children should be groups, not events
      expect(isGroup(parent.children[0])).toBe(true);
      expect(isGroup(parent.children[1])).toBe(true);
    },
  );

  test.each(sp())("flat iteration includes all events in sections", (p) => {
    const mw = p(`
section Section 1
2024: event 1
2025: event 2

endSection
section Section 2
2026: event 3
endSection
`);

    const allEvents = flat(mw.events);
    expect(allEvents).toHaveLength(3);
  });

  test.each(sp())("section with timezone property", (p) => {
    const mw = p(`
section Tokyo Events
timezone: Asia/Tokyo

2024-01-01 12:00: New Year in Tokyo
endSection
`);

    const section = mw.events.children[0] as EventGroup;
    expect(section.title).toBe("Tokyo Events");
    expect(section.properties.timezone).toBe("Asia/Tokyo");
  });

  test.each(sp())("multiple events in a section", (p) => {
    const mw = p(`
section Project Timeline
2024-01: Planning
2024-02: Development
2024-03: Testing
2024-04: Launch
endSection
`);

    const section = mw.events.children[0] as EventGroup;
    expect(section.children).toHaveLength(4);
    expect(flat(mw.events)).toHaveLength(4);
  });
});

function checkDate(
  dateTime: DateTime,
  year?: number | DateTime,
  month?: number,
  day?: number,
  hour?: number,
  minute?: number,
  second?: number,
) {
  if (year instanceof DateTime) {
    checkDateTime(dateTime, year);
  }
  if (year !== undefined) {
    expect(dateTime.year).toBe(year);
  }
  if (month !== undefined) {
    expect(dateTime.month).toBe(month);
  }
  if (day !== undefined) {
    expect(dateTime.day).toBe(day);
  }
  if (hour !== undefined) {
    expect(dateTime.hour).toBe(hour);
  }
  if (minute !== undefined) {
    expect(dateTime.minute).toBe(minute);
  }
  if (second !== undefined) {
    expect(dateTime.second).toBe(second);
  }
}
