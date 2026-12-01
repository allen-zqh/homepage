# Qiuhan Zhao — Academic Homepage

Personal academic website of **Qiuhan Zhao**, Assistant Professor at the Shanghai International College of Intellectual Property, Tongji University.

The site is a lightweight bilingual static website designed for deployment with GitHub Pages or Netlify. English is the default language; visitors can switch to Chinese from the navigation bar, and the preference is saved in the browser.

## Local preview

The homepage loads its content dynamically, so it should be viewed through a local web server rather than by opening `index.html` directly.

```bash
cd /Users/zqh/Documents/homepage
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000) in a browser. Press `Control + C` in the terminal to stop the server.

## Project structure

```text
.
├── index.html              # Page shell and navigation
├── html/home.html          # Academic profile content
├── html/home-zh.html       # Chinese profile content
├── css/                    # Layout, typography, colors, and components
├── js/navigation.js        # Loads content and manages language switching
├── assets/                 # Portrait and favicon
├── zhao_cv.pdf             # Chinese CV
└── zhao_cv_en.pdf          # English CV
```

## Updating the site

Sesame (芝麻) sits quietly for the first 12 seconds, then occasionally acts on her own: she might wake from a nap and stretch, run and miss a pounce, play with her tail, or peek from a box. She rests for 16–28 seconds between routines. Click or activate the button with the keyboard to interrupt immediately and hold the next action for 20 seconds. Each click restarts that hold.

The manual order is idle, run, wave, jump, stretch, sleep, scratch the board, lick a treat, puff up, miss a pounce and wash a paw, chase her tail, peek out of a box, then back to idle. Only running moves her along the navigation bar. The tooltip shows only her name; accessible action labels follow the selected language. Hidden tabs pause both the routine and its clock. With reduced motion enabled, the cat stays still and you can still click through the poses. The tab favicon is intentionally transparent; the original icon files are retained.

The first eight actions use `assets/sesame/actions.webp` (four frames per row); the four new scenes use `assets/sesame/stories.webp` (six poses per row, with individually timed holds). If the second sheet is unavailable, the first eight actions still work. [Preview the four scenes side by side](assets/sesame/stories-preview.gif). Animation timing lives in `js/sesame.js`, display size in `css/sesame.css`, and art references in `assets/sesame/`. These are website-only assets; the installed Sesame pet is not modified.

- Edit English academic content in `html/home.html` and its Chinese counterpart in `html/home-zh.html`.
- Keep section IDs and publication anchors identical in both content files so in-page links continue to work when switching languages.
- Keep English publication titles, venue names, author lists, and publication links identical across both files.
- Group journal papers by their citation year, newest first. The latest citation year is open initially; the previous year and Earlier Years start closed. Keep older year anchors as subheadings inside Earlier Years. For papers published online ahead of their volume date, use the online announcement month in Updates and the volume year in Journal Papers.
- Journal Papers is a regular heading, with no category-level collapse. Working papers and conference papers start closed. Update the counts in category and year labels when adding or moving papers.
- The left Journal Papers directory starts closed and has its own independent disclosure. Opening or closing it only shows or hides the year links; it does not scroll or change the content on the right. Clicking a year link opens that year before scrolling to it. Working Papers and Conference Papers links also open their targets. Repeated clicks never close a content group, other groups are left unchanged, and folding the content does not change the directory.
- Keep content disclosure IDs identical in both languages so their open/closed state is preserved when switching languages. The independent left directory starts closed when a language is loaded. Printing includes all publications.
- Update the footer date after substantive changes, and keep the descriptions in `index.html` and `js/navigation.js` aligned with the profile.
- Adjust the visual system in `css/colors.css` and `css/page.css`.
- Replace `assets/avatar.jpg` to update the portrait.
- To update a CV, replace the corresponding PDF in the repository root: `zhao_cv.pdf` for the Chinese page or `zhao_cv_en.pdf` for the English page. Keep these filenames so the existing links continue to work.

The Chinese version can be shared directly with `?lang=zh`, for example:

```text
https://your-domain.example/?lang=zh
```

## Deployment

The repository can be published as a static site with GitHub Pages. If a custom domain is needed later, add a `CNAME` file containing that domain before deployment.
