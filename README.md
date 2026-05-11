# Google Docs Typer Extension

This folder contains a Chrome extension version of the original Java-based Google Docs typer.

It keeps the same core behavior:

- Human-like typing bursts between a minimum and maximum WPM
- Optional typo-and-correction noise
- Random jitter so the typing cadence does not feel robotic
- Sentence pauses and longer "thinking" pauses
- Direct typing into an active Google Doc

## What changed

Instead of launching Chrome through Selenium, this extension blends into Google Docs with a small in-page `Typer` control.

The UI lets you:

- Paste text directly into a panel inside Docs
- Load a local text file
- Adjust the same typing options as the desktop app
- Start and stop a typing run without leaving the document

## Important note

Google Docs does not expose a friendly public API for "type into the live editor like a person." To preserve the original behavior, this extension uses Chrome's debugger-backed input bridge while it is actively typing.

That means Chrome will briefly show its standard debugger banner while a typing run is active. The extension detaches as soon as the run finishes or you stop it.

## Install

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked**
4. Select this folder:

   `/Users/sk2245/Documents/Google_docs_typer`

## Use

1. Open a Google Doc in Chrome
2. Click the floating `Typer` pill
3. Paste text or load a `.txt` / `.md` file
4. Place your insertion point where you want typing to begin
5. Click **Start typing**
6. During the short countdown, click the document again if you want to reposition the cursor

## Files

- `manifest.json` - extension manifest
- `background.js` - Chrome debugger input bridge
- `content.js` - in-page UI and human-like typing engine
- `content.css` - Google Docs-styled panel
