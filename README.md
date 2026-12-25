# Color Awesome

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](https://opensource.org/licenses/MIT)

A fast, client-side web app for color conversion, image-based color extraction, and palette management. Built for designers and developers who work with colors every day.

**Deployment Target:** Cloudflare Workers (Static Assets)

## Screenshots

### Color Converter
![Color Converter Interface](screenshots/converter.png)
Convert colors between formats with real-time preview and one-click copy.

### Image Color Picker
![Image Color Picker](screenshots/image_picker.jpeg)
Extract dominant colors and pick precise pixels from uploaded images.

## Features

- **Color conversion**: HEX, RGB, HSL, HSV, CMYK, LAB with live preview
- **Image color picker**: Drag-and-drop, click-to-pick, dominant colors, palettes
- **Collection management**: Save from any swatch, name, tag, favorite, search (also by color word, e.g. "blue"), sort, reorder, undo deletes, and turn a selection into a palette
- **Shareable deep links**: `/convert?hex=...`, `/palette?name=...&colors=...`
- **Palette I/O formats**: Import/Export JSON, GPL, and CSS Variables
- **Keyboard-first UX**: Command palette and shortcuts for speed
- **Accessibility**: Contrast checks and WCAG-friendly UI
- **Privacy-friendly**: Data stored locally in your browser

## Tech Stack

- **Build**: Vite
- **Language**: Vanilla JavaScript (ES Modules)
- **Styling**: Tailwind CSS
- **Color utils**: chroma-js
- **Testing**: Vitest (unit/integration), Playwright (E2E)
- **Formatting/Linting**: Prettier, ESLint

## Quick Start

Prerequisites: Node.js 18+ and npm

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Production build

```bash
npm run build
npm run preview
```

### Run as Cloudflare Worker

```bash
npm run worker:dev
```

### Deploy to Cloudflare Worker

```bash
npm run worker:deploy
```

### SEO Landing Routes

- `/hex-to-rgb`
- `/contrast-checker`

### Tests

- Unit/Integration: `npm run test` or `npm run test:run`
- Coverage: `npm run test:coverage`
- E2E (Playwright): `npm run test:e2e` (ensure the dev server is running)
- Lint: `npm run lint` (`npm run lint:fix` applies safe fixes)
- Types: `npm run type-check` (checks the JavaScript sources through JSDoc)

GitHub Actions runs lint, type-check, unit/integration tests, the build and the browser tests (Chromium, Firefox, WebKit and two phone profiles) on every push (`.github/workflows/ci.yml`).

## Keyboard Shortcuts

See the full list in `USER_GUIDE.md` (Ctrl+/ in app shows a shortcuts help modal).

- **1 / 2 / 3**: Switch views (Converter / Image Picker / Collection)
- **Ctrl+K**: Command palette
- **Ctrl+C / Ctrl+S**: Copy / Save current color

## Documentation

- User Guide: `USER_GUIDE.md`
- API Docs: `API_DOCUMENTATION.md`
- Development Plan & Status: `DEVELOPMENT_PLAN.md`
- Deployment Guide: `DEPLOYMENT.md`

## Privacy

All collections are stored in your browser (`localStorage`). See the privacy policy at `public/privacy-policy.html`.

## Browser Support

Modern browsers on desktop and mobile (Chrome, Edge, Firefox, Safari).

## License

MIT. See the MIT text at `https://opensource.org/licenses/MIT`.
