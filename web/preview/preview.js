"use strict";
/*
 * Design preview only. The newsletter form is a mock: it never sends anything.
 * It exists to show the conversion step, not to collect addresses. The real
 * flow should post to the shared Epsilon/Kit endpoint (see the scope document).
 */
const menu = document.querySelector("#menu");
const nav = document.querySelector("#nav");
if (menu && nav) {
  menu.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", String(open));
  });
}

const form = document.querySelector("#signup-form");
const status = document.querySelector("#signup-status");
if (form && status) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = form.querySelector('input[type="email"]');
    if (!email.checkValidity()) {
      status.textContent = "Enter a valid email address to join the preview list.";
      email.focus();
      return;
    }
    status.textContent =
      "Preview only: no address was sent. Connect the Kit endpoint before launch.";
    email.value = "";
  });
}
