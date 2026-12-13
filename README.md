# interactive-fourier

A small web page that shows the 2D discrete Fourier transform of a drawing.

Draw on a grid. The grid is 20 x 20 at the start. You can pick a size from
8 x 8 to 64 x 64. Each cell has a value from -1 to +1. The page calculates the
DFT each time a cell changes. The examples include sharp shapes, blurred
shapes, repeating patterns such as a grid of dots, and drawings with negative
values. A **Blur** button smooths the current drawing. The page shows the magnitude and the phase of the result as
two separate pictures. Move the mouse over a frequency cell to see the wave
for that cell.

Plain HTML, CSS and JavaScript. No libraries. No build step.

## Files

- `index.html` - the page and the explanation text
- `style.css` - the page style
- `script.js` - the drawing pad, the DFT and the pictures
- `.nojekyll` - tells GitHub Pages to serve the files as they are

## Run it on your computer

The page loads `script.js` as a separate file. Some browsers do not load it
from a `file://` address. Use a local web server:

```
python -m http.server 8000
```

Then open http://localhost:8000 in a browser.

## Put it on GitHub Pages

1. Push this repository to GitHub.
2. On GitHub, open **Settings > Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Set the branch to `main` and the folder to `/ (root)`. Click **Save**.
5. After about one minute, the site is at
   `https://<your-user-name>.github.io/interactive-fourier/`.
