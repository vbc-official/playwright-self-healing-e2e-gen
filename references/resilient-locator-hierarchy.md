# Resilient Locator Hierarchy / Hệ thống phân cấp Locator bền vững

## Overview / Tổng quan

Playwright tests remain stable across UI refactors when locators mirror how users and assistive technologies perceive the page rather than how CSS or DOM wrappers are structured.

Các bài kiểm thử Playwright sẽ ổn định trước những thay đổi giao diện khi locator phản ánh cách người dùng và công nghệ hỗ trợ nhận diện trang web thay vì phụ thuộc vào cấu trúc CSS hay DOM lồng nhau.

## Priority Order / Thứ tự ưu tiên

1. **`page.getByRole(role, { name })`** (Highest resilience / Độ bền vững cao nhất)
   - Targets semantic ARIA roles (`button`, `textbox`, `link`, `checkbox`, `combobox`, `heading`).
   - Enforces accessibility compliance automatically: if an interactive element has no accessible name, tests surface the gap early.
2. **`page.getByLabel(text)`**
   - Best for form controls (`<input>`, `<select>`, `<textarea>`) wired via `<label for="...">` or `aria-labelledby`.
3. **`page.getByPlaceholder(text)`**
   - Useful fallback for search bars or inputs without visible `<label>` tags, though less durable than `getByLabel`.
4. **`page.getByText(text)`**
   - Ideal for non-interactive assertions (`expect(page.getByText('Order Confirmed')).toBeVisible()`).
5. **`page.getByTestId(id)`**
   - Explicit contract (`data-testid="..."`) between frontend and QA when visible text is dynamic, localized, or ambiguous.
6. **CSS / XPath (`page.locator(...)`)** (Last resort / Giải pháp cuối cùng)
   - Avoid `nth-child`, deep descendant chains (`div > div > form > input`), and utility classes (`bg-indigo-600`, `px-4`).

## Anti-Patterns to Eliminate / Các Anti-Pattern cần loại bỏ

| Anti-Pattern | Why It Breaks / Lý do dễ vỡ | Role-First Replacement / Thay thế chuẩn Role-First |
| --- | --- | --- |
| `div > div:nth-child(2) > input` | Breaks on any wrapper `<div>` insertion or reorder | `page.getByLabel('Email Address')` |
| `button.bg-indigo-600.px-4.py-2` | Breaks whenever Tailwind classes or theme tokens change | `page.getByRole('button', { name: 'Complete Order' })` |
| `//div[@id='app']/form/button[1]` | Tightly coupled to XPath DOM hierarchy | `page.getByRole('button', { name: 'Submit' })` |
| `.btn-primary` | Ambiguous when multiple primary buttons appear | `page.getByTestId('submit-order-btn')` |
