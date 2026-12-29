const express = require('express');
const mqtt = require('async-mqtt');
const { randomUUID } = require('crypto');
const fs = require('fs');
const logger = require('./logger.cjs');

module.exports.init = (webhookIp, webhookPort, mqttHost, timeout = 5000) => {
  const app = express();
  const wh_timeout = timeout;
  const clientId = `express_${randomUUID()}`;
  const pendingResponses = new Map();
  let mqttClient = null;

  const handleResponse = (topic, message) => {
    if (topic !== 'response_topic') {
      return;
    }
    let payload;
    try {
      payload = JSON.parse(message.toString());
    } catch (err) {
      logger.log('Failed to parse MQTT response payload:', err);
      return;
    }

    const correlationId = payload.correlationId;
    const pending = pendingResponses.get(correlationId);
    if (pending) {
      clearTimeout(pending.timeoutId);
      pendingResponses.delete(correlationId);
      pending.resolve(payload.data);
    }
  };

  const connectMqtt = async (connectUrl) => {
    mqttClient = mqtt.connect(connectUrl, {
      clientId,
      clean: true,
      connectTimeout: 4000,
      reconnectPeriod: 1000,
    });
    mqttClient.on('error', (err) => {
      logger.log('MQTT connection error:', err);
    });
    mqttClient.on('message', handleResponse);
    await mqttClient.subscribe('response_topic');
    logger.log('Connected to MQTT Broker and subscribed to response_topic');
  };

  connectMqtt(mqttHost).catch((err) => {
    logger.log('MQTT connection error:', err);
  });

  // 中间件，用于解析 JSON 请求体
  app.use(express.json());

  // 路由，处理 HTTP 请求
  app.all('*', async (req, res) => {
    if (!mqttClient) {
      res.status(503).json({ error: 'MQTT client not initialized' });
      return;
    }

    const subtopic = typeof req.headers.subtopic === 'string' ? req.headers.subtopic : '';
    const requestData = {
      body: req.body,
      query: req.query,
      method: req.method,
      cookies: req.cookies,
      originalUrl: req.originalUrl,
      hostname: req.hostname,
      headers: req.headers,
    };

    const correlationId = randomUUID();

    // 创建 Promise 并存储 resolver 与 timeoutId
    let timeoutId;
    const responsePromise = new Promise((resolve, reject) => {
      timeoutId = setTimeout(() => {
        if (pendingResponses.has(correlationId)) {
          pendingResponses.delete(correlationId);
          reject(new Error('Processing timeout'));
        }
      }, wh_timeout);

      pendingResponses.set(correlationId, { resolve, reject, timeoutId });
    });

    // 发布消息到局域网服务器订阅的主题
    try {
      await mqttClient.publish(
        'request_topic' + subtopic,
        JSON.stringify({
          correlationId,
          data: requestData,
        }),
        { qos: 1 }
      );
    } catch (err) {
      clearTimeout(timeoutId);
      pendingResponses.delete(correlationId);
      // Avoid unhandled rejection if timeout raced
      responsePromise.catch(() => {});
      logger.log('Error publishing message:', err);
      res.status(500).json({ error: 'Internal Server Error' });
      return;
    }

    // 等待响应
    try {
      const data = await responsePromise;
      if (data.res_type == 1 && !isNaN(data.status)) {
        res.status(data.status).send(data.content);
      } else if (data.res_type == 2) {
        // send file
        const buffer = Buffer.from(data.content);
        res.status(data.status).send(buffer);
      } else if (data.res_type == 3) {
        const buffer = Buffer.from(data.file);
        fs.writeFileSync(data.dir, buffer);
        res.status(data.status).send(data.content);
      } else {
        res.sendStatus(201);
      }
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  const server = app.listen(webhookPort, webhookIp, () => {
    logger.log(`Express server listening at http://${webhookIp}:${webhookPort}`);
  });

  const close = async () => {
    for (const [, pending] of pendingResponses) {
      clearTimeout(pending.timeoutId);
      pending.reject(new Error('Server closed'));
    }
    pendingResponses.clear();

    if (mqttClient) {
      await mqttClient.end(true);
    }
    await new Promise((resolve) => server.close(resolve));
  };

  return { server, close };
};
