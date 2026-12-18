<#
.SYNOPSIS
    Runs Playwright Role-First E2E generation, selector fragility auditing, and locator healing.
.DESCRIPTION
    Cross-platform PowerShell wrapper for selector_fragility_auditor.py,
    playwright_spec_generator.ts (Node 26 ESM), and locator_healer.js.
.PARAMETER Action
    Action to run: audit, generate, heal, or demo.
.PARAMETER InputPath
    Path to the HTML/JSX/Vue file, E2E spec, or failure log.
.PARAMETER OutputPath
    Optional output path for generated Playwright TypeScript spec.
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet("audit", "generate", "heal", "demo")]
    [string]$Action = "demo",

    [Parameter(Position = 1)]
    [string]$InputPath = "",

    [Parameter(Position = 2)]
    [string]$OutputPath = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir

switch ($Action) {
    "audit" {
        if (-not $InputPath) { throw "InputPath is required for audit." }
        & python "$ScriptDir\selector_fragility_auditor.py" --input $InputPath
    }
    "generate" {
        if (-not $InputPath) { throw "InputPath is required for generate." }
        if ($OutputPath) {
            & node "$ScriptDir\playwright_spec_generator.ts" --input $InputPath --out $OutputPath
        } else {
            & node "$ScriptDir\playwright_spec_generator.ts" --input $InputPath
        }
    }
    "heal" {
        if (-not $InputPath) { throw "InputPath is required for heal." }
        & node "$ScriptDir\locator_healer.js" --input $InputPath
    }
    "demo" {
        & python "$ScriptDir\selector_fragility_auditor.py" --input "$RepoRoot\templates\sample-checkout-page.html"
        & python "$ScriptDir\selector_fragility_auditor.py" --input "$RepoRoot\templates\sample-brittle-test.txt"
        & node "$ScriptDir\locator_healer.js" --input "$RepoRoot\templates\sample-brittle-test.txt" --html "$RepoRoot\templates\sample-checkout-page.html"
    }
}
