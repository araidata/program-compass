import "server-only";
import { betterAuth, APIError } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { db } from "./db";
import { authConfig } from "./config";
import { genericOAuth } from "better-auth/plugins";
import { authenticationDisabled } from "@/lib/auth-mode";
import { captureSsoIdentity, ssoConfig, ssoRequest } from "./sso";

function createAuth() {
  const { secret, origin } = authConfig();
  return betterAuth({
    appName: "Program Compass",
    secret,
    baseURL: origin,
    trustedOrigins: [origin],
    database: prismaAdapter(db(), {
      provider: "postgresql",
      transaction: true,
    }),
    emailAndPassword: {
      enabled: authenticationDisabled,
      disableSignUp: true,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
    },
    session: {
      expiresIn: 8 * 60 * 60,
      updateAge: 8 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
      additionalFields: Object.fromEntries(
        ["ssoSubject", "ssoSid", "ssoAccessToken", "ssoIdToken"].map((name) => [
          name,
          {
            type: "string" as const,
            required: false,
            input: false,
            returned: false,
          },
        ]),
      ),
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: { enabled: false, disableImplicitLinking: true },
    },
    plugins: authenticationDisabled
      ? []
      : [
          genericOAuth({
            config: [
              {
                providerId: "rock",
                name: "Rock Compass",
                clientId: ssoConfig().clientId,
                clientSecret: ssoConfig().clientSecret,
                discoveryUrl: `${ssoConfig().issuer}/.well-known/openid-configuration`,
                scopes: ["openid", "profile", "email"],
                pkce: true,
                requireIdTokenVerification: true,
                disableSignUp: true,
                disableImplicitSignUp: true,
                disableProviderLogout: true,
                authentication: "basic",
                getUserInfo: captureSsoIdentity,
              },
            ],
          }),
        ],
    user: {
      validateUserInfo: ({ source }) => {
        if (
          !authenticationDisabled &&
          (source.action !== "sign-in" ||
            source.oauth?.providerId !== "rock" ||
            !ssoRequest.getStore()?.binding)
        )
          return { error: "application_access_denied" };
      },
      additionalFields: {
        role: {
          type: ["admin", "editor", "viewer"],
          defaultValue: "viewer",
          input: false,
        },
        active: { type: "boolean", defaultValue: true, input: false },
      },
    },
    databaseHooks: {
      // Protocol credentials belong to the exact local session, never to a
      // mutable account-wide token slot shared by subsequent logins.
      account: {
        create: {
          before: async (account) =>
            authenticationDisabled
              ? undefined
              : {
                  data: {
                    ...account,
                    accessToken: null,
                    refreshToken: null,
                    idToken: null,
                  },
                },
        },
        update: {
          before: async (account) =>
            authenticationDisabled
              ? undefined
              : {
                  data: {
                    ...account,
                    accessToken: null,
                    refreshToken: null,
                    idToken: null,
                  },
                },
        },
      },
      session: {
        create: {
          after: async (session) => {
            if (!authenticationDisabled)
              await db().changeEvent.create({
                data: {
                  actorId: session.userId,
                  action: "sso.session.created",
                  entityType: "Session",
                  entityId: session.id,
                  details: {},
                },
              });
          },
          before: async (session) => {
            const user = await db().user.findUnique({
              where: { id: session.userId },
            });
            if (!user?.active)
              throw new APIError("UNAUTHORIZED", {
                message: "Invalid email or password",
              });
            const binding = ssoRequest.getStore()?.binding;
            if (!authenticationDisabled) {
              if (!binding)
                throw new APIError("UNAUTHORIZED", { message: "SSO required" });
              const mapping = await db().account.findUnique({
                where: {
                  providerId_accountId: {
                    providerId: "rock",
                    accountId: binding.ssoSubject,
                  },
                },
              });
              if (mapping?.userId !== session.userId)
                throw new APIError("UNAUTHORIZED", {
                  message: "Application access denied",
                });
            }
            return {
              data: {
                ...session,
                ...binding,
                expiresAt: new Date(
                  Math.min(
                    session.expiresAt.getTime(),
                    Date.now() + 8 * 60 * 60 * 1000,
                  ),
                ),
              },
            };
          },
        },
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: { "/sign-in/email": { window: 60, max: 5 } },
    },
    advanced: {
      useSecureCookies: origin.startsWith("https://"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: {
        ipAddressHeaders: process.env.VERCEL ? ["x-vercel-forwarded-for"] : [],
      },
    },
    logger: { disabled: true },
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export function auth() {
  return (instance ??= createAuth());
}
