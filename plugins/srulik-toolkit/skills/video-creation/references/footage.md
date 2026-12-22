# Footage of a real app

Read this before filming a website or an app.

`capture.mjs` films a page while your steps drive it. It lets reads through, answers analytics itself, and aborts every other request, so a click on "Save" changes nothing. Dialogs are dismissed. What it stopped is in `footage/<name>/requests.log`.

Write the take in the film project and run `node <skill>/scripts/capture.mjs <film> <film>/take-import.mjs`:

```js
export default {
  name: 'import', url: 'https://app.example.com/import',
  hide: ['.user-name', '[data-customer]'],   // CSS selectors, left blank with everything inside them
  login: process.env.APP_LOGIN,              // path of a saved browser session
  async steps(page, mark) {
    await page.getByRole('button', { name: 'Import' }).hover();
    mark('open');
    await page.getByRole('button', { name: 'Import' }).click();
    await page.waitForTimeout(1200);
    mark('ready');
  },
};
```

- Prefer a test account with sample data. Some apps change data on a read, and this cannot stop that. Ask the user when you are not sure.
- Ask the user for a signed-in session. Never ask for a password, and never print or commit the session file.
- Look at every frame you use for names, emails, tokens, customer data and open tabs. Add what you find to `hide` and film again, which deletes the earlier take. Never blur private text instead: large letters stay readable.
- `hide` cannot blank the page's own background, the choices of a `<select>`, a closed component that comes ready-made in the HTML, or an element the page forces visible with an inline or layered `opacity: 1 !important`. Hide the element around it, or use sample data.
- Pages get no web workers, because a connection opened inside one cannot be stopped. If a page needs them, use a test server with sample data and add `workers: true` to the take.
- If a take did write something, throw it away and tell the user.
- If a flow needs a write to go on, film against a local copy or a test server.

## Use it in the film

The take is a folder of numbered frames plus `take.json` with the time of each one and your marks. Load them once, then choose by time:

```js
const take = await (await fetch('/footage/import/take.json')).json();
const pictures = await Promise.all(take.times.map(async (_, i) => {
  const image = new Image();
  image.src = `/footage/import/${String(i).padStart(5, '0')}.jpg`;
  await image.decode();
  return image;
}));
const at = (second) => pictures[Math.max(0, take.times.findLastIndex((s) => s <= second))];
```

Draw it on a canvas, or use it as a texture on a screen in the scene. Go close: a whole page is unreadable, so move the camera to the button or the row being discussed. Speed up the waiting and say so on screen. The rest of [craft](craft.md) still applies.
