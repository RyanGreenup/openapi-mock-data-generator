# OpenAPI Mock Data

## Overview

A Library and CLI for generating Mock data against an OpenAPI spec using
faker-js.

This was adapted from [Bruno] [^@6c62a31] and fills the gap of a simple way to
generate mock data from a spec.

[^@6c62a31]:
    GitHub - usebruno/bruno: Opensource IDE For Exploring and Testing API’s
    (lightweight alternative to Postman/Insomnia). (n.d.). GitHub. Retrieved
    December 5, 2026, from https://github.com/usebruno/bruno

[Bruno]: https://github.com/usebruno/bruno

## Usage

```sh
# Get a spec
curl 'https://raw.githubusercontent.com/github/rest-api-description/refs/heads/main/descriptions/ghes-3.21/ghes-3.21.2022-11-28.json' >/tmp/github.openapi.json

# Build the CLI
pnpm install
turbo run --filter @ryangreenup/openapi-mock-data-cli build

# Build the Mock Data
node apps/openapi-mock-data/cli/dist/index.mjs generate /tmp/github.openapi.json -o /tmp/github-mock-data.json

# Count the length of the mock data
wc -l </tmp/github-mock-data.json
```
