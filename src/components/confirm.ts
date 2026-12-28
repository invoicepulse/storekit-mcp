/**
 * An onsubmit handler that asks before going ahead. JSON.stringify makes any text safe
 * inside the script, and Astro then escapes it for the attribute. Never build one by
 * hand: a menu label or a shopper's email could end the string early and run as code.
 */
export const askFirst = (question: string): string =>
  `return confirm(${JSON.stringify(question)})`;
