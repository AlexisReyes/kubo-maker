export { auth, createAuth, getAuth, type Auth } from "./auth.js";
// `auth` is a lazy factory; prefer getAuth() or apps/web/src/lib/auth.ts for a concrete instance.
export { hashPassword, verifyPassword } from "./password.js";
export { passwordResetMail, SimulatedPasswordResetMail, type PasswordResetMessage } from "./mail.js";
