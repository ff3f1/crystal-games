#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
javac -d "$tmp" app/src/main/java/ru/crystalgames/arsenal/AdCadence.java tests/AdCadenceTest.java
java -cp "$tmp" ru.crystalgames.arsenal.AdCadenceTest
