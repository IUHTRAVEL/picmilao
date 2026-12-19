# PicMilao by IUH Studio — working demo

One photo. Find its matches.

## Run locally
    python3 -m http.server 8765
Then open http://127.0.0.1:8765/

## What works now
- My Photos: 1-2 reference photos + many gallery photos (or a folder where supported).
  Matching runs in the browser (perceptual colour-structure hash + colour histogram).
  Pictures are never uploaded. Sensitivity Strict 90% / Balanced 75% / Broad 60%,
  progress bar, results grid with match %, select all/clear, individual download,
  selected photos as one ZIP (JSZip CDN, individual-download fallback).
- Try Sample: generated artwork demo, no real person.
- PWA: manifest, service worker, 192/512 icons, install button.
- Blinking "Learn AI" button (right side) opens IUH Marketing.
- Footer "Our Websites": IUH Marketing, IUH Travel, IUH MP3 Grabber.

## Not connected yet (honest placeholders)
- Web Search: UI only. Goes live when a search provider API is connected. No fake results.
- Payments / accounts / trial enforcement: pricing shown, buttons "Coming Soon".
  Owner free unlimited; one trial per email; $3.99/mo, $29/yr, $79 lifetime.

## Privacy line
For your own gallery and your own characters only. PicMilao matches pictures by look
and colour; it does not identify people.

## Before going live
- Replace https://picmilao.example.com in canonical, robots.txt and sitemap.xml
  with the real domain.
