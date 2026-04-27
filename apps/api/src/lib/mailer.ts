import { Resend } from 'resend';
import { loadEnv } from './env.js';

export interface SendMailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface Mailer {
  send(input: SendMailInput): Promise<void>;
}

export class ConsoleMailer implements Mailer {
  async send(input: SendMailInput): Promise<void> {
    // Pretty-print so dev can copy invite/reset links from the terminal.
    const banner = '─'.repeat(72);
    console.log(`\n${banner}\n[mail] to=${input.to}\n[mail] subject=${input.subject}\n${banner}\n${input.text}\n${banner}\n`);
  }
}

export class ResendMailer implements Mailer {
  private client: Resend;
  private from: string;

  constructor(apiKey: string, from: string) {
    this.client = new Resend(apiKey);
    this.from = from;
  }

  async send(input: SendMailInput): Promise<void> {
    const { error } = await this.client.emails.send({
      from: this.from,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    if (error) {
      throw new Error(`Resend error: ${error.name}: ${error.message}`);
    }
  }
}

export class CapturingMailer implements Mailer {
  // Useful in tests: keeps every sent email in memory so assertions can read them.
  public sent: SendMailInput[] = [];
  async send(input: SendMailInput): Promise<void> {
    this.sent.push(input);
  }
}

let instance: Mailer | undefined;

export function getMailer(): Mailer {
  if (instance) return instance;
  const env = loadEnv();
  if (env.MAILER_DRIVER === 'resend') {
    if (!env.RESEND_API_KEY) {
      throw new Error('MAILER_DRIVER=resend but RESEND_API_KEY is not set');
    }
    instance = new ResendMailer(env.RESEND_API_KEY, env.MAIL_FROM);
  } else {
    instance = new ConsoleMailer();
  }
  return instance;
}

export function setMailer(m: Mailer): void {
  instance = m;
}

export function resetMailer(): void {
  instance = undefined;
}
