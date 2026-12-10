# Build the site and publish build/site to Cloudflare Pages (free static hosting).
# One-time setup: run `npx wrangler login` (opens a browser; you sign in yourself).
# Usage: .\deploy.ps1            -> production (https://first-hours-checklist.pages.dev)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

python src/build_site.py
if ($LASTEXITCODE -ne 0) { throw "Build blocked. Nothing was deployed." }

npx wrangler pages deploy build/site --project-name=first-hours-checklist --branch=main
if ($LASTEXITCODE -ne 0) { throw "Deploy failed." }
