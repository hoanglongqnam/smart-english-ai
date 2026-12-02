#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if command -v espeak-ng >/dev/null; then voice=espeak-ng; else voice=espeak; fi
command -v "$voice" >/dev/null
command -v ffmpeg >/dev/null
command -v ffprobe >/dev/null
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
transcript=$(node --input-type=module -e "import {transcript} from './src/modules/studios/listening-practice.mjs'; process.stdout.write(transcript)")
"$voice" -v en-us -s 145 -w "$tmp/meeting.wav" "$transcript"
ffmpeg -nostdin -v error -y -i "$tmp/meeting.wav" -c:a libopus -b:a 32k "$tmp/meeting.ogg"
ffmpeg -nostdin -v error -xerror -i "$tmp/meeting.ogg" -f null -
duration=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$tmp/meeting.ogg")
awk -v d="$duration" 'BEGIN {exit !(d>=2 && d<=15)}'
mkdir -p public/listening-lab bootstrap-output/listening-lab
cp "$tmp/meeting.ogg" public/listening-lab/meeting.ogg
sha256sum public/listening-lab/meeting.ogg | cut -d ' ' -f1 > bootstrap-output/listening-lab/meeting.sha256
printf 'Listening fixture: decoded successfully, %s seconds, SHA-256 %s\n' "$duration" "$(cat bootstrap-output/listening-lab/meeting.sha256)"

transcript=$(node --input-type=module -e "import {missionTranscript} from './src/modules/studios/listening-mission-fixture.mjs'; process.stdout.write(missionTranscript)")
"$voice" -v en-us -s 145 -w "$tmp/school-bus.wav" "$transcript"
ffmpeg -nostdin -v error -y -i "$tmp/school-bus.wav" -c:a libopus -b:a 32k "$tmp/school-bus.ogg"
ffmpeg -nostdin -v error -xerror -i "$tmp/school-bus.ogg" -f null -
duration=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$tmp/school-bus.ogg")
awk -v d="$duration" 'BEGIN {exit !(d>=2 && d<=15)}'
cp "$tmp/school-bus.ogg" public/listening-lab/school-bus.ogg
printf 'Listening mission fixture: decoded successfully, %s seconds\n' "$duration"

mkdir -p public/speaking-lab
for task in shadowing roleplay; do
 transcript=$(node --input-type=module -e "import {speakingTasks} from './src/modules/studios/speaking-practice.mjs'; process.stdout.write(speakingTasks.find(t=>t.id===process.argv[1]).model)" "$task")
 "$voice" -v en-us -s 145 -w "$tmp/$task.wav" "$transcript"
 ffmpeg -nostdin -v error -y -i "$tmp/$task.wav" -c:a libopus -b:a 32k "$tmp/$task.ogg"
 ffmpeg -nostdin -v error -xerror -i "$tmp/$task.ogg" -f null -
 duration=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$tmp/$task.ogg")
 awk -v d="$duration" 'BEGIN {exit !(d>=1 && d<=15)}'
 cp "$tmp/$task.ogg" "public/speaking-lab/$task.ogg"
done
