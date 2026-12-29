const webhook_mqtt_wan = require('./webhook_mqtt_wan.cjs');
const logger = require('./logger.cjs');

/**
 * WAN-side MQTT proxy service handler
 * @class
 */
class Webhook_mqtt_wan {
  /**
   * @constructor
   * @param {string} webhookIp - Webhook listening IP address
   * @param {number} webhookPort - Webhook listening port
   * @param {number} [timeout=5000] - Operation timeout in milliseconds
   */
  constructor(webhookIp, webhookPort, timeout = 5000) {
    this.webhookIp = webhookIp;
    this.webhookPort = webhookPort;
    this.timeout = timeout;
  }

  /**
   * Connect to MQTT server
   * @param {string} mqttHost - MQTT server URL (format: mqtt://host:port)
   * @returns {{ server: import('http').Server, close: () => Promise<void> }}
   */
  connectMqttServer(mqttHost) {
    return webhook_mqtt_wan.init(this.webhookIp, this.webhookPort, mqttHost, this.timeout);
  }

  /**
   * Create built-in MQTT broker instance and connect the WAN server to it
   * @param {number} mqttPort - Broker port number
   * @returns {{ broker: { server: import('net').Server, aedes: any }, wan: { server: import('http').Server, close: () => Promise<void> } }}
   */
  createBroker(mqttPort) {
    const brokerModule = require('./broker.cjs');
    const broker = brokerModule.init(mqttPort);
    const wan = this.connectMqttServer('mqtt://127.0.0.1:' + mqttPort);
    return { broker, wan };
  }
}

/**
 * LAN-side MQTT client service handler
 * @class
 */
class Webhook_mqtt_lan {
  /**
   * @constructor
   * @param {string} mqttIp - MQTT server IP address
   * @param {number} mqttPort - MQTT server port number
   */
  constructor(mqttIp, mqttPort) {
    this.mqttIp = mqttIp;
    this.mqttPort = mqttPort;
  }

  /**
   * Create webhook listener
   * @param {string} clientId - Unique MQTT client identifier
   * @param {(req: any, res: any) => boolean | void} callback - Message reception callback
   * @param {string} [subtopic=''] - Subscription subtopic filter
   * @returns {import('mqtt').MqttClient}
   */
  createHook(clientId, callback, subtopic = '') {
    const webhook_mqtt_lan = require('./webhook_mqtt_lan.cjs');
    webhook_mqtt_lan.hookReceive = callback;
    return webhook_mqtt_lan.init('mqtt://' + this.mqttIp + ':' + this.mqttPort, clientId, subtopic, callback);
  }
}

/**
 * @callback LoggerFunction
 * @param {string} message - Log message content
 * @param {...any} args - Additional parameters
 */

/**
 * Configure custom logger implementation
 * @param {LoggerFunction} log - Logger implementation function
 */
module.exports.setlogger = (log) => {
  logger.log = log;
};

module.exports.Webhook_mqtt_wan = Webhook_mqtt_wan;
module.exports.Webhook_mqtt_lan = Webhook_mqtt_lan;
