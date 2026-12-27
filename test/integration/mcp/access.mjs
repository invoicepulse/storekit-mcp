import assert from 'node:assert/strict';

const SHOPPING = [
  'browse_products',
  'check_order_status',
  'create_checkout',
  'get_product_details',
  'payment_methods',
];

/** The places in an input schema where an unknown field would be dropped without a word. */
const loose = (schema, path = 'input') =>
  Object.entries(schema && typeof schema === 'object' ? schema : {}).flatMap(([key, value]) =>
    key === 'type' && value === 'object' && schema.additionalProperties !== false
      ? [path]
      : loose(value, `${path}.${key}`),
  );

export default async function access({ token, rpc, open, call, refuse, check }) {
  const visitor = await open();
  const operator = await open(token);
  const list = async (options) => (await rpc('tools/list', {}, options)).result.tools;
  const operatorTools = (await list({ token, session: operator })).filter((t) => !SHOPPING.includes(t.name));

  await check('a visitor without the token sees only the shopping tools', async () => {
    const names = (await list({ session: visitor })).map((t) => t.name);
    assert.deepEqual(names.sort(), SHOPPING);
    assert.ok(operatorTools.length > SHOPPING.length, 'the operator tier has its own tools');
  });

  await check('a visitor who knows an operator tool by name still cannot call it', async () => {
    await Promise.all(
      operatorTools.map(async ({ name }) => {
        const { result, error } = await rpc('tools/call', { name, arguments: {} }, { session: visitor });
        const reply = error?.message ?? result.content[0].text;
        assert.ok(error || result.isError, `${name} ran for a visitor`);
        assert.match(reply, new RegExp(`Tool ${name} not found`));
      }),
    );
  });

  await check('a wrong token is refused, never downgraded', async () => {
    for (const wrong of ['wrong', `${token}x`, token.slice(0, -1), token.toUpperCase()]) {
      assert.equal((await rpc('initialize', {}, { token: wrong })).status, 401);
    }
    assert.equal((await rpc('tools/list', {}, { token: 'wrong', session: operator })).status, 401);
    assert.equal((await rpc('tools/list', {}, { token: 'wrong', session: visitor })).status, 401);
  });

  await check("an operator's session is out of reach without the token", async () => {
    for (const verb of ['POST', 'GET', 'DELETE']) {
      const { status, text } = await rpc('tools/call', { name: 'order_stats', arguments: {} }, { session: operator, verb });
      assert.equal(status, 404, `${verb} reached the operator session: ${text}`);
    }
    // The session itself must have survived all of that.
    assert.equal((await rpc('tools/list', {}, { token, session: operator })).status, 200);
    assert.ok('count' in (await call('order_stats')));
  });

  await check("a visitor's session does not gain tools when a token turns up later", async () => {
    assert.equal((await rpc('tools/list', {}, { token, session: visitor })).status, 404);
  });

  await check('an operator tool refuses a field it does not have, and changes nothing', async () => {
    for (const { name, inputSchema } of operatorTools) {
      assert.deepEqual(loose(inputSchema), [], `${name} would drop an unknown field and report success`);
    }
    const before = await call('get_store_settings');
    assert.match(await refuse('update_store_settings', { store_name: 'X', currency: 'JPY' }), /currency/);
    assert.deepEqual(await call('get_store_settings'), before);
  });

  await check('every tool says whether it reads, writes or destroys', async () => {
    for (const { name, annotations } of await list({ token, session: operator })) {
      assert.equal(typeof annotations?.readOnlyHint, 'boolean', `${name} does not say if it only reads`);
      if (annotations.readOnlyHint) continue;
      assert.equal(typeof annotations.destructiveHint, 'boolean', `${name} does not say if it is destructive`);
      assert.equal(annotations.destructiveHint, /^(delete|remove)_/.test(name), `${name} is marked wrongly`);
    }
  });

  await check('a tool that destroys takes one named item, never a list', async () => {
    const destructive = operatorTools.filter((t) => t.annotations.destructiveHint);
    assert.ok(destructive.length > 0);
    for (const { name, inputSchema } of destructive) {
      const fields = Object.entries(inputSchema.properties);
      assert.ok(fields.length > 0, `${name} names nothing to delete`);
      for (const [field, schema] of fields) {
        assert.equal(schema.type, 'string', `${name}.${field} is not a single name`);
        assert.ok(inputSchema.required?.includes(field), `${name}.${field} is optional`);
      }
    }
  });

  await check('guessing the token is slowed down, for the guesser alone', async () => {
    const address = '203.0.113.7';
    let throttled = false;
    for (let round = 0; round < 8 && !throttled; round++) {
      const guesses = Array.from({ length: 25 }, (_, n) => rpc('initialize', {}, { token: `guess-${round}-${n}`, address }));
      throttled = (await Promise.all(guesses)).some(({ status }) => status === 429);
    }
    assert.ok(throttled, '200 wrong tokens were all answered');
    // Neither another visitor nor the merchant is held up by it.
    assert.equal((await rpc('tools/list', {}, { session: visitor })).status, 200);
    assert.equal((await rpc('tools/list', {}, { token, session: operator, address })).status, 200);
  });
}
