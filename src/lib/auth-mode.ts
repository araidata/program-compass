// Authentication stays disabled until the owner explicitly requests restoration.
// Activation is an explicit release step; suspended environments stay suspended.
export const authenticationDisabled =
  process.env.NEXT_PUBLIC_COMPASS_SSO_ENABLED !== "true";
