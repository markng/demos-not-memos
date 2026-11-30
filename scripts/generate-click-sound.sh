#!/usr/bin/env bash
# Regenerates assets/sounds/click.mp3: an original, procedurally synthesised UI click.
# No samples or external services: a decaying 2.4 kHz tick, a 180 Hz body and a
# 4 ms noise transient, starting at t=0 so the sound lines up with the recorded click.
set -euo pipefail
cd "$(dirname "$0")/.."
ffmpeg -hide_banner -loglevel error -y \
  -f lavfi -i "aevalsrc='0.45*sin(2*PI*2400*t)*exp(-t*70)+0.35*sin(2*PI*180*t)*exp(-t*45)+0.25*(2*random(0)-1)*exp(-t*900)':s=44100:d=0.12" \
  -af "afade=t=out:st=0.09:d=0.03,alimiter=limit=0.7:level=disabled" \
  -ac 1 -c:a libmp3lame -b:a 128k -fflags +bitexact -flags:a +bitexact -map_metadata -1 \
  assets/sounds/click.mp3
