#!/usr/bin/env node
// One-way conversion for pre-2.0 Markwhen documents. Never write to the input.
import { readFileSync } from "node:fs";

const [path, ...extra] = process.argv.slice(2);
if (!path || extra.length || path === "--help") {
  console.error(
    "Usage: markwhen-convert-sections old.mw > new.mw  (use - for stdin)",
  );
  process.exit(path === "--help" ? 0 : 1);
}

const input = readFileSync(path === "-" ? 0 : path, "utf8");
const newline = input.includes("\r\n") ? "\r\n" : "\n";
const lines = input.split(/\r?\n/);
const trailing = input.endsWith("\n");
if (trailing) lines.pop();
const output = [];
const stack = [];

function closeTo(level) {
  while (stack.length && stack.at(-1).level >= level) {
    output.push(stack.pop().indent + "endSection");
  }
}

let inYaml = false;
for (const [index, line] of lines.entries()) {
  if (/^---\s*$/.test(line)) inYaml = !inYaml;
  const heading = !inYaml && line.match(/^(\s*)(#{1,6})\s+(.*)$/);
  if (heading) {
    const [, indent, hashes, title] = heading;
    closeTo(hashes.length);
    stack.push({ level: hashes.length, indent });
    output.push(indent + "section " + title);
  } else {
    if (!inYaml && /^\s*(?:section(?:\s.*)?|endSection)\s*$/.test(line)) {
      console.error(
        `Line ${index + 1} already uses a section keyword. Review the file before converting.`,
      );
      process.exit(1);
    }
    output.push(line);
  }
}
if (inYaml) {
  console.error("Unpaired --- delimiter. Review the file before converting.");
  process.exit(1);
}
closeTo(0);
process.stdout.write(output.join(newline) + (trailing ? newline : ""));
