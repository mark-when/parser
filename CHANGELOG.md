## 2.0.1

- Preserve frontmatter and tag colors in files with Windows (CRLF) line endings, including when a blank line precedes the closing `---`. YAML errors still point to the original text.

## 2.0.0

- Breaking change: use `section Title` and a standalone `endSection` to group events. Markdown headings stay in event descriptions.
- Section properties support `expanded: false` alongside `style: group` and `style: section`. Unmatched delimiters produce warnings.
- Added `markwhen-convert-sections` to convert heading-based documents. See the [migration instructions](./README.md#migrating-sections-from-1x).

## 1.3.0

- Added `formatEventDateRange` for validated range edits in document context. Custom date captures retain their syntax; transformed rules can define `output` templates.
- Added `customDateRule` metadata to parsed custom events and ranges.
- Formatting preserves exact endpoints and returns `undefined` when the active syntax cannot represent an edit, including under `priority: only`.
- Candidate validation uses document parsing with the original event suffix, preserving recurrence and rejecting output that becomes a comment or section.
- Fixed recurrence parsing and expansion when importing the ESM package directly in Node.
- Fixed custom rule fallback with `priority: last`, custom event colon positions when dates contain times, and calendar arithmetic across daylight saving changes.
- Custom precision detection now ignores quoted literals and treats Luxon `L` tokens as months.

## 1.2.0

- Added `paragraphBreak` supplemental blocks so blank lines in event descriptions are preserved in output

## 1.1.0

- Breaking: `dateFormat` no longer accepts the legacy string form like `dateFormat: d/M/y`.
- Added header-defined `dateFormat` rules for custom date range parsing. Rules support `pattern`, `fromFormat`, `toFormat`, `from`, `to`, `duration`, and `priority: first | last | only`.
- `dateFormat` rules can be provided as shorthand lists or expanded objects with `rules`.
- Custom date formats now participate in normal event parsing, event boundary detection, editor ranges, and timezone handling.
- Added `iso` as a supported custom rule format for ISO date/time captures.

## 0.16.5

- Fix some previously commented out tests
- Include media urls when stripping out extraneous text when generating urls per entry

## 0.16.4

- Strip raw urls when we're making our own urls

## 0.16.0

- function signature for both `entrySet` and `headerSet` have changed - no longer takes a key path but rather just a whole object

## 0.15.1

- `entrySet` behaves the same as `headerSet` but for setting properties on an event or group
- `merge` parameter in both `entrySet` and `headerSet` to preseve other values when setting a new one

## 0.15.0

- Breaking because the types of `event.properties` and `group.properties` have changed from `[string, any][]` to `any`.
- Event and group properties are now objects instead of nested arrays. Both groups and events have a new property `propOrder` which is an array of ordered keys of top level properties.

## 0.14.19

- deal with event prop hastags like we do in the header

## 0.14.18

- Allow periods and dashes in event and group property keys

## 0.14.17

- And another one

## 0.14.16

- Fix ESM import issue

## 0.14.15

- `from` and `to` for event timezones

## 0.14.14

- Name for iCal calendar

## 0.14.13

- iCal production

## 0.12.0

Support for properties on events and event groups and restructuring of the parser output.

This is a significant and breaking change. Whereas previously the parser would output `Node`s with `.value`s, now `EventGroup`s have `.children` and those children and either `Event`s or `EventGroup`s directly; there is no intermediate `Node`.

The structure of an `Event` has also changed significantly - it has been flattened with some duplicate fields removed.

## 0.10.8

- export dateRangeToString

## 0.10.5

- additional export

## 0.10.4

- Manually bump version in parse.ts instead of importing package.json

## 0.10.3

- Missed some exports from 0.10.2

## 0.10.2

- Missed some exports from 0.10.1

## 0.10.1

- Missed some exports from 0.10.0

## 0.10.0

- Merge all exports to be from index.js

## 0.9.8

- Fixed bug where some events with times did not have the correct timezone

## 0.9.7

- Add exports to package.json

## 0.9.5

- Return the right version

## 0.9.4

- Fix for two digit numbers being parsed as years

## 0.9.3

- Only prefix lines in descriptions if they would have otherwise been parsed as a date or date range

## 0.9.2

- Rudimentary ical parsing via [`parseICal`](src/index.ts)

## 0.9.1

- Add parser version as part of output

## 0.9.0

- Remove lineFrom & lineTo in ranges

## 0.8.8

- Add support for timezone specification via the header

## 0.7.0

- Remove support for pages

## 0.6.5

- Removed shell command (use `@markwhen/mw` instead)
- Support for folding events in editor

## 0.5.2

- Added shell command for parsing markwhen: `mw {file name}` or `bash bin/index.js {file name}`

## 0.5.1

- Better support for yaml frontmatter

## 0.5.0

- Support for yaml frontmatter

## 0.4.9

- Fix list item content ranges

## 0.4.8

- Add recurrence match to edtf range match too

## 0.4.6

- Add recurrence match to recurrence range content

## 0.4.5

- Add utility function `expand` (src/utilities/recurrence.ts) to expand recurrent events

## 0.4.3

- Add eventText directly to Event and EventDescription (parsed from regex instead of inferred)

## 0.4.1

- Recurrence range bug fixes

## 0.4.0

- Recurrence syntax
  every (number) (durationUnit) (for (number) (durationUnit | 'times') | x(number))?
