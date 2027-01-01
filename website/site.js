const instructions = document.querySelector("#instructions");
const copyStatus = document.querySelector("#copy-status");
const initialStatus = copyStatus.textContent;

// Copy the full paragraphs independently of the three-line CSS preview.
function fullPrompt() {
  return Array.from(instructions.querySelectorAll("p"), (p) =>
    p.textContent.trim().replace(/\s+/g, " "),
  ).join("\n\n");
}

document.querySelector("#copy-prompt").addEventListener("click", async () => {
  const prompt = fullPrompt();
  try {
    await navigator.clipboard.writeText(prompt);
    if (prompt === fullPrompt()) {
      copyStatus.textContent = "Copied! Paste the prompt into your AI agent.";
    }
  } catch {
    window.getSelection().selectAllChildren(instructions);
    copyStatus.textContent =
      "Automatic copying is unavailable. Use Copy on the selected text.";
  }
});

const designSelect = document.querySelector("#prompt-design-select");
const catalogRadios = document.querySelectorAll('input[name="catalog_mode"]');
const templateStatus = document.querySelector("#template-status");
const promptDesign = document.querySelector("#prompt-design");
const promptDesignId = document.querySelector("#prompt-design-id");
const promptDesignStep = document.querySelector("#prompt-design-step");
const promptCatalogStep = document.querySelector("#prompt-catalog-step");
const promptOrderStep = document.querySelector("#prompt-order-step");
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
    `Open /admin/setup?design=${id}&catalog=${catalogMode()}&home=showcase on my storefront during setup ` +
    `so ${name} is preselected in Design. Keep the featured storefront homepage and selected design when you finish.`;
  if (catalogMode() === "sample") {
    promptCatalogStep.textContent =
      "In /admin/setup, tick “Load the demo catalog” to add the standard 30 demo products. The preview items stay on the template site. Choose my currency in the wizard before finishing, because products lock the currency.";
    promptOrderStep.textContent =
      `Confirm the storefront renders in ${name}, then help me place a no-charge order on a standard demo product ` +
      'with the built-in demo payment method (method: "demo"). Leave real payments off.';
  } else {
    promptCatalogStep.textContent =
      "In /admin/setup, leave “Load the demo catalog” unchecked and do not seed sample products. Choose my currency in the wizard before finishing so I can add my own products afterward.";
    promptOrderStep.textContent =
      `Confirm the storefront renders in ${name}. Because the catalog is empty, ask before creating one small test product ` +
      '(or use a product I add) for a no-charge order with the built-in demo payment method (method: "demo"). Leave real payments off.';
  }
}

function resetCopyStatus() {
  updatePrompt();
  copyStatus.textContent = initialStatus;
}

designSelect.addEventListener("change", () => {
  templateStatus.textContent = "";
  resetCopyStatus();
});

for (const radio of catalogRadios) {
  radio.addEventListener("change", resetCopyStatus);
}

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
          option.dataset.slug === requested || option.value === requested,
      )
    : null;
  if (match) {
    designSelect.value = match.value;
    templateStatus.textContent = `Selected ${match.textContent.trim()} for your store.`;
  } else {
    templateStatus.textContent =
      "That template link doesn’t match a live template. Choose a design above instead.";
  }
}
resetCopyStatus();
