import { DateTime } from "luxon";
import { ParsingContext } from "../ParsingContext.js";
import {
  DateFormat,
  DateRange,
  Event,
  EventGroup,
  Timeline,
  iter,
  isEvent,
  IdedEvents,
} from "../Types.js";
import {
  CustomDateSyntaxRule,
  getCustomDateSyntax,
  granularityFromFormat,
} from "../dateRange/customDateSyntax.js";
import { parsePastHeader } from "../parse.js";
import { linesAndLengths } from "../lines.js";
import { stringify } from "yaml";

export type FormatEventDateRangeOptions = {
  dateFormat?: DateFormat;
  /** Optional style-preserving candidates, checked before built-in fallbacks. */
  candidates?: string[];
  /** Use the same reference time as parsing when editing dates relative to now. */
  now?: DateTime;
};

/**
 * Format an edited event in its document context. Returns undefined when no
 * supported syntax parses back to exactly the requested range. Never rounds
 * endpoints based on the timeline's display scale.
 */
export function formatEventDateRange(
  event: Event,
  range: DateRange,
  timeline: Timeline,
  options: FormatEventDateRangeOptions = {},
): string | undefined {
  if (
    !range.fromDateTime.isValid ||
    !range.toDateTime.isValid ||
    +range.fromDateTime > +range.toDateTime
  )
    return;

  let previous: Event | undefined;
  let eventPath: number[] | undefined;
  const priorIds: IdedEvents = {};
  for (const { eventy, path } of iter(timeline.events)) {
    if (eventy === event) {
      eventPath = path;
      break;
    }
    if (isEvent(eventy)) {
      previous = eventy;
      if (eventy.id && !priorIds[eventy.id]) priorIds[eventy.id] = path;
    }
  }
  if (!eventPath) return;
  const now = options.now ?? DateTime.now();
  const startInLine =
    event.textRanges.datePart.from - event.textRanges.whole.from;
  const endInLine = event.textRanges.datePart.to - event.textRanges.whole.from;
  const beforeDate = event.firstLine.full.slice(0, startInLine);
  // Preserve the complete suffix, including recurrence, delimiter and title.
  const afterDate = event.firstLine.full.slice(endInLine);
  const properties = `\n---\n${stringify(event.properties)}---`;
  // Expansion may have populated dtstart. The edited start supplies it afresh;
  // only the authored recurrence options must survive the replacement.
  const recurrenceOptions = ({
    dtstart,
    ...options
  }: NonNullable<Event["recurrence"]>) => options;
  const originalRecurrence = JSON.stringify(
    recurrenceOptions(event.recurrence ?? {}),
  );

  // Normal document parsing can append events/sections. Copy the ancestor path
  // so candidate attempts cannot change the source tree or its ID map.
  const contextForAttempt = () => {
    const context = new ParsingContext(now);
    context.header = timeline.header;
    context.events = copyAncestors(timeline.events, eventPath!.slice(0, -1));
    context.ids = { ...priorIds };
    context.currentPath = [...eventPath!];
    context.tail = previous;
    return context;
  };
  const parseCandidate = (text: string) => {
    if (/[\r\n]/.test(text)) return;
    const context = contextForAttempt();
    const line = `${beforeDate}${text}${afterDate}`;
    const { lines, lengthAtIndex } = linesAndLengths(line + properties);
    // Use the same comment/section/event dispatch as document parsing. Limit the
    // pass to the event's first line; checkEvent consumes its property block.
    parsePastHeader(0, context, lines, lengthAtIndex, 1);
    const parsed = context.tail;
    if (
      !parsed ||
      parsed === previous ||
      parsed.firstLine.full !== line ||
      parsed.textRanges.datePart.from !== beforeDate.length ||
      parsed.textRanges.datePart.to !== beforeDate.length + text.length ||
      parsed.firstLine.rest !== event.firstLine.rest ||
      JSON.stringify(recurrenceOptions(parsed.recurrence ?? {})) !==
        originalRecurrence
    )
      return;
    if (context.parseMessages.some((message) => message.type === "error"))
      return;
    // These retain the named zones used for parsing and event timezone overrides.
    return {
      fromDateTime: context.earliest!,
      toDateTime: context.latest!,
      customDateRule: parsed.customDateRule,
    };
  };
  const matches = (parsed: DateRange | undefined) =>
    parsed &&
    +parsed.fromDateTime === +range.fromDateTime &&
    +parsed.toDateTime === +range.toDateTime;
  const original = event.firstLine.datePart ?? "";
  const parsedOriginal = parseCandidate(original);
  if (matches(parsedOriginal)) return original;

  // Keep named zones from parsing: fixed ISO offsets cannot handle DST moves.
  const from = range.fromDateTime.setZone(
    parsedOriginal?.fromDateTime.zone ?? contextForAttempt().timezone,
  );
  const to = range.toDateTime.setZone(
    parsedOriginal?.toDateTime.zone ?? contextForAttempt().timezone,
  );
  const syntax = getCustomDateSyntax(contextForAttempt());
  const originalRule = parsedOriginal?.customDateRule;
  const rules = syntax?.rules ?? [];
  const customCandidates: string[] = [];
  if (originalRule !== undefined) {
    customCandidates.push(
      ...formatCustomRule(rules[originalRule], from, to, original),
    );
  }
  // Other rules can provide an explicit range when the original syntax cannot
  // express a resize (for example a date with a fixed two-day duration).
  rules.forEach((rule, index) => {
    if (index !== originalRule)
      customCandidates.push(...formatCustomRule(rule, from, to));
  });
  const candidates = [
    ...customCandidates,
    ...(options.candidates ?? []),
    ...builtInCandidates(
      from,
      to,
      options.dateFormat ??
        (typeof timeline.header.dateFormat === "string"
          ? timeline.header.dateFormat
          : undefined),
    ),
  ];
  for (const candidate of new Set(candidates)) {
    if (matches(parseCandidate(candidate))) return candidate;
  }
}

function copyAncestors(root: EventGroup, path: number[]): EventGroup {
  const copy = { ...root, children: [...root.children] };
  if (path.length) {
    const [index, ...rest] = path;
    copy.children[index] = copyAncestors(
      root.children[index] as EventGroup,
      rest,
    );
  }
  return copy;
}

function partFormat(part: unknown, fallback: unknown): string | undefined {
  const format =
    part && typeof part === "object"
      ? ((part as Record<string, unknown>).format ?? fallback)
      : fallback;
  return typeof format === "string" ? format : undefined;
}

function writtenEnd(to: DateTime, format: string) {
  const precision =
    format.toLowerCase() === "iso" ? "instant" : granularityFromFormat(format);
  return ["year", "month", "week", "day"].includes(precision)
    ? to.minus({ [precision]: 1 })
    : to;
}

function formatDate(date: DateTime, format: string) {
  return format.toLowerCase() === "iso"
    ? date.toISO()!
    : date.toFormat(format, { locale: "en-US" });
}

function captureIndex(part: unknown): number | undefined {
  if (part === undefined) return 0;
  if (typeof part === "string") {
    const match = part.match(/^\$(\d+)$/);
    return match ? Number(match[1]) : undefined;
  }
  if (part && typeof part === "object") {
    const object = part as Record<string, unknown>;
    if (/^\d+$/.test(String(object.group))) return Number(object.group);
    return captureIndex(object.template ?? object.value ?? null);
  }
}

function formatCustomRule(
  rule: CustomDateSyntaxRule,
  from: DateTime,
  to: DateTime,
  original?: string,
): string[] {
  const fromFormat = partFormat(rule.from, rule.fromFormat);
  const toFormat = partFormat(rule.to, rule.toFormat);
  if (!fromFormat) return [];
  try {
    const candidates: string[] = [];
    const output = rule.output;
    if (output && typeof output.template === "string") {
      candidates.push(
        output.template.replace(/\{(from|to)\}/g, (_, part) =>
          part === "from"
            ? formatDate(from, output.fromFormat ?? fromFormat)
            : formatDate(
                writtenEnd(to, toFormat ?? fromFormat),
                output.toFormat ?? toFormat ?? fromFormat,
              ),
        ),
      );
    }
    if (original !== undefined && typeof rule.pattern === "string") {
      // Capture offsets preserve prefixes, separators and repeated date values.
      // Only direct date captures are reversible; transformed templates use output.
      const match = new RegExp(rule.pattern, "d").exec(original);
      const edits: { from: number; to: number; value: string }[] = [];
      for (const [part, format, date] of [
        [rule.from, fromFormat, from],
        [rule.to, toFormat, toFormat ? writtenEnd(to, toFormat) : to],
      ] as const) {
        if (!format) continue;
        const index = captureIndex(part);
        const offsets =
          index === undefined ? undefined : match?.indices?.[index];
        if (!offsets) return candidates;
        edits.push({
          from: offsets[0],
          to: offsets[1],
          value: formatDate(date, format),
        });
      }
      edits.sort((a, b) => b.from - a.from);
      if (
        edits.some(
          (edit, index) => index > 0 && edit.to > edits[index - 1].from,
        )
      )
        return candidates;
      let result = original;
      for (const edit of edits)
        result =
          result.slice(0, edit.from) + edit.value + result.slice(edit.to);
      candidates.push(result);
    } else if (rule.from === undefined && rule.to === undefined) {
      candidates.push(formatDate(from, fromFormat));
    }
    return candidates;
  } catch {
    // Malformed output formats must never prevent a valid fallback.
    return [];
  }
}

function* builtInCandidates(from: DateTime, to: DateTime, dateFormat?: string) {
  // Calendar-sized expressions use inclusive written ends. All candidates are
  // validated, so a partial day/month/year will use a more precise expression.
  const formats = ["yyyy", "yyyy-MM", "kkkk-'W'WW", "yyyy-MM-dd"];
  if (dateFormat) formats.unshift(dateFormat);
  for (const format of formats) {
    // An instant must not be written as an apparently reversed calendar range.
    if (+from === +to) break;
    const start = formatDate(from, format);
    const end = formatDate(writtenEnd(to, format), format);
    yield start;
    yield `${start}${format.includes("/") ? " - " : " / "}${end}`;
  }
  // Local clock expressions respect inherited and event-level timezones.
  yield `${from.toFormat("yyyy-MM-dd HH:mm")} / ${to.toFormat("yyyy-MM-dd HH:mm")}`;
  yield `${from.toFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'")} - ${to.toFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'")}`;
  const start = from.toUTC().toISO()!;
  const end = to.toUTC().toISO()!;
  yield start;
  yield `${start} - ${end}`;
}
