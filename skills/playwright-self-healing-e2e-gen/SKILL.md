---
name: playwright-self-healing-e2e-gen
description: Generate Role-First Playwright TypeScript E2E specs & Page Objects, audit brittle selectors (0-100 score), and heal broken locators from failure logs. | Sinh spec Playwright TypeScript chuẩn Role-First & Page Object, chấm điểm selector dễ vỡ (0-100) và phục hồi locator hỏng từ log lỗi.
---

# Playwright Self-Healing E2E Generator

> **Language Rule / Quy tắc ngôn ngữ:** Respond in the same language as the user's request (English or Vietnamese). Keep Playwright API names (`getByRole`, `getByLabel`, `getByTestId`), TypeScript types, and CLI commands in English.

## Overview / Tổng quan

This skill provides a deterministic, zero-dependency toolchain for building resilient Playwright E2E test suites and eliminating flaky CSS/XPath selectors:

1. **Audit Selector Fragility** (`scripts/selector_fragility_auditor.py`): Scans HTML/JSX/Vue templates and E2E test files for `nth-child`, deep CSS chains, Tailwind utility class selectors, XPath, and interactive elements missing `aria-label` or `data-testid`. Outputs a 0-100 resilience score.
2. **Generate Role-First Specs & Page Objects** (`scripts/playwright_spec_generator.ts`): Extracts forms, inputs, selects, textareas, buttons, and links from HTML/JSX and generates a Playwright TypeScript Page Object + spec using `getByRole`, `getByLabel`, `getByTestId`, and `getByPlaceholder`.
3. **Heal Broken Locators** (`scripts/locator_healer.js`): Parses Playwright test failure logs or brittle test files and recommends ranked Role-First replacements, optionally cross-referencing target HTML.

## Workflow / Quy trình thực hiện

### Step 1: Audit Markup or Existing Tests
Run the Python 3.12 stdlib auditor before writing or refactoring tests:

```bash
python scripts/selector_fragility_auditor.py --input templates/sample-checkout-page.html
python scripts/selector_fragility_auditor.py --input templates/sample-brittle-test.txt --json
```

### Step 2: Generate Role-First Playwright TypeScript Spec
Use Node 26 native TypeScript execution (ESM type-stripping compatible):

```bash
node scripts/playwright_spec_generator.ts --input templates/sample-checkout-page.html --out tests/checkout.spec.ts
```

### Step 3: Heal Failing Selectors from CI Logs
Pass the failing test or Playwright timeout log to the healer:

```bash
node scripts/locator_healer.js --input templates/sample-brittle-test.txt --html templates/sample-checkout-page.html
```

## References / Tài liệu tham khảo

- [Resilient Locator Hierarchy](references/resilient-locator-hierarchy.md) - Priority order from `getByRole` down to `data-testid` and anti-pattern replacements.
- [Low-Token E2E Debugging](references/low-token-e2e-debugging.md) - How to triage E2E failures locally without dumping full HTML/traces into LLM context.
