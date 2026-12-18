#!/usr/bin/env python3
"""
Selector Fragility Auditor (Python 3.12 stdlib)
Audits HTML/JSX/Vue templates and E2E test files for brittle selectors and
missing accessibility/test attributes, scoring resilience from 0 to 100.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Iterable


TAILWIND_UTILITY_RE = re.compile(
    r"(?:^|[\s.])(?:hover:|focus:|sm:|md:|lg:|xl:)?(?:bg|text|border|px|py|pt|pb|pl|pr|mx|my|mt|mb|ml|mr|p|m|w|h|flex|grid|rounded|shadow|items|justify|gap)-[\w\[\]/-]+"
)
NTH_SELECTOR_RE = re.compile(r":nth-(?:child|of-type)\(\d+\)|:(?:first|last)-child")
LOCATOR_CALL_RE = re.compile(
    r"""(?:page\.locator|locator|\$\$?)\(\s*(['"`])(.*?)\1\s*\)""",
    re.DOTALL,
)
XPATH_RE = re.compile(r"^//|^\(//|\.\./")


@dataclass
class Finding:
    file: str
    line: int
    severity: str  # "high" | "medium" | "low"
    category: str
    target: str
    message: str
    suggestion: str


class MarkupAuditParser(HTMLParser):
    """Lightweight HTML/JSX/Vue parser to inspect interactive elements."""

    INTERACTIVE_TAGS = {"button", "a", "input", "select", "textarea"}

    def __init__(self, file_path: str) -> None:
        super().__init__(convert_charrefs=True)
        self.file_path = file_path
        self.findings: list[Finding] = []
        self.label_for_ids: set[str] = set()
        self.in_label = False
        self.current_element: dict[str, object] | None = None
        self.elements: list[dict[str, object]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_lower = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        line, _ = self.getpos()

        if tag_lower == "label":
            self.in_label = True
            if attr_map.get("for"):
                self.label_for_ids.add(attr_map["for"])
            return

        if tag_lower in self.INTERACTIVE_TAGS:
            elem = {
                "tag": tag_lower,
                "attrs": attr_map,
                "line": line,
                "wrapped_by_label": self.in_label,
                "text": "",
            }
            self.elements.append(elem)
            if tag_lower in {"button", "a"}:
                self.current_element = elem

    def handle_endtag(self, tag: str) -> None:
        tag_lower = tag.lower()
        if tag_lower == "label":
            self.in_label = False
        elif self.current_element and self.current_element["tag"] == tag_lower:
            self.current_element = None

    def handle_data(self, data: str) -> None:
        if self.current_element is not None:
            self.current_element["text"] = str(self.current_element["text"]) + data.strip()

    def finalize(self) -> list[Finding]:
        for elem in self.elements:
            tag = str(elem["tag"])
            attrs = elem["attrs"]
            assert isinstance(attrs, dict)
            line = int(elem["line"])  # type: ignore[arg-type]
            wrapped = bool(elem["wrapped_by_label"])
            text = str(elem["text"]).strip()

            elem_id = attrs.get("id", "")
            input_type = attrs.get("type", "").lower()
            if tag == "input" and input_type == "hidden":
                continue

            has_aria = bool(attrs.get("aria-label") or attrs.get("aria-labelledby"))
            has_testid = bool(attrs.get("data-testid") or attrs.get("data-test"))
            has_label_for = bool(elem_id and elem_id in self.label_for_ids)
            has_placeholder = bool(attrs.get("placeholder"))
            has_accessible_name = (
                has_aria
                or has_label_for
                or wrapped
                or (tag in {"button", "a"} and bool(text))
                or (tag == "input" and input_type in {"submit", "button", "reset"} and bool(attrs.get("value")))
            )

            if not has_accessible_name:
                hint = (
                    "Add <label for='...'> or aria-label"
                    if tag in {"input", "select", "textarea"}
                    else "Add visible text or aria-label"
                )
                if has_placeholder:
                    hint += " (currently relies only on placeholder)"
                self.findings.append(
                    Finding(
                        file=self.file_path,
                        line=line,
                        severity="high",
                        category="missing-accessible-name",
                        target=f"<{tag}>",
                        message=f"Interactive <{tag}> has no accessible name for getByRole/getByLabel.",
                        suggestion=hint,
                    )
                )

            if not has_testid:
                self.findings.append(
                    Finding(
                        file=self.file_path,
                        line=line,
                        severity="low",
                        category="missing-testid",
                        target=f"<{tag}>",
                        message=f"Interactive <{tag}> is missing data-testid fallback.",
                        suggestion=f"Add data-testid='{tag}-...' for localization-safe targeting.",
                    )
                )

            class_val = attrs.get("class") or attrs.get("classname") or ""
            tw_matches = TAILWIND_UTILITY_RE.findall(class_val)
            if len(tw_matches) >= 3 and not (has_testid or has_aria):
                self.findings.append(
                    Finding(
                        file=self.file_path,
                        line=line,
                        severity="medium",
                        category="tailwind-fragility",
                        target=f"<{tag} class='...'>",
                        message="Element uses utility-heavy classes without aria-label or data-testid.",
                        suggestion="Avoid targeting utility classes in tests; add data-testid or semantic label.",
                    )
                )

        return self.findings


def audit_test_text(file_path: str, content: str) -> list[Finding]:
    """Audit E2E test code or selector logs for brittle selector patterns."""
    findings: list[Finding] = []
    lines = content.splitlines()

    for idx, line in enumerate(lines, start=1):
        for match in LOCATOR_CALL_RE.finditer(line):
            selector = match.group(2).strip()
            if not selector:
                continue

            if NTH_SELECTOR_RE.search(selector):
                findings.append(
                    Finding(
                        file=file_path,
                        line=idx,
                        severity="high",
                        category="nth-child-selector",
                        target=selector,
                        message="Positional CSS selector (:nth-child / :first-child) breaks on DOM reordering.",
                        suggestion="Replace with page.getByRole(...) or page.getByLabel(...).",
                    )
                )

            if XPATH_RE.search(selector):
                findings.append(
                    Finding(
                        file=file_path,
                        line=idx,
                        severity="high",
                        category="brittle-xpath",
                        target=selector,
                        message="XPath selector is tightly coupled to DOM structure.",
                        suggestion="Replace with semantic Playwright Role-First locators.",
                    )
                )

            combinator_depth = selector.count(">")
            space_depth = len([part for part in selector.split() if part not in {">", "+", "~"}])
            if combinator_depth >= 2 or space_depth >= 4:
                findings.append(
                    Finding(
                        file=file_path,
                        line=idx,
                        severity="medium",
                        category="deep-css-chain",
                        target=selector,
                        message="Deep CSS descendant/child chain breaks when wrapper elements change.",
                        suggestion="Use a single Role-First locator or data-testid.",
                    )
                )

            tw_hits = TAILWIND_UTILITY_RE.findall(selector)
            if len(tw_hits) >= 2:
                findings.append(
                    Finding(
                        file=file_path,
                        line=idx,
                        severity="high",
                        category="dynamic-tailwind-selector",
                        target=selector,
                        message="Selector targets Tailwind utility classes that change during styling updates.",
                        suggestion="Target accessible role/name via getByRole() or add data-testid.",
                    )
                )

    return findings


def compute_score(findings: Iterable[Finding]) -> int:
    weights = {"high": 15, "medium": 8, "low": 4}
    penalty = sum(weights.get(f.severity, 5) for f in findings)
    return max(0, 100 - penalty)


def audit_file(path: Path) -> dict[str, object]:
    content = path.read_text(encoding="utf-8", errors="replace")
    suffix = path.suffix.lower()

    if suffix in {".html", ".htm", ".jsx", ".tsx", ".vue"}:
        parser = MarkupAuditParser(str(path))
        parser.feed(content)
        parser.close()
        findings = parser.finalize()
        mode = "markup"
    else:
        findings = audit_test_text(str(path), content)
        mode = "test-suite"

    score = compute_score(findings)
    return {
        "file": str(path),
        "mode": mode,
        "resilience_score": score,
        "total_findings": len(findings),
        "findings": [asdict(f) for f in findings],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Audit HTML/JSX/Vue templates and E2E tests for selector fragility."
    )
    parser.add_argument("input_pos", nargs="?", help="Input file path to audit")
    parser.add_argument("-i", "--input", dest="input_opt", help="Input file path to audit")
    parser.add_argument("--json", action="store_true", help="Emit JSON report")
    parser.add_argument(
        "--min-score",
        type=int,
        default=0,
        help="Fail with exit code 2 if resilience score is below this threshold",
    )
    args = parser.parse_args(argv)

    target = args.input_opt or args.input_pos
    if not target:
        parser.error("Provide an input file path via positional argument or --input.")

    path = Path(target)
    if not path.is_file():
        print(f"Error: File not found: {path}", file=sys.stderr)
        return 1

    report = audit_file(path)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(f"=== Selector Fragility Audit: {report['file']} ===")
        print(f"Mode: {report['mode']} | Resilience Score: {report['resilience_score']}/100")
        print(f"Findings: {report['total_findings']}")
        for item in report["findings"]:  # type: ignore[attr-defined]
            print(
                f"  [{item['severity'].upper()}] L{item['line']} {item['category']}: "
                f"{item['target']} -> {item['suggestion']}"
            )

    if int(report["resilience_score"]) < args.min_score:  # type: ignore[arg-type]
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
