#!/usr/bin/env bash
# Install only missing tools via Ubuntu's signed package repositories.
set -euo pipefail
packages=()
if ! command -v espeak-ng >/dev/null && ! command -v espeak >/dev/null; then packages+=(espeak-ng); fi
if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then packages+=(ffmpeg); fi
if (( ${#packages[@]} )); then
  installed=false
  for attempt in 1 2; do
    if sudo apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=10 -o Acquire::https::Timeout=10 update -qq &&
       sudo apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=10 -o Acquire::https::Timeout=10 install -y --no-install-recommends "${packages[@]}"; then
      installed=true
      break
    fi
    if (( attempt == 1 )); then sleep 3; fi
  done
  if [[ "$installed" != true ]]; then echo "Audio dependency installation failed" >&2; exit 1; fi
fi
if ! command -v espeak-ng >/dev/null && ! command -v espeak >/dev/null; then echo "Missing speech synthesizer" >&2; exit 1; fi
command -v ffmpeg >/dev/null
command -v ffprobe >/dev/null
