export type PasswordResetMessage = {
  to: string;
  resetUrl: string;
};

export class SimulatedPasswordResetMail {
  readonly sent: PasswordResetMessage[] = [];

  async send(message: PasswordResetMessage): Promise<void> {
    this.sent.push(message);
    if (process.env.NODE_ENV !== "test") {
      console.info(`Simulated password reset for ${message.to}: ${message.resetUrl}`);
    }
  }
}

export const passwordResetMail = new SimulatedPasswordResetMail();
