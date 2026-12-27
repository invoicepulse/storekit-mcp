import assert from 'node:assert/strict';

const decode = (text) =>
  text.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Submit every form on an Admin page that asks first, and report what it asked and whether an attack ran. */
function submitForms(html) {
  const asked = [];
  let attacks = 0;
  for (const [, handler] of html.matchAll(/onsubmit="([^"]*)"/g)) {
    new Function('confirm', 'attack', decode(handler))((question) => asked.push(question) && false, () => attacks++);
  }
  return { asked, attacks };
}

/** Text saved over MCP, or typed by a shopper, must stay text when the merchant works in Admin. */
export default async function admin({ call, sql, adminPage, check }) {
  // The first one ran when this button escaped quotes by hand and forgot backslashes.
  const HOSTILE = ["\\'+attack())//", "'); attack(); ('", '"); attack(); ("', '</script><script>attack()</script>'];

  await check('a menu label cannot run as script when the merchant removes the link', async () => {
    for (const label of HOSTILE) {
      const item = await call('add_menu_item', { menu: 'footer', type: 'home', label });
      const { asked, attacks } = submitForms(await adminPage('/admin/navigation'));
      assert.equal(attacks, 0, label);
      assert.ok(asked.includes(`Remove ${label} from the footer menu?`), label);
      await call('remove_menu_item', { id: item.id });
    }
  });

  await check("nor can a shopper's email when the merchant sends a new order link", async () => {
    const email = "x');attack()//@example.com";
    await sql(`INSERT INTO orders (public_id, amount_total_cents, currency, status, email, payment_method) VALUES ('ord_adm0000001', 100, 'usd', 'paid', '${email.replaceAll("'", "''")}', 'lightning')`);
    const { asked, attacks } = submitForms(await adminPage('/admin/orders/ord_adm0000001'));
    assert.equal(attacks, 0);
    assert.ok(asked.some((question) => question.startsWith(`Email ${email} a fresh order link?`)), JSON.stringify(asked));
    await sql("DELETE FROM orders WHERE public_id = 'ord_adm0000001'");
  });
}
