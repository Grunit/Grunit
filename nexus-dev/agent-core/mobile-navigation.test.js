const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.resolve(__dirname, "../android/app/src/main/assets/index.html"), "utf8");

test("mobile navigation is a safe-area aware floating bottom dock", () => {
  assert.match(html, /Premium mobile bottom dock/);
  assert.match(html, /bottom:calc\(8px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(html, /border-radius:23px/);
  assert.match(html, /backdrop-filter:blur\(24px\) saturate\(145%\)/);
  assert.match(html, /overscroll-behavior-x:contain/);
});

test("navigation items keep readable labels and swipe instead of compressing", () => {
  assert.match(html, /flex:0 0 72px/);
  assert.match(html, /min-width:72px/);
  assert.match(html, /scroll-snap-type:x mandatory/);
  assert.match(html, /overflow-wrap:anywhere/);
  assert.match(html, /\.nav\.active span\{color:#ffffff\}/);
  for (const label of ["Панель", "Проекты", "AI-программист", "Задачи", "Тестирование", "Сборки", "GitHub", "Настройки"]) {
    assert.ok(html.includes("<span>" + label + "</span>"), "missing tab label: " + label);
  }
});

test("main content clears the floating dock and narrow screens retain compact sizing", () => {
  assert.match(html, /padding-bottom:calc\(112px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(html, /@media\(max-width:360px\)/);
  assert.match(html, /\.nav\{flex-basis:68px;min-width:68px\}/);
});

test("navigation controls are keyboard-accessible buttons with explicit targets", () => {
  assert.equal((html.match(/<button class="nav(?: active)?" type="button" data-nav-target=/g) || []).length, 8);
  assert.equal((html.match(/<button class="nav/g) || []).length, 8);
  assert.match(html, /aria-label="AI-программист"/);
  assert.match(html, /setAttribute\('aria-current'/);
});

test("navigation scrolls to implemented sections and does not pretend GitHub is connected", () => {
  for (const target of ["dashboard", "creation", "projects", "settings"]) {
    assert.ok(html.includes(target + ":main.querySelector"));
  }
  assert.match(html, /nav\.dataset\.navTarget='creation'/);
  assert.match(html, /\['ai','tasks','testing','builds'\]\.forEach/);
  assert.match(html, /scrollIntoView\(/);
  assert.match(html, /Подключение GitHub-репозитория и синхронизация ещё не реализованы/);
});
