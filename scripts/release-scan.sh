#!/usr/bin/env bash
set -euo pipefail

# DJ Mentor Release Build & Scan Script
# Usage: ./scripts/release-scan.sh [--mac-only]

RELEASE_DIR="release"
CHECKSUMS_FILE="$RELEASE_DIR/CHECKSUMS.txt"

echo "=== DJ Mentor Release Build & Scan ==="
echo ""

# Step 1: Run tests
echo "[1/5] Running tests..."
npm run test || { echo "FAIL: Tests did not pass. Aborting release."; exit 1; }

# Step 2: Typecheck
echo "[2/5] Running typecheck..."
npm run typecheck || { echo "FAIL: Typecheck did not pass. Aborting release."; exit 1; }

# Step 3: Build
echo "[3/5] Building release artifacts..."
if [ "${1:-}" = "--mac-only" ]; then
  npm run dist:mac
else
  npm run dist
fi

# Step 4: Scan with ClamAV (if available)
echo "[4/5] Scanning for malware..."
if command -v clamscan &> /dev/null; then
  clamscan -r --bell "$RELEASE_DIR/" || { echo "WARNING: ClamAV detected issues!"; }
else
  echo "  ClamAV not installed. Skipping local scan."
  echo "  Install with: sudo apt-get install -y clamav && sudo freshclam"
fi

# Step 5: Generate checksums
echo "[5/5] Generating SHA-256 checksums..."
if ls "$RELEASE_DIR"/*.dmg "$RELEASE_DIR"/*.exe "$RELEASE_DIR"/*.zip "$RELEASE_DIR"/*.AppImage 2>/dev/null | head -1 > /dev/null; then
  shasum -a 256 "$RELEASE_DIR"/*.dmg "$RELEASE_DIR"/*.exe "$RELEASE_DIR"/*.zip "$RELEASE_DIR"/*.AppImage 2>/dev/null > "$CHECKSUMS_FILE" || true
  echo ""
  echo "=== Checksums ==="
  cat "$CHECKSUMS_FILE"
else
  echo "  No release artifacts found in $RELEASE_DIR/"
fi

echo ""
echo "=== Done ==="
echo ""
echo "Next steps:"
echo "  1. Upload artifacts to https://www.virustotal.com/ for multi-engine scan"
echo "  2. Review scan results before publishing"
echo "  3. Create GitHub Release and upload artifacts + CHECKSUMS.txt"
