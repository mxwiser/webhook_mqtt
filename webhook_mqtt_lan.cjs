const mqtt = require('mqtt');
const logger = require('./logger.cjs');

module.exports.hookReceive = (requestData, responseData) => {
  return true;
};

module.exports.init = (mqttHost, clientId, isubtopic = '', onReceive) => {
  const topicName = 'request_topic' + (isubtopic || '');
  const client = mqtt.connect(mqttHost, {
    clientId,
    clean: true,
    connectTimeout: 4000,
    reconnectPeriod: 1000,
  });

  client.on('connect', () => {
    logger.log('Connected to MQTT Broker');
    client.subscribe(topicName, (err) => {
      if (err) {
        logger.log(`Error subscribing to ${topicName}:`, err);
      } else {
        logger.log(`Subscribed to ${topicName}`);
      }
    });
  });

  client.on('error', (err) => {
    logger.log('MQTT client error:', err);
  });

  // 处理来自公网服务器的请求
  client.on('message', (topic, message) => {
    if (topic !== topicName) {
      return;
    }

    let payload;
    try {
      payload = JSON.parse(message.toString());
    } catch (err) {
      logger.log('Failed to parse MQTT request payload:', err);
      return;
    }

    const correlationId = payload.correlationId;
    const req_data = payload.data;
    const responseData = {
      correlationId,
      data: {
        res_type: 1,
        content: {},
        status: 200,
      },
    };

    const handler = typeof onReceive === 'function' ? onReceive : module.exports.hookReceive;
    if (handler(req_data, responseData)) {
      return;
    }

    client.publish('response_topic', JSON.stringify(responseData), (err) => {
      if (err) {
        logger.log('Error publishing response:', err);
      }
    });
  });

  return client;
};
