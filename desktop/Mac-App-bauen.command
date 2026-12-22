#!/bin/bash
set -eu
cd "$(dirname "$0")"
npm ci
npm test
npm run dist:mac -- --publish never
open dist
