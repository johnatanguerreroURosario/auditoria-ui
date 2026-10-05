const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('https://urosario.edu.co/investigacion-y-extension');
  const logos = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('img')).filter(i => i.src.includes('logo.svg')).map(img => {
      let path = [];
      let el = img.parentElement;
      while (el && el.tagName !== 'HTML') {
        path.push(el.tagName + (el.className ? '.' + el.className.split(' ').join('.') : '') + (el.id ? '#' + el.id : ''));
        el = el.parentElement;
      }
      return path;
    });
  });
  console.log(JSON.stringify(logos, null, 2));
  await browser.close();
})();
