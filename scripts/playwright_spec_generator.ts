#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

interface ExtractedElement {
  tag: string;
  role: string;
  name: string;
  labelText: string;
  placeholder: string;
  testId: string;
  id: string;
  inputType: string;
  propName: string;
  locatorExpr: string;
}

const __scriptPath = fileURLToPath(import.meta.url);
void __scriptPath;

function parseArgs(argv: string[]): { input: string; out: string; pageName: string } {
  let input = "";
  let out = "";
  let pageName = "";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === "--input" || arg === "-i") && argv[i + 1]) {
      input = argv[i + 1];
      i += 1;
    } else if ((arg === "--out" || arg === "-o") && argv[i + 1]) {
      out = argv[i + 1];
      i += 1;
    } else if ((arg === "--name" || arg === "-n") && argv[i + 1]) {
      pageName = argv[i + 1];
      i += 1;
    } else if (!arg.startsWith("-") && !input) {
      input = arg;
    }
  }

  return { input, out, pageName };
}

function toCamelCase(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return "element";
  return cleaned
    .map((part, idx) =>
      idx === 0
        ? part.toLowerCase()
        : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
    )
    .join("");
}

function toPascalCase(raw: string): string {
  const camel = toCamelCase(raw);
  return camel.charAt(0).toUpperCase() + camel.slice(1);
}

function parseAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\}))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRe.exec(attrString)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? "true";
    attrs[key] = val.trim();
  }
  return attrs;
}

function escapeSingleQuotes(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function resolveRole(tag: string, inputType: string): string {
  if (tag === "button") return "button";
  if (tag === "a") return "link";
  if (tag === "select") return "combobox";
  if (tag === "textarea") return "textbox";
  if (tag === "input") {
    if (inputType === "checkbox") return "checkbox";
    if (inputType === "radio") return "radio";
    if (inputType === "submit" || inputType === "button" || inputType === "reset") {
      return "button";
    }
    return "textbox";
  }
  return "generic";
}

function buildLocatorExpr(
  role: string,
  accessibleName: string,
  labelText: string,
  placeholder: string,
  testId: string,
  id: string,
  nameAttr: string
): string {
  if (accessibleName) {
    return `this.page.getByRole('${role}', { name: '${escapeSingleQuotes(accessibleName)}' })`;
  }
  if (labelText) {
    return `this.page.getByLabel('${escapeSingleQuotes(labelText)}')`;
  }
  if (testId) {
    return `this.page.getByTestId('${escapeSingleQuotes(testId)}')`;
  }
  if (placeholder) {
    return `this.page.getByPlaceholder('${escapeSingleQuotes(placeholder)}')`;
  }
  if (id) {
    return `this.page.locator('#${escapeSingleQuotes(id)}') /* TODO: add aria-label or data-testid */`;
  }
  if (nameAttr) {
    return `this.page.locator('[name="${escapeSingleQuotes(nameAttr)}"]') /* TODO: add aria-label or data-testid */`;
  }
  return `this.page.getByRole('${role}') /* TODO: disambiguate with aria-label or data-testid */`;
}

function extractElements(html: string): ExtractedElement[] {
  const labelMap = new Map<string, string>();
  const labelRe = /<label\b([^>]*)>([\s\S]*?)<\/label>/gi;
  let labelMatch: RegExpExecArray | null;
  while ((labelMatch = labelRe.exec(html)) !== null) {
    const attrs = parseAttributes(labelMatch[1]);
    const innerClean = labelMatch[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (attrs["for"] && innerClean) {
      labelMap.set(attrs["for"], innerClean);
    }
  }

  const results: ExtractedElement[] = [];
  const usedNames = new Set<string>();

  const tagRe = /<(input|select|textarea|button|a)\b([^>]*)(?:\/>|>([\s\S]*?)<\/\1>|>)/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = parseAttributes(match[2]);
    const innerText = (match[3] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const inputType = (attrs["type"] ?? "text").toLowerCase();

    if (tag === "input" && inputType === "hidden") continue;

    const id = attrs["id"] ?? "";
    const testId = attrs["data-testid"] ?? attrs["data-test"] ?? "";
    const placeholder = attrs["placeholder"] ?? "";
    const ariaLabel = attrs["aria-label"] ?? "";
    const labelText = (id && labelMap.get(id)) || "";
    const role = resolveRole(tag, inputType);

    let accessibleName = ariaLabel;
    if (!accessibleName && (tag === "button" || tag === "a")) {
      accessibleName = innerText;
    } else if (!accessibleName && tag === "input" && ["submit", "button", "reset"].includes(inputType)) {
      accessibleName = attrs["value"] ?? "";
    } else if (!accessibleName && labelText) {
      accessibleName = labelText;
    }

    const rawSeed =
      accessibleName || labelText || testId || placeholder || attrs["name"] || id || `${tag}_${results.length + 1}`;
    let propName = toCamelCase(rawSeed);
    if (usedNames.has(propName)) {
      propName = `${propName}${results.length + 1}`;
    }
    usedNames.add(propName);

    const locatorExpr = buildLocatorExpr(
      role,
      accessibleName,
      labelText,
      placeholder,
      testId,
      id,
      attrs["name"] ?? ""
    );

    results.push({
      tag,
      role,
      name: accessibleName,
      labelText,
      placeholder,
      testId,
      id,
      inputType,
      propName,
      locatorExpr,
    });
  }

  return results;
}

function generateSpec(pageName: string, elements: ExtractedElement[]): string {
  const className = `${pageName}Page`;
  const lines: string[] = [
    `import { test, expect, type Locator, type Page } from '@playwright/test';`,
    ``,
    `export class ${className} {`,
    `  readonly page: Page;`,
  ];

  for (const el of elements) {
    lines.push(`  readonly ${el.propName}: Locator;`);
  }

  lines.push(``);
  lines.push(`  constructor(page: Page) {`);
  lines.push(`    this.page = page;`);
  for (const el of elements) {
    lines.push(`    this.${el.propName} = ${el.locatorExpr};`);
  }
  lines.push(`  }`);
  lines.push(``);
  lines.push(`  async goto(url: string): Promise<void> {`);
  lines.push(`    await this.page.goto(url);`);
  lines.push(`  }`);
  lines.push(`}`);
  lines.push(``);
  lines.push(`test.describe('${pageName} Role-First E2E Suite', () => {`);
  lines.push(`  test('completes primary interactive flow', async ({ page }) => {`);
  lines.push(`    const ui = new ${className}(page);`);
  lines.push(`    await ui.goto('https://example.com/');`);
  lines.push(``);

  for (const el of elements) {
    if (el.tag === "input" && el.inputType === "checkbox") {
      lines.push(`    await ui.${el.propName}.check();`);
    } else if (el.tag === "input" && el.inputType === "email") {
      lines.push(`    await ui.${el.propName}.fill('user@example.com');`);
    } else if (el.tag === "input" || el.tag === "textarea") {
      lines.push(`    await ui.${el.propName}.fill('Sample Value');`);
    } else if (el.tag === "select") {
      lines.push(`    await ui.${el.propName}.selectOption({ index: 0 });`);
    } else if (el.tag === "button") {
      lines.push(`    await expect(ui.${el.propName}).toBeEnabled();`);
    }
  }

  const submitBtn = elements.find(
    (e) => e.tag === "button" && (e.inputType === "submit" || /submit|complete|save|confirm/i.test(e.name))
  );
  if (submitBtn) {
    lines.push(`    await ui.${submitBtn.propName}.click();`);
  }

  lines.push(`  });`);
  lines.push(`});`);
  lines.push(``);

  return lines.join("\n");
}

function main(): void {
  const { input, out, pageName } = parseArgs(process.argv.slice(2));
  if (!input) {
    console.error("Usage: node scripts/playwright_spec_generator.ts --input <html-or-jsx-file> [--out <spec.ts>] [--name <PageName>]");
    process.exit(1);
  }

  const resolvedInput = path.resolve(input);
  if (!fs.existsSync(resolvedInput)) {
    console.error(`Error: Input file not found: ${resolvedInput}`);
    process.exit(1);
  }

  const content = fs.readFileSync(resolvedInput, "utf8");
  const baseName = path.basename(resolvedInput, path.extname(resolvedInput));
  const resolvedPageName = pageName || toPascalCase(baseName);
  const elements = extractElements(content);
  const output = generateSpec(resolvedPageName, elements);

  if (out) {
    const resolvedOut = path.resolve(out);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, output, "utf8");
    console.log(`Generated ${elements.length} Role-First locators -> ${resolvedOut}`);
  } else {
    process.stdout.write(output);
  }
}

main();
