# Gym Goals

A personal gym goal tracker that installs on an iPhone Home Screen. No accounts, no server:
everything logged stays on the phone. Plain HTML, CSS and JavaScript, nothing to build.

- `app/` is the whole app. `logic.js` is the maths, `app.js` the screens, `sw.js` offline support.
- `tools/` has the tests and the icon source.

Test: `node --test tools/logic.test.mjs` and `node tools/browser.test.mjs /tmp/shots` (needs Chrome).
New icon: edit `tools/icon.svg`, then add `--icons` to the browser test.
Try on the Mac: `python3 -m http.server 8000 --bind 127.0.0.1 -d app`, then open http://localhost:8000.

Updates: the phone opens its saved copy, downloads changes behind the scenes, and shows them the next time it opens.
If you add a file to `app/`, list it in `sw.js` and raise the number in `CACHE`.

Live at https://jake3950614.github.io/gym-goals/ (GitHub Pages, `gh-pages` branch).
Publish: commit on `main`, `git push`, then `git subtree push --prefix app origin gh-pages`.
