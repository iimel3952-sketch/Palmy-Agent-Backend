#!/bin/sh
# Verify every folder from Ji's CPython-structure photo exists with content.
set -eu
cd "$(dirname "$0")/.."
missing=0
for d in .github Doc Grammar Include InternalDocs Lib Mac Misc Modules Objects Parser Platforms Programs Palmy Tools; do
  if [ -d "$d" ] && [ -n "$(find "$d" -type f | head -n 1)" ]; then echo "ok      $d"; else echo "MISSING $d"; missing=1; fi
done
for f in LICENSE README.md configure Makefile.in install.sh; do
  if [ -f "$f" ]; then echo "ok      $f"; else echo "MISSING $f"; missing=1; fi
done
exit $missing
