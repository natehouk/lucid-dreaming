"use strict";
const themeColor = () => {
  const dark = document.documentElement.dataset.theme === "dark";
  document.querySelector('meta[name="theme-color"]').content = dark
    ? "#19152b"
    : "#fff6df";
};
document.documentElement.dataset.theme = "light";
try {
  if (localStorage.getItem("theme") === "dark")
    document.documentElement.dataset.theme = "dark";
} catch {}
themeColor();
// The menu collapses only once this script can open it again.
document.documentElement.classList.add("js");
function setMenu(open) {
  document.querySelector("#nav").classList.toggle("open", open);
  document.querySelector("#menu").setAttribute("aria-expanded", open);
}
document.addEventListener("click", (event) => {
  const nav = document.querySelector("#nav");
  if (event.target.closest("#menu")) setMenu(!nav.classList.contains("open"));
  else if (event.target.closest("#nav a")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    document.querySelector("#nav")?.classList.contains("open")
  ) {
    setMenu(false);
    document.querySelector("#menu").focus();
  }
});
