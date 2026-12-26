import { spawnSync } from "node:child_process";
import { parse, EventGroup, RangeType } from "../src";
import { nthEvent } from "./testUtilities";

describe("section boundaries", () => {
  test("headings stay in the description and a closer restores the parent", () => {
    const mw = parse(`section Family #home
expanded: false
  section Babysitting
  2027: Dinner
  # Bedtime
  ## Stories #book
  endSection
2028: Reunion
endSection
2029: Dentist`);
    expect(mw.parseMessages).toEqual([]);
    expect(mw.events.children).toHaveLength(2);
    const family = mw.events.children[0] as EventGroup;
    expect(family).toMatchObject({
      title: "Family",
      tags: ["home"],
      startExpanded: false,
    });
    expect(family.children).toHaveLength(2);
    expect(family.children[0]).toMatchObject({
      title: "Babysitting",
      startExpanded: true,
    });
    expect(nthEvent(mw, 0).supplemental).toMatchObject([
      { raw: "# Bedtime" },
      { raw: "## Stories" },
    ]);
    expect(nthEvent(mw, 0).tags).toEqual(["book"]);
    expect(family.children[1]).toBe(nthEvent(mw, 1));
    expect(mw.events.children[1]).toBe(nthEvent(mw, 2));
    expect(mw.ranges.filter((r) => r.type === RangeType.Section)).toHaveLength(
      4,
    );
  });

  test("headings never create groups, including at the top level", () => {
    const mw = parse("# Old section\n2025: A\n# Notes\n## Details\n2026: B");
    expect(mw.events.children).toHaveLength(2);
    expect(nthEvent(mw, 0).supplemental).toMatchObject([
      { raw: "# Notes" },
      { raw: "## Details" },
    ]);
    expect(mw.ranges.some((r) => r.type === RangeType.Section)).toBe(false);
  });

  test("only standalone delimiters are reserved", () => {
    const prose = [
      "end",
      "endless",
      "endSection here",
      "sectional",
      "group Work",
      "endGroup",
    ];
    const mw = parse(
      [
        "section",
        "section: property",
        "2026: A",
        ...prose,
        " endSection  ",
      ].join("\r\n"),
    );
    expect(mw.parseMessages).toEqual([]);
    expect(mw.events.children[0]).toMatchObject({
      title: "",
      properties: { section: "property" },
    });
    expect(nthEvent(mw, 0).supplemental).toMatchObject(
      prose.map((raw) => ({ raw })),
    );
  });

  test("warns on orphaned and missing closers, retaining all events", () => {
    const mw = parse("endSection\n2026: A\nsection B\nsection C\n2027: D");
    expect(mw.parseMessages.map((m) => m.message)).toEqual([
      "endSection has no matching section",
      "Missing endSection",
      "Missing endSection",
    ]);
    expect(mw.events.children).toHaveLength(2);
    expect(nthEvent(mw, 1).firstLine.restTrimmed).toBe("D");
  });
});

describe("convert-sections", () => {
  const run = (input: string) =>
    spawnSync(process.execPath, ["scripts/convert-sections.mjs", "-"], {
      input,
      encoding: "utf8",
    });

  test("preserves frontmatter, nested siblings, tags, blank lines and line endings", () => {
    const header = "---\r\n# Comment\r\n#tag: blue\r\n---\r\n";
    const result = run(
      header + "# A #tag\r\n  ### B\r\n2026: One\r\n\r\n## C\r\n# D",
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(
      header +
        [
          "section A #tag",
          "  section B",
          "2026: One",
          "",
          "  endSection",
          "section C",
          "endSection",
          "endSection",
          "section D",
          "endSection",
        ].join("\r\n"),
    );
    expect(parse(result.stdout).parseMessages).toEqual([]);
  });

  test("preserves the final newline and refuses mixed syntax before writing", () => {
    expect(run("# Team\n2025: Kickoff\n").stdout).toBe(
      "section Team\n2025: Kickoff\nendSection\n",
    );
    const result = run("# A\nsection B\nendSection");
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
  });
});
