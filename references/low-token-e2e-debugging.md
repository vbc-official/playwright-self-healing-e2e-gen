# Low-Token E2E Debugging / Gỡ lỗi E2E tiết kiệm Token

## Why Low-Token Workflows Matter / Tại sao cần quy trình tiết kiệm Token

Feeding entire HTML documents or multi-megabyte Playwright trace logs into an LLM wastes context window and increases hallucination risk. Instead, extract only interactive landmarks, failing locator call logs, and minimal DOM context.

Đưa toàn bộ file HTML hoặc log Playwright dung lượng lớn vào LLM gây lãng phí ngữ cảnh và tăng nguy cơ suy diễn sai. Thay vào đó, chỉ trích xuất các phần tử tương tác, dòng lỗi locator và ngữ cảnh DOM tối thiểu.

## 3-Step Triage Pipeline / Quy trình xử lý 3 bước

1. **Audit Before Running (`selector_fragility_auditor.py`)**
   - Scan HTML/JSX/Vue templates and `.spec.ts` files locally in milliseconds using Python 3.12 stdlib.
   - Fix missing `aria-label` or `data-testid` attributes and replace `nth-child` / utility-class selectors before CI runs.
2. **Generate Role-First Page Objects (`playwright_spec_generator.ts`)**
   - Parse only `<form>`, `<input>`, `<button>`, `<select>`, `<textarea>`, and `<a>` elements into a clean Page Object Model + Playwright spec.
   - Keep generated locators deterministic and free of layout noise.
3. **Heal From Failure Logs (`locator_healer.js`)**
   - Pipe failing Playwright error output into `locator_healer.js` to map broken CSS/XPath selectors to ranked `getByRole`, `getByLabel`, or `getByTestId` candidates.
   - Optionally pass `--html <file>` so the healer cross-references actual DOM attributes in the target page.
