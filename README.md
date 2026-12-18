# Playwright Self-Healing E2E Generator (`playwright-self-healing-e2e-gen`)

> **Bilingual EN/VI Toolkit:** Generate Role-First Playwright TypeScript E2E specs & Page Objects, audit brittle selectors (0-100 resilience score), and heal broken locators from failure logs.
>
> **Bộ công cụ song ngữ Anh/Việt:** Sinh spec Playwright TypeScript chuẩn Role-First & Page Object, kiểm tra và chấm điểm selector dễ vỡ (thang 0-100), và phục hồi locator hỏng từ log lỗi.

## Key Capabilities / Tính năng chính

- **Selector Fragility Auditor (`scripts/selector_fragility_auditor.py`)**
  - Built with Python 3.12 standard library only (zero third-party dependencies).
  - Audits HTML, JSX, TSX, Vue templates, and E2E test files for `nth-child`, deep CSS combinator chains, Tailwind utility class selectors, XPath expressions, and interactive elements missing `aria-label` or `data-testid`.
  - Computes a deterministic **Resilience Score (0-100)** with optional `--min-score` CI gate and `--json` output.

- **Role-First Playwright Spec & Page Object Generator (`scripts/playwright_spec_generator.ts`)**
  - Compatible with Node.js 26 native ESM TypeScript type-stripping (zero build step required).
  - Parses `<form>`, `<label>`, `<input>`, `<select>`, `<textarea>`, `<button>`, and `<a>` elements into a typed Page Object class and Playwright spec prioritizing `getByRole`, `getByLabel`, `getByTestId`, and `getByPlaceholder`.

- **Self-Healing Locator Advisor (`scripts/locator_healer.js`)**
  - Analyzes Playwright timeout/strict-mode failure logs or brittle test files.
  - Diagnoses why each selector failed and recommends Role-First replacements, with optional `--html` cross-referencing.

- **Cross-Platform Runners**
  - `scripts/run_e2e_gen.sh` (Bash / Git Bash / Linux / macOS)
  - `scripts/Invoke-PlaywrightGen.ps1` (Windows PowerShell)

## Quick Start / Bắt đầu nhanh

### 1. Audit HTML & Brittle Tests / Kiểm tra HTML và Test dễ vỡ

```bash
python scripts/selector_fragility_auditor.py --input templates/sample-checkout-page.html
python scripts/selector_fragility_auditor.py --input templates/sample-brittle-test.txt
```

### 2. Generate Playwright TypeScript Spec / Sinh Spec Playwright TypeScript

```bash
node scripts/playwright_spec_generator.ts --input templates/sample-checkout-page.html
```

### 3. Heal Broken Selectors / Phục hồi Locator hỏng

```bash
node scripts/locator_healer.js --input templates/sample-brittle-test.txt --html templates/sample-checkout-page.html
```

### 4. Run Full Demo / Chạy Demo đầy đủ

```powershell
.\scripts\Invoke-PlaywrightGen.ps1 -Action demo
```

```bash
./scripts/run_e2e_gen.sh demo
```

## Repository Layout / Cấu trúc thư mục

- `scripts/selector_fragility_auditor.py` - Python 3.12 stdlib fragility auditor & 0-100 scorer.
- `scripts/playwright_spec_generator.ts` - Node 26 ESM TypeScript Role-First spec & Page Object generator.
- `scripts/locator_healer.js` - Node.js CLI for healing broken selectors from failure logs.
- `scripts/run_e2e_gen.sh` & `scripts/Invoke-PlaywrightGen.ps1` - Bash and PowerShell wrappers.
- `references/resilient-locator-hierarchy.md` - Role-First locator priority guide.
- `references/low-token-e2e-debugging.md` - Low-token E2E triage workflow.
- `templates/sample-checkout-page.html` & `templates/sample-brittle-test.txt` - Sample inputs for auditing, generation, and healing.
- `SKILL.md` & `skills/playwright-self-healing-e2e-gen/SKILL.md` - Agent skill definition.

## License

MIT License - Copyright (c) 2026 VBC. See [LICENSE](LICENSE).
