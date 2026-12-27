# Danish Fitri portfolio

A plain website: HTML, CSS and JavaScript, with no build step.

## See it on your computer

Opening `index.html` by double-clicking shows a blank page, because browsers block JavaScript modules in files opened that way. Use one of these:

- In VS Code, install the "Live Server" extension, open this folder, right-click `index.html` and choose "Open with Live Server".
- With Node.js installed, open a terminal in this folder and run `npm start`.

## Change something

| To change | Edit |
| --- | --- |
| Projects, texts, email, links | `js/works.js` |
| Clips, pictures, CV | `media/` |
| What stands at each stop, and its words | `js/stops.js` |
| Lights, floor, camera | `js/world.js` |
| Screens, models, banners | `js/pieces.js` |
| Layout of the words over the hall | `css/hall.css` |
| Logos and icons | `js/icons.js` |
| Header, buttons, project view | `css/base.css` |

To add a project, copy an entry in `js/works.js`, give it a new `id`, and put its picture in `media/`.
To show something as ongoing, set `status: 'ongoing'` and give it only a title, type and cover. Visitors see the picture and title and cannot open it. Anything in this folder can be read once the site is public, so keep unfinished files out of it.

For 3D work, export a `.glb` from Blender into `models/` and set `model: 'its-name'` on the project. Clear glass is a special case: `spin: 'its-name'` plays Blender frames packed in `models/its-name.bin` (a count, one size per frame, then the webp files, 32-bit little-endian). `tools/perfume.py` renders the perfume frames and `tools/pack-spin.py` packs them. Visitors with reduced motion switched on, or without 3D support, see the pictures instead of the hall.

## Check it

`npm test` checks the content. For the browser checks, run `npm install` and `npx playwright install chromium` once, then `npm run test:browser`.

## Put a change live

Push to `main`. GitHub runs every check, and if they all pass it updates https://horryzone.github.io by itself. If one fails, the live site stays as it was. The steps are in `.github/workflows/site.yml`.
