export interface WebhookRequestData {
  body: any;
  query: Record<string, any>;
  method: string;
  cookies?: Record<string, any>;
  originalUrl: string;
  hostname: string;
  headers: Record<string, string | string[] | undefined>;
}

export interface WebhookResponsePayload {
  res_type: 1 | 2 | 3 | number;
  content: any;
  status: number;
  dir?: string;
  file?: any;
}

export interface WebhookResponseEnvelope {
  correlationId: string;
  data: WebhookResponsePayload;
}

export type WebhookHookCallback = (
  req: WebhookRequestData,
  res: WebhookResponseEnvelope
) => boolean | void;

export type LoggerFunction = (message: any, ...args: any[]) => void;

export class Webhook_mqtt_wan {
  constructor(webhookIp: string, webhookPort: number, timeout?: number);
  createBroker(mqttPort: number): { broker: any; wan: any };
  connectMqttServer(mqttHost: string): any;
}

export class Webhook_mqtt_lan {
  constructor(mqttIp: string, mqttPort: number);
  createHook(clientId: string, callback: WebhookHookCallback, subtopic?: string): any;
}

export function setlogger(log: LoggerFunction): void;
