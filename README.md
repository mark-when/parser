# Markwhen parser

Parse markwhen documents. Outputs a list of events given plain text.

See [markwhen.com](https://markwhen.com), [the documentation](https://docs.markwhen.com), and the [changelog](./CHANGELOG.md).

```js
import { parse } from "@markwhen/parser";

const markwhen = parse(`
title: this is my title
timezone: America/New_York

#neat:
  color: blue
  timezone: -3

2022: event

section My Group #neat
2024: another event
# Notes
This heading belongs to the event.
endSection

`);

console.log(markwhen);
```

## Migrating sections from 1.x

Version 2 uses `section` and `endSection` for nesting. Markdown headings no longer start sections. From this package directory, convert a heading-based document into a **separate file** and review it before replacing the original.

```sh
node scripts/convert-sections.mjs old.mw > converted.mw
```

The installed command is `markwhen-convert-sections`. It treats all headings outside fenced YAML as structural and rejects mixed syntax. Use `-` to read from stdin.

## Editing dates

To write a timeline edit back to text, use `formatEventDateRange(event, range,
timeline)`. Pass an event from the parsed timeline and a range containing Luxon
`fromDateTime` and `toDateTime` values. The formatter preserves custom syntax
where possible and checks that parsing the result reproduces both endpoints.
It returns `undefined` when the active rules cannot express the range; callers
should then leave the document unchanged. The older `dateRangeToString` remains
available for simple formatting and does not perform this validation.

Direct custom date captures are updated automatically. Rules that rearrange
captures can provide an output template:

```yaml
dateFormat:
  - pattern: '^week (\d{2})/(\d{4})$'
    from: '$2-W$1'
    fromFormat: "kkkk-'W'WW"
    duration: 1 week
    output:
      template: 'week {from}'
      fromFormat: WW/kkkk
```

An output template substitutes `{from}` and `{to}` using Luxon format tokens.
`output.fromFormat` and `output.toFormat` default to the rule's input formats.
Written end dates remain inclusive for day, week, month and year formats.
Fixed-duration rules can express moves but may need a second range rule to
express resizes. Built-in fallbacks are used only when they parse correctly
under the active rules, including `priority: only`.
