"use strict";
// Newsletter signup, the link pages and the audiobook player. The server alone
// decides who may read: this file only shows the right words.
(() => {
  const api = "/api/v1/dreamremnant";
  const find = (id) => document.getElementById(id);
  const problems = {
    400: "Check your email address and try again.",
    410: "This link has expired or was already used. You can ask for a new one below.",
    429: "Too many requests. Please try again in an hour.",
  };
  const failed = "That didn’t work. Please try again in a few minutes.";
  const say = (box, text, link) => {
    box.textContent = text;
    if (link) {
      const a = document.createElement("a");
      [a.href, a.textContent] = link;
      box.append(" ", a);
    }
  };
  async function status() {
    try {
      const response = await fetch(api, { signal: AbortSignal.timeout(10000) });
      return response.ok ? await response.json() : {};
    } catch {
      return {};
    }
  }
  const ready = status();
  async function post(body) {
    try {
      const response = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      return response.status;
    } catch {
      return 0;
    }
  }
  // Sends one form or button press and puts the result where it is read aloud.
  async function submit(button, box, body, done) {
    if (button.disabled) return;
    button.disabled = true;
    say(box, "One moment…");
    const code = await post(body);
    button.disabled = false;
    if (code === 200) await done();
    else if ((await ready).preview)
      say(box, "This is a preview. Nothing was sent or stored.");
    else say(box, problems[code] ?? failed);
    return code;
  }
  const closed =
    "Signup isn’t open yet. Chapter 1, the lessons and the practice are open to everyone.";

  const signup = document.querySelector("[data-signup]");
  if (signup) {
    const form = signup.querySelector("form");
    const box = signup.querySelector(".signup-status");
    say(box, "");
    ready.then(({ open, preview, reader }) => {
      if (reader)
        return say(box, "The book is already open in this browser.", [
          "/read/2/",
          "Read chapter 2",
        ]);
      form.hidden = !(open || preview);
      if (form.hidden) say(box, closed);
    });
    form.onsubmit = (event) => {
      event.preventDefault();
      submit(
        form.querySelector("button"),
        box,
        {
          action: "signup",
          source: signup.dataset.signup,
          address: find("signup-email").value.trim(),
          course: find("signup-course").checked,
        },
        () => {
          form.hidden = true;
          say(
            box,
            "Check your inbox. If we can email this address, a link to open the book is on its way. If you asked earlier, use the first link we sent. It works for 12 hours.",
          );
          // The focused button just disappeared.
          box.focus();
        },
      );
    };
  }

  // Links keep their proof after the #, which browsers never send to a server.
  // Opening a page changes nothing. Only the button does.
  function takeProof(actions) {
    addEventListener("hashchange", () => {
      if (location.hash.includes("=")) location.reload();
    });
    const proof = /^#(\w+)=(.+)$/.exec(location.hash);
    if (!proof || !actions.includes(proof[1])) return null;
    history.replaceState(null, "", location.pathname);
    return { action: proof[1], token: proof[2] };
  }

  if (find("unlock")) {
    const box = find("unlock-status");
    const form = find("unlock-form");
    const go = find("unlock-go");
    const proof = takeProof(["confirm", "open"]);
    say(box, "");
    const ask = () =>
      ready.then(({ reader }) => {
        find("unlock-done").hidden = !reader;
        find("unlock-signup").hidden = reader === true;
        // Existing readers can still get a link while new signups are paused.
        form.hidden = false;
        if (reader && !proof)
          say(box, "The book is already open in this browser.");
      });
    if (proof) {
      const confirm = proof.action === "confirm";
      find("unlock-lead").textContent = confirm
        ? "Press the button to confirm your email address. This signs you up for the Dream Remnant newsletter and opens the book in this browser."
        : "Press the button to open the book in this browser. The link works once.";
      go.textContent = confirm ? "Confirm and open the book" : "Open the book";
      go.hidden = false;
      go.onclick = async () => {
        const code = await submit(go, box, proof, async () => {
          go.hidden = true;
          const { reader } = await status();
          find("unlock-lead").textContent = confirm
            ? "Thank you. Your address is confirmed."
            : "Welcome back.";
          if (reader) {
            say(box, "The book is open in this browser.");
            find("unlock-done").hidden = false;
            find("unlock-signup").hidden = true;
          } else {
            say(
              box,
              "Your browser blocked the cookie that opens the book. Allow cookies for this site, then ask for a new link.",
            );
            form.hidden = false;
          }
          box.focus();
        });
        if (code === 410) {
          go.hidden = true;
          form.hidden = false;
          box.focus();
        }
      };
    } else ask();
    form.onsubmit = (event) => {
      event.preventDefault();
      submit(
        form.querySelector("button"),
        box,
        { action: "access", address: find("unlock-email").value.trim() },
        () => {
          form.hidden = true;
          say(
            box,
            "Check your inbox. If this address has been confirmed, a new link is on its way.",
          );
          box.focus();
        },
      );
    };
  }

  if (find("stop")) {
    const proof = takeProof(["stop"]);
    const go = find("stop-go");
    const box = find("stop-status");
    if (proof) {
      find("stop-lead").textContent =
        "Press the button to stop emails from Dream Remnant to your address.";
      go.hidden = false;
      go.onclick = () =>
        submit(go, box, proof, () => {
          go.hidden = true;
          find("stop-lead").textContent = "Your request was received.";
          say(box, "You’re unsubscribed. If you had access to the book, you keep it.");
          box.focus();
        }).then((code) => {
          if (code === 410)
            say(box, "This link is incomplete. Open the full link from your email.");
        });
    }
  }

  const player = find("player");
  if (player)
    ready.then(({ reader }) => {
      if (!reader) return;
      const audio = player.querySelector("audio");
      audio.src = audio.dataset.src;
      player.hidden = false;
      find("audio-locked").hidden = true;
      find("files-note").textContent = "These files are open in this browser.";
    });
})();
