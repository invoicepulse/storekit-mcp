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

const designSelect = document.querySelector("#prompt-design-select");
const catalogRadios = document.querySelectorAll('input[name="catalog_mode"]');
const templateStatus = document.querySelector("#template-status");
const promptDesign = document.querySelector("#prompt-design");
const promptDesignId = document.querySelector("#prompt-design-id");
const promptDesignStep = document.querySelector("#prompt-design-step");
const promptCatalogStep = document.querySelector("#prompt-catalog-step");
const promptOrderStep = document.querySelector("#prompt-order-step");
const chosenDesign = document.querySelector("#chosen-design");

function optionSlug(option) {
  return (
    option.dataset.slug ||
    option.textContent
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
  );
}

function optionForId(id) {
  return Array.from(designSelect.options).find((opt) => opt.value === id);
}

function catalogMode() {
  const checked = document.querySelector('input[name="catalog_mode"]:checked');
  return checked && checked.value === "empty" ? "empty" : "sample";
}

function updatePrompt() {
  const option = designSelect.selectedOptions[0];
  if (!option) return;
  const id = option.value;
  const name = option.textContent.trim();
  promptDesign.textContent = name;
  promptDesignId.textContent = id;
  promptDesignStep.textContent =
    `Design: open /admin/setup?design=${id} on my storefront during setup ` +
    `so ${name} is preselected in Design. Keep it selected when you finish.`;
  if (catalogMode() === "sample") {
    promptCatalogStep.textContent =
      "Catalog: in /admin/setup, tick “Load the demo catalog” to add the standard 30 demo products (not the template preview items). Choose my currency in the wizard before finishing, because products lock the currency.";
    promptOrderStep.textContent =
      `Confirm the storefront renders in ${name}, then help me place a no-charge order on a standard demo product ` +
      'with the built-in demo payment method (method: "demo"). Leave real payments off.';
  } else {
    promptCatalogStep.textContent =
      "Catalog: in /admin/setup, leave “Load the demo catalog” unchecked and do not seed sample products. Choose my currency in the wizard before finishing so I can add my own products afterward.";
    promptOrderStep.textContent =
      `Confirm the storefront renders in ${name}. Because the catalog is empty, ask before creating one small test product ` +
      '(or use a product I add) for a no-charge order with the built-in demo payment method (method: "demo"). Leave real payments off.';
  }
}

function resetCopyStatus() {
  updatePrompt();
  copyStatus.textContent = initialStatus;
}

function showScreenshot(button) {
  const design = button.dataset.design;
  for (const item of options)
    item.setAttribute("aria-pressed", String(item === button));
  phone.srcset = "assets/" + design + "-phone.webp";
  desktop.src = "assets/" + design + ".webp";
  desktop.alt = descriptions[design];
  chosenDesign.textContent = button.textContent.trim();
}

function applyDesignId(id) {
  const option = optionForId(id);
  if (!option) return;
  designSelect.value = option.value;
  resetCopyStatus();
}

for (const option of options) {
  option.addEventListener("click", () => {
    showScreenshot(option);
    applyDesignId(option.dataset.design);
    templateStatus.textContent = "";
  });
}

designSelect.addEventListener("change", () => {
  const previewButton = Array.from(options).find(
    (button) => button.dataset.design === designSelect.value,
  );
  if (previewButton) showScreenshot(previewButton);
  templateStatus.textContent = "";
  resetCopyStatus();
});

document.querySelector("#start-with-design").addEventListener("click", () => {
  const pressed = document.querySelector('[data-design][aria-pressed="true"]');
  if (pressed) applyDesignId(pressed.dataset.design);
});

for (const radio of catalogRadios) {
  radio.addEventListener("change", resetCopyStatus);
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

// Template links arrive as /?template=<slug>#setup. Options are the only
// allowlist of approved design ids and slugs; never echo raw URL input.
const requested = new URLSearchParams(window.location.search).get("template");
if (requested) {
  const match = /^[a-z0-9][a-z0-9-]*$/.test(requested)
    ? Array.from(designSelect.options).find(
        (option) =>
          optionSlug(option) === requested || option.value === requested,
      )
    : null;
  if (match) {
    designSelect.value = match.value;
    const previewButton = Array.from(options).find(
      (button) => button.dataset.design === match.value,
    );
    if (previewButton) showScreenshot(previewButton);
    templateStatus.textContent = `Selected ${match.textContent.trim()} for your store.`;
  } else {
    templateStatus.textContent =
      "That template link doesn’t match a live template. Choose a design above instead.";
  }
}
resetCopyStatus();
