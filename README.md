# CodeCrafters IEEE

CodeCrafters IEEE is an interactive website for CraftCircuit 24, a 24-hour hardware and software hackathon organised by IEEE EMBS BMSIT&M.

**Live site:** [craftcircuit-24.vercel.app](https://craftcircuit-24.vercel.app)

## About the project

The website presents the event as a scroll-driven voxel adventure. As the visitor moves through the page, the character travels through different parts of the world while the event information changes alongside it.

The site includes:

- a 3D voxel world built with Three.js;
- eight event sections with keyboard, mouse, touch and scroll navigation;
- a responsive hanging-sign navigation menu;
- original synthesized background music and sound effects;
- event tracks, schedule, judging details, venue information and FAQs;
- an in-browser project idea generator;
- a registration demo that stores entries only in the visitor's browser;
- a separate first-person Blockworld mode with movement, jumping, mining and block placement;
- automatic performance adjustments for phones and lower-powered devices;
- a non-WebGL fallback so the event information remains accessible.

## Controls

### Main website

- Scroll or swipe to move through the world.
- Use the navigation signs or keys `1` to `8` to jump between sections.
- Use the arrow keys to move to the previous or next section.
- Drag on the 3D scene to look around.
- Sound and graphics quality can be changed from the controls in the top-right corner. On mobile, these controls are inside the menu.

### Blockworld

- `W`, `A`, `S`, `D` — move
- `Space` — jump
- Mouse — look around
- Left click or `Q` — mine a block
- Right click or `E` — place a block
- `1` to `5` — select a block type
- `Esc` — pause

Touch controls are shown automatically on mobile devices.

## Run locally

The project is a static site and does not require a build step.

1. Clone the repository:

   ```bash
   git clone https://github.com/eshaanag/codecrafters-ieee.git
   cd codecrafters-ieee
   ```

2. Start a local server from the project root:

   ```bash
   python3 -m http.server 4173 --directory dist
   ```

3. Open [http://localhost:4173](http://localhost:4173) in a browser.

To preview the fallback without WebGL, open [http://localhost:4173/?nogl](http://localhost:4173/?nogl).

## Project structure

```text
dist/
├── index.html          Main page and event content
├── game.js             Blockworld game
├── css/app.css         Layout, navigation and responsive styles
├── js/main.js          Main Three.js scene and render loop
├── js/director.js      Scroll timeline and camera direction
├── js/terrain.js       Voxel terrain generation
├── js/hero.js          Character model and animation
├── js/props.js         Interactive objects and set pieces
├── js/ui.js            Navigation and page interactions
├── js/sfx.js           Synthesized music and sound effects
├── assets/             Blockworld textures
└── vendor/             Three.js and its license
```

`vercel.json` contains the static deployment configuration. The production deployment serves the contents of `dist/`.

## Notes

The registration form is a front-end demonstration. It saves data only to `localStorage` on the visitor's device and does not send registrations to a server.

Texture and library credits are listed in [ASSET-CREDITS.md](ASSET-CREDITS.md).
