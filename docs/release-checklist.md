# DJ Mentor Release Checklist

Use this checklist before every public release to ensure quality and safety.

## 1. Pre-build Validation

- [ ] All tests pass: `npm run test`
- [ ] Type checking passes: `npm run typecheck`
- [ ] Linting passes: `npm run lint`
- [ ] No high-severity `npm audit` findings
- [ ] Version bumped in `package.json`
- [ ] `CHANGELOG.md` updated with release notes

## 2. Build Release Artifacts

```bash
# macOS (arm64 + x64)
npm run dist:mac

# All platforms (requires platform-specific tooling or CI)
npm run dist
```

**Output directory:** `release/`

Expected artifacts:
- `DJ-Mentor-<version>-mac-arm64.dmg`
- `DJ-Mentor-<version>-mac-x64.dmg`
- `DJ-Mentor-<version>-mac-arm64.zip`
- `DJ-Mentor-<version>-mac-x64.zip`
- `DJ-Mentor-<version>-win-x64.exe`
- `DJ-Mentor-<version>-win-arm64.exe`
- `DJ-Mentor-<version>-linux-x86_64.AppImage`

## 3. Malware Scan

### ClamAV (local scan)

```bash
# Install if needed
sudo apt-get install -y clamav
sudo freshclam  # update virus definitions

# Scan all release artifacts
clamscan -r --bell release/
```

### VirusTotal (multi-engine scan)

Upload each artifact to [VirusTotal](https://www.virustotal.com/) for a comprehensive scan.

Or use the CLI:
```bash
# Install: https://github.com/VirusTotal/vt-cli
vt scan file release/DJ-Mentor-*.dmg
vt scan file release/DJ-Mentor-*.exe
```

### Static analysis

```bash
# Check for suspicious strings in binaries
strings release/*.dmg | grep -iE "(eval\(|exec\(|spawn\(|child_process|require\()" | head -30
strings release/*.exe | grep -iE "(eval\(|exec\(|spawn\(|child_process|require\()" | head -30
```

**Block release on any detection. Investigate false positives before proceeding.**

## 4. Generate Checksums

```bash
shasum -a 256 release/*.dmg release/*.exe release/*.zip release/*.AppImage > release/CHECKSUMS.txt
cat release/CHECKSUMS.txt
```

## 5. Prompt Injection Audit

Before release, verify:
- [ ] `autoExecute` is restricted to safe actions only (`sync_bpm`, `nudge_tempo`)
- [ ] `highlightElement` values are sanitized (alphanumeric + hyphens only)
- [ ] LLM response parsing validates all fields via `normalizeDecision()`
- [ ] No user-controlled strings are rendered with `dangerouslySetInnerHTML`

## 6. Publish

1. Create a GitHub Release with the version tag
2. Upload all artifacts from `release/`
3. Paste `CHECKSUMS.txt` content into the release description
4. Include VirusTotal scan links in the release notes

## 7. Post-Release

- [ ] Verify download links work on the Download page
- [ ] Test each installer on target platform (or ask a collaborator to)
- [ ] Monitor GitHub Issues for reports

---

**Automated helper:** Run `./scripts/release-scan.sh` to automate steps 2-4.
