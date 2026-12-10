import "server-only";

/**
 * Demo mode (DEMO_MODE=true): shows sample login credentials on the login pages,
 * hides password-reset flows, and protects the demo accounts from password changes
 * so one visitor cannot lock everyone else out. Turn off for the real launch.
 */
export const DEMO_MODE = process.env.DEMO_MODE === "true";

export type DemoLogin = { label: string; email: string; password: string };

function pair(label: string, emailVar: string, pwVar: string): DemoLogin | null {
  const email = process.env[emailVar]?.trim().toLowerCase();
  const password = process.env[pwVar];
  return email && password ? { label, email, password } : null;
}

export function demoCustomerLogins(): DemoLogin[] {
  if (!DEMO_MODE) return [];
  return [pair("Demo customer", "DEMO_CUSTOMER_EMAIL", "DEMO_CUSTOMER_PASSWORD")].filter(Boolean) as DemoLogin[];
}

/** Shown on the public login page, so the Super Admin is deliberately not listed. */
export function demoStaffLogins(): DemoLogin[] {
  if (!DEMO_MODE) return [];
  return [pair("Admin (Order Manager)", "DEMO_ADMIN_EMAIL", "DEMO_ADMIN_PASSWORD")].filter(Boolean) as DemoLogin[];
}

/** True for the shared demo accounts and the Super Admin, whose passwords cannot be changed from the demo website. */
export function isProtectedDemoEmail(email: string | null | undefined): boolean {
  if (!DEMO_MODE || !email) return false;
  const e = email.toLowerCase();
  return e === process.env.SEED_SUPER_ADMIN_EMAIL?.trim().toLowerCase() || [...demoCustomerLogins(), ...demoStaffLogins()].some((d) => d.email === e);
}
