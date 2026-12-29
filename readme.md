# wh2mqtt-proxy

## Overview

Relay HTTP webhook requests to MQTT clients on the LAN for processing, similar to a lightweight P2P reverse proxy.

## Installation

```bash
npm install wh2mqtt-proxy
```

## Example

```javascript
const ip = '127.0.0.1';
const webhookPort = 3000;
const mqttPort = 3001;
const wh2mqtt = require('wh2mqtt-proxy');

// Optional: customize logger
wh2mqtt.setlogger((...args) => console.log('[wh2mqtt]', ...args));

// Get server object: Webhook_mqtt_wan(webhookIp, webhookPort, timeout = 5000)
const wh2_server = new wh2mqtt.Webhook_mqtt_wan(ip, webhookPort);

// Start proxy server: createBroker(mqttPort) or connectMqttServer('mqtt://ip:port')
wh2_server.createBroker(mqttPort);

// Get client object: Webhook_mqtt_lan(mqttIp, mqttPort)
const wh2_client = new wh2mqtt.Webhook_mqtt_lan(ip, mqttPort);

// Start proxy client: createHook(mqttClientID, callback, subtopic = '')
wh2_client.createHook('client_a', (req, res) => {
  res.data.content = 'Hi, I come from the MQTT client.';
  return false;
});

// Visit http://127.0.0.1:3000/ in your browser to see:
// "Hi, I come from the MQTT client."
```

---

## One WAN with Multiple LANs (SubTopic Routing)

When routing one WAN server to multiple LAN clients, use Nginx (or another reverse proxy) to inject a `SubTopic` header without modifying WAN-side code:

### Nginx

```nginx
location /A {
    proxy_pass http://localhost:3000;
    proxy_set_header SubTopic nameA;
}

location /B {
    proxy_pass http://localhost:3000;
    proxy_set_header SubTopic nameB;
}

location /C {
    proxy_pass http://localhost:3000;
    proxy_set_header SubTopic nameC;
}
```

### LAN Clients

```javascript
wh2_clientA.createHook('client_1', (req, res) => {
  res.data.content = 'Hi from client A';
  return false;
}, 'nameA');

wh2_clientB.createHook('client_2', (req, res) => {
  res.data.content = 'Hi from client B';
  return false;
}, 'nameB');

wh2_clientC.createHook('client_3', (req, res) => {
  res.data.content = 'Hi from client C';
  return false;
}, 'nameC');
```

## License

[MIT](./LICENSE)
