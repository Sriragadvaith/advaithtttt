# ADVAITH — The Evolution

A single-page React and TypeScript portfolio built around Advaith’s 14-second transformation film. Scroll through The Evolution to scrub the footage in either direction, or use the player's controls for continuous playback and optional sound.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open [the local site](http://127.0.0.1:5173/).

## Edit the portfolio

Update the introduction and contact entries in `src/content.ts`. A blank contact URL displays an editable placeholder on the page. Use a `mailto:` URL for email and the complete https URL for social profiles.

`public/media/advaith.mp4` contains the original supplied video. The installation also includes a short-keyframe encode of the same footage for smoother seeking. The stills were extracted from the source footage. The site renders the ASCII characters in a canvas.

## Build and deploy

```sh
npm ci
npm run build
npm run preview
```

Publish the contents of `dist/` to a static host. For a Git-connected host, set the build command to `npm run build` and the publish directory to `dist`. Serve the MP4 files with the `video/mp4` media type and HTTP byte-range support for responsive seeking.
