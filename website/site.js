const preview = document.querySelector("#preview");
const phone = preview.querySelector("source");
const desktop = preview.querySelector("img");
const options = document.querySelectorAll("[data-design]");
const dialog = document.querySelector("dialog");

const instructions = document.querySelector("#instructions");
const copyStatus = document.querySelector("#copy-status");
const initialStatus = copyStatus.textContent;

document.querySelector("#copy-prompt").addEventListener("click", async () => {
  const prompt = instructions.innerText;
  try {
    await navigator.clipboard.writeText(prompt);
    if (prompt === instructions.innerText) {
      copyStatus.textContent = "Copied! Paste the prompt into your AI agent.";
    }
  } catch {
    instructions.focus();
    window.getSelection().selectAllChildren(instructions);
    copyStatus.textContent =
      "Automatic copying is unavailable. Use Copy on the selected text.";
  }
});

const descriptions = {
  runway: "Runway storefront featuring a linen journal in oversized type",
  default:
    "Classic pairs serif headings with a grid of equally sized product photos on warm paper",
  studio: "Studio uses large photos against a near-black gallery background",
  market:
    "Market packs small product photos, prices and stock labels into a dense grid",
  corner:
    "Corner groups products by category on a white background with green accents",
  lab: "Lab displays a featured journal and smaller stationery items on rounded tiles",
};

for (const option of options) {
  option.addEventListener("click", () => {
    const design = option.dataset.design;
    document.querySelector("#chosen-design").textContent =
      option.textContent.trim();
    document.querySelector("#prompt-design").textContent =
      option.textContent.trim();
    copyStatus.textContent = initialStatus;
    for (const item of options)
      item.setAttribute("aria-pressed", String(item === option));
    phone.srcset = "assets/" + design + "-phone.webp";
    desktop.src = "assets/" + design + ".webp";
    desktop.alt = descriptions[design];
  });
}

document.querySelector("#expand").addEventListener("click", () => {
  const selected = document.querySelector("[aria-pressed=true]");
  dialog.querySelector("strong").textContent = selected.textContent;
  const image = dialog.querySelector("img");
  image.src = matchMedia(phone.media).matches ? phone.srcset : desktop.src;
  image.alt = desktop.alt;
  dialog.showModal();
});

const logos = document.querySelector(".agent-logos");
const logoNames = "Claude, Codex and Google Antigravity";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function updateLogoControl() {
  const action = logos.hasAttribute("data-paused") ? "Resume" : "Pause";
  logos.disabled = reducedMotion.matches;
  logos.title = logos.disabled ? "" : action + " animation";
  logos.setAttribute(
    "aria-label",
    logos.disabled ? logoNames : action + " " + logoNames + " logo animation",
  );
}

logos.addEventListener("click", () => {
  logos.toggleAttribute("data-paused");
  updateLogoControl();
});
reducedMotion.addEventListener("change", updateLogoControl);
updateLogoControl();
