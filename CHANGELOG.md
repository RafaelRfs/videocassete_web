# Changelog

## 2.1.0 — 2026-11-05

Techniques from the Android app (Stream Downloader Android) brought to the extension.

- **Capture from the player (MSE):** keeps the bytes the page's player receives (YouTube, Instagram, Facebook), orders the fragments, drops repeats and ads, and merges with ffmpeg without re-encoding. Follows the playing source in feeds and after a mid-roll ad.
- **Ads:**
  - per-site AdBlock button (`declarativeNetRequest`);
  - main video vs ad scoring in the stream list (ad servers, VAST, short next to long);
  - SSAI removal in HLS (CUE-OUT/CUE-IN, SCTE-35 DATERANGE, interstitials, ad-server blocks);
  - main period only in multi-period DASH.
- **After it's done:** 360p/240p (short side) and HEVC, with GPU encoders when available and the original kept if the result is bigger.
- **Fixes:** Instagram/Facebook `bytestart`/`byteend` pieces are no longer listed as files; recording checks ads only in the video's own player, waits at most 3 min for an ad and stops when a looping reel restarts.
- Optional "ask the player for H.264/AAC only" and "keep embedded ads" settings.

## 2.0.0 — 2026-10-27

First public release.

- Windows, macOS and Linux. Data folder, tool lookup, "open folder", process tree kill and TLS certificates per system.
- Chrome, Edge, Brave, Opera, Vivaldi, Chromium and Firefox from the same extension code.
- Interface and helper messages in English and Portuguese, following the browser language.
- One-step installer (`install.cmd` / `install.sh` / `install.command`):
  - installs Python, ffmpeg, yt-dlp and Deno when missing;
  - copies the program to a fixed folder;
  - registers the helper with every browser;
  - runs a self-test.
- Firefox: asks for site access when it is missing.
- Automated tests with real HLS, HLS AES-128 and DASH downloads against a local server, resume, the full extension → helper → worker flow and locale completeness. CI on Windows, macOS and Linux.

### Validated

| Where | What |
|---|---|
| Windows 11, Python 3.13 | installer, test suite, Chrome/Edge/Firefox/Opera registration |
| CI (GitHub Actions) | Python unit tests on windows/macos/ubuntu (3.13, plus 3.9 on ubuntu) and JavaScript unit tests (Node 22) |
| Not yet validated by hand | browsers on macOS and Linux |
