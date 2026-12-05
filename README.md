# tony.wang: playable portfolio

A personal site for the projects on [github.com/Web1000](https://github.com/Web1000). Every project card has a small live demo instead of a static description.

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

No build step and no dependencies: plain HTML, CSS and JavaScript.

## Effects
- Animated PCB-trace background with travelling signal pulses that light up near the cursor
- Rotary-encoder knob (a nod to Hackpad) that recolours the whole site; remembered between visits
- Decode/scramble text, cursor glow, card tilt with a spotlight border, scroll reveals, highlight ticker
- Command palette: press `/` or Ctrl/Cmd+K
- Respects `prefers-reduced-motion`

## Demos
| Project | Demo |
| --- | --- |
| Opportune | 1-worker vs 8-worker scoring race (simulated, scaled to the ~60 s / <20 s measurements) |
| Hanzi Lens | Tap a word, or highlight it and press Ctrl+Shift+D |
| Hackpad | ← / → keycaps (and your keyboard's arrow keys) flip between render and PCB |
| Song Recommender | JavaScript port of the repo's cosine-similarity ranking on its sample tracks |
| PortfolioAI | Margin-of-safety slider on the fictional DEMO company |
| Provincele | Countdown to the next daily puzzle |
| Strava warehouse | Re-run the load; the row count stays at 10 |
