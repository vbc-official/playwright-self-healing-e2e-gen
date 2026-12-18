#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const opts = { input: "", html: "", json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === "--input" || arg === "-i") && argv[i + 1]) {
      opts.input = argv[i + 1];
      i += 1;
    } else if ((arg === "--html" || arg === "-H") && argv[i + 1]) {
      opts.html = argv[i + 1];
      i += 1;
    } else if (arg === "--json") {
      opts.json = true;
    } else if (!arg.startsWith("-") && !opts.input) {
      opts.input = arg;
    }
  }
  return opts;
}

function extractBrokenSelectors(logText) {
  const found = new Map();
  const patterns = [
    /waiting for locator\((['"`])(.*?)\1\)/g,
    /locator\((['"`])(.*?)\1\)/g,
  ];

  const lines = logText.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const re of patterns) {
      re.lastIndex = 0;
      let match;
      while ((match = re.exec(line)) !== null) {
        const sel = match[2].trim();
        if (!sel) continue;
        if (!found.has(sel)) {
          found.set(sel, { selector: sel, line: idx + 1 });
        }
      }
    }
  });

  return Array.from(found.values());
}

function diagnoseSelector(sel) {
  const reasons = [];
  if (/:nth-(?:child|of-type)\(|:(?:first|last)-child/.test(sel)) {
    reasons.push("Positional CSS pseudo-selector breaks on DOM reordering");
  }
  if ((sel.match(/>/g) || []).length >= 2) {
    reasons.push("Deep child combinator chain breaks on wrapper refactors");
  }
  if (/\.(?:bg|text|px|py|p|m|w|h|hover\\?:|rounded)-/.test(sel)) {
    reasons.push("Tailwind utility classes change during visual/theme updates");
  }
  if (sel.startsWith("//") || sel.startsWith("(//")) {
    reasons.push("XPath hierarchy is tightly coupled to DOM structure");
  }
  if (reasons.length === 0) {
    reasons.push("Raw CSS/attribute selector lacks semantic accessibility contract");
  }
  return reasons;
}

function extractHtmlCandidates(htmlText) {
  const candidates = [];
  const labelMap = new Map();
  const labelRe = /<label\b([^>]*)>([\s\S]*?)<\/label>/gi;
  let lm;
  while ((lm = labelRe.exec(htmlText)) !== null) {
    const forMatch = /\bfor\s*=\s*["']([^"']+)["']/i.exec(lm[1]);
    const txt = lm[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (forMatch && txt) labelMap.set(forMatch[1], txt);
  }

  const elemRe = /<(input|select|textarea|button|a)\b([^>]*)(?:\/>|>([\s\S]*?)<\/\1>|>)/gi;
  let em;
  while ((em = elemRe.exec(htmlText)) !== null) {
    const tag = em[1].toLowerCase();
    const attrs = em[2];
    const innerText = (em[3] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const id = (/\bid\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1] || "";
    const testId = (/\bdata-testid\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1] || "";
    const aria = (/\baria-label\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1] || "";
    const placeholder = (/\bplaceholder\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1] || "";
    const type = (/\btype\s*=\s*["']([^"']+)["']/i.exec(attrs) || [])[1] || "text";
    const label = (id && labelMap.get(id)) || "";
    candidates.push({ tag, type, id, testId, aria, placeholder, label, innerText });
  }
  return candidates;
}

function suggestReplacements(selector, htmlCandidates) {
  const suggestions = [];
  const lower = selector.toLowerCase();

  if (lower.includes("checkbox")) {
    const match = htmlCandidates.find((c) => c.type === "checkbox");
    if (match && (match.aria || match.label)) {
      suggestions.push(`page.getByRole('checkbox', { name: '${match.aria || match.label}' })`);
    } else {
      suggestions.push("page.getByRole('checkbox', { name: '<checkbox label>' })");
    }
  } else if (lower.includes("button") || lower.includes("bg-indigo") || lower.includes("bg-slate")) {
    const btn = htmlCandidates.find((c) => c.tag === "button" && c.innerText);
    if (btn) {
      suggestions.push(`page.getByRole('button', { name: '${btn.innerText}' })`);
      if (btn.testId) suggestions.push(`page.getByTestId('${btn.testId}')`);
    } else {
      suggestions.push("page.getByRole('button', { name: '<visible button text>' })");
      suggestions.push("page.getByTestId('<button-testid>')");
    }
  } else if (lower.includes("input")) {
    const textInput = htmlCandidates.find((c) => c.tag === "input" && c.type !== "checkbox");
    if (textInput && textInput.label) {
      suggestions.push(`page.getByLabel('${textInput.label}')`);
    } else if (textInput && textInput.placeholder) {
      suggestions.push(`page.getByPlaceholder('${textInput.placeholder}')`);
    }
    suggestions.push("page.getByRole('textbox', { name: '<field label>' })");
  } else if (selector.startsWith("//") || lower.includes("h2") || lower.includes("h1")) {
    suggestions.push("page.getByRole('heading', { name: '<heading text>' })");
    suggestions.push("page.getByText('<visible confirmation text>')");
  } else {
    suggestions.push("page.getByRole('<aria-role>', { name: '<accessible name>' })");
    suggestions.push("page.getByTestId('<stable-testid>')");
  }

  return Array.from(new Set(suggestions));
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.input) {
    console.error("Usage: node scripts/locator_healer.js --input <test-or-log-file> [--html <page.html>] [--json]");
    process.exit(1);
  }

  const inputPath = path.resolve(opts.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Error: Input file not found: ${inputPath}`);
    process.exit(1);
  }

  const logText = fs.readFileSync(inputPath, "utf8");
  const htmlCandidates = opts.html && fs.existsSync(path.resolve(opts.html))
    ? extractHtmlCandidates(fs.readFileSync(path.resolve(opts.html), "utf8"))
    : [];

  const broken = extractBrokenSelectors(logText);
  const report = broken.map((entry) => ({
    broken_selector: entry.selector,
    line: entry.line,
    diagnosis: diagnoseSelector(entry.selector),
    recommended_locators: suggestReplacements(entry.selector, htmlCandidates),
  }));

  if (opts.json) {
    console.log(JSON.stringify({ file: opts.input, healed_count: report.length, items: report }, null, 2));
    return;
  }

  console.log(`=== Locator Healer Report: ${opts.input} ===`);
  console.log(`Broken/Brittle Selectors Analyzed: ${report.length}`);
  for (const item of report) {
    console.log(`\n[L${item.line}] ${item.broken_selector}`);
    console.log(`  Why it broke: ${item.diagnosis.join("; ")}`);
    console.log(`  Heal with:`);
    for (const rec of item.recommended_locators) {
      console.log(`    - ${rec}`);
    }
  }
}

main();
