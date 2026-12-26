import { ParsingContext } from "../ParsingContext.js";
import { SECTION_START_REGEX, SECTION_END_REGEX, TAG_REGEX } from "../regex.js";
import { EventGroup, type Range, RangeType } from "../Types.js";
import { parseZone } from "../zones/parseZone.js";
import { parseProperties } from "../parseHeader.js";

export function checkSection(
  lines: string[],
  i: number,
  lengthAtIndex: number[],
  context: ParsingContext
): { end: number } | false {
  const line = lines[i];
  const from = lengthAtIndex[i];
  const to = from + line.length;
  if (SECTION_END_REGEX.test(line)) {
    context.ranges.push({ from, to, type: RangeType.Section });
    if (context.currentPath.length > 1) {
      context.endCurrentGroup(to, { line: i, index: line.length });
    } else {
      context.parseMessages.push({
        type: "warning",
        message: "endSection has no matching section",
        pos: [from, to],
      });
    }
    return { end: i + 1 };
  }

  const match = line.match(SECTION_START_REGEX);
  if (!match) return false;

  const range = { from, to, type: RangeType.Section };
  context.ranges.push(range);
  const group = parseSection(match[1] ?? "", range);

  // Parse properties on subsequent lines
  const {
    properties,
    i: end,
    propOrder,
    range: propRange,
  } = parseProperties(lines, lengthAtIndex, i + 1, context);

  group.properties = properties;
  group.propOrder = propOrder;
  group.textRanges.properties = propRange;

  // Handle style property - default to 'group' if not specified
  if (properties.style === "section" || properties.style === "group") {
    group.style = properties.style;
  }

  // Handle timezone
  let tz = properties.timezone || properties.tz;
  if (typeof tz !== "string" && typeof tz !== "number") {
    tz = undefined;
  }
  if (tz) {
    const zone = parseZone(tz, context.cache);
    if (!zone) {
      context.parseMessages.push({
        type: "error",
        message: `Unable to parse timezone "${tz}"`,
        pos: [range.from, range.to],
      });
    }
  }

  group.startExpanded = properties.expanded !== false;
  context.push(group);

  context.startFoldableSection({
    type: RangeType.Section,
    startLine: i,
    startIndex: from,
    endIndex: to,
    foldStartIndex: to,
  });

  return { end };
}

function parseSection(titleText: string, range: Range): EventGroup {
  const group = new EventGroup();
  group.style = "group"; // Default style
  group.textRanges = {
    whole: range,
    definition: {
      from: range.from,
      to: range.to,
      type: RangeType.SectionDefinition,
    },
  };

  // Extract tags from the title
  const title = titleText.replace(TAG_REGEX, (match, tag) => {
    if (!group.tags.includes(tag)) {
      group.tags.push(tag);
    }
    return "";
  });

  group.title = title.trim();
  return group;
}
