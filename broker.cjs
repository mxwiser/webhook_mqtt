const aedes = require('aedes')();
const net = require('net');
const logger = require('./logger.cjs');

const server = net.createServer(aedes.handle);

module.exports.init = (port) => {
  server.listen(port, function () {
    logger.log(`Aedes MQTT Broker listening on port ${port}`);
  });
  return { server, aedes };
};

// 处理订阅事件
aedes.on('subscribe', function (subscriptions, client) {
  const clientId = client ? client.id : 'unknown';
  logger.log(`Client ${clientId} subscribed to topics: ${subscriptions.map((s) => s.topic).join(', ')}`);
});

// 处理发布事件
aedes.on('publish', function (packet, client) {
  if (!client) {
    return;
  }
  logger.log(`Received message on topic ${packet.topic} from ${client.id}`);
});

module.exports.aedes = aedes;
