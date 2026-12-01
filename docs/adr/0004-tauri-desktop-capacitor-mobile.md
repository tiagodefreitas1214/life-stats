# 0004. Tauri for desktop, Capacitor for mobile

- **Status:** Accepted (target, not built yet)
- **Date:** 2026-12-01

## Context

Today Life Stats runs as a local Python server opened in the browser, or in an Edge app window through a Windows
shortcut (`make-shortcut.ps1`). Users need Python installed, and there is no phone app.

The goal is real apps: on desktop, one install with no Python and no terminal; on mobile, an app on the phone,
used every evening, that works offline. Both should share the one React UI (0003).

Options considered:
- **Electron** for desktop: mature, but it ships a whole Chromium, so apps are large and use a lot of memory.
- **Tauri** for desktop: uses the system webview, so apps are small and light. Its core is Rust, which is
  needed only for native glue. Tauri 2 also targets mobile, but its mobile support is younger.
- **React Native** for mobile: native UI, but a second UI to build and keep in step with the web one.
- **Capacitor** for mobile: wraps the same web UI in a native app, with a mature plugin set and support from
  PowerSync (0002).

## Decision

- **Desktop: Tauri.** Windows first, then Linux and macOS.
- **Mobile: Capacitor.** Android first, then iOS.
- Both wrap the same React + TypeScript UI, and use the same Repository interface (0002).

## Consequences

- One UI codebase for every platform. Desktop apps stay small.
- Two shells to set up, build and keep up to date, each with its own toolchain:
  - Tauri needs Rust and, on Windows, the MSVC build tools.
  - Android needs the Android SDK; iOS needs a Mac with Xcode.
- The system webview differs by platform (WebView2 on Windows, WebKit on macOS and iOS, WebKitGTK on Linux), so
  the UI has to be tested on each. CSS and fonts may render slightly differently.
- Store releases (signing, review) come with mobile. Signing keys are secrets and never enter the repo (0006).
- The Python server and `make-shortcut.ps1` stay until the desktop app replaces them.
