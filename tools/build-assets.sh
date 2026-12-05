#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p references
if [[ ! -d references/toeic-trainer/data/sets ]]; then
  git clone --depth 1 https://github.com/hairi0226/toeic-trainer references/toeic-trainer
fi
if [[ ! -f references/full.zip ]]; then
  curl -fL --retry 3 https://github.com/shinerio/toeic-go/releases/download/v0.3.0/resources-full.zip -o references/full.zip.tmp
  mv references/full.zip.tmp references/full.zip
fi
python3 -m venv .venv
.venv/bin/python -m pip install Pillow
.venv/bin/python tools/import_bank.py
