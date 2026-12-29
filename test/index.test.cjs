const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const wh2mqtt = require('../index.cjs');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitForConnect(client) {
  return new Promise((resolve, reject) => {
    if (client.connected) {
      resolve();
      return;
    }
    client.once('connect', resolve);
    client.once('error', reject);
  });
}

test('relays HTTP requests across multiple LAN subtopics and handles timeouts', async () => {
  // Silence logs during test
  wh2mqtt.setlogger(() => {});

  const webhookPort = await getFreePort();
  const mqttPort = await getFreePort();

  const wan = new wh2mqtt.Webhook_mqtt_wan('127.0.0.1', webhookPort, 400);
  const { broker, wan: wanHandle } = wan.createBroker(mqttPort);

  const lanA = new wh2mqtt.Webhook_mqtt_lan('127.0.0.1', mqttPort);
  const lanB = new wh2mqtt.Webhook_mqtt_lan('127.0.0.1', mqttPort);

  const clientA = lanA.createHook('test_client_a', (req, res) => {
    res.data.status = 200;
    res.data.content = `fromA:${req.method}:${req.originalUrl}`;
    return false;
  }, 'nameA');

  const clientB = lanB.createHook('test_client_b', (req, res) => {
    res.data.status = 202;
    res.data.content = { from: 'B', echo: req.body };
    return false;
  }, 'nameB');

  try {
    await Promise.all([waitForConnect(clientA), waitForConnect(clientB)]);
    // Allow broker subscriptions to register
    await new Promise((r) => setTimeout(r, 150));

    // 1. Route to subtopic nameA
    const resA = await fetch(`http://127.0.0.1:${webhookPort}/hello?x=1`, {
      headers: { SubTopic: 'nameA' },
    });
    assert.equal(resA.status, 200);
    assert.equal(await resA.text(), 'fromA:GET:/hello?x=1');

    // 2. Route to subtopic nameB with JSON body
    const resB = await fetch(`http://127.0.0.1:${webhookPort}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        SubTopic: 'nameB',
      },
      body: JSON.stringify({ ping: 'pong' }),
    });
    assert.equal(resB.status, 202);
    assert.deepEqual(await resB.json(), { from: 'B', echo: { ping: 'pong' } });

    // 3. Unhandled subtopic times out cleanly with 500
    const resTimeout = await fetch(`http://127.0.0.1:${webhookPort}/none`, {
      headers: { SubTopic: 'no_listener' },
    });
    assert.equal(resTimeout.status, 500);
    assert.deepEqual(await resTimeout.json(), { error: 'Processing timeout' });
  } finally {
    await new Promise((resolve) => clientA.end(true, resolve));
    await new Promise((resolve) => clientB.end(true, resolve));
    await wanHandle.close();
    await new Promise((resolve) => broker.aedes.close(resolve));
    await new Promise((resolve) => broker.server.close(resolve));
  }
});
