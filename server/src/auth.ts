/**
 * Accounts and teams (Better Auth): sign in with an emailed code or Google; teams (Better Auth's
 * "organizations") with owners, admins and members, joined by emailed invitation; and the Mac
 * app's sign-in, which works like `pier login`: the app shows a code, the person approves it in
 * their browser, and the app gets a token of its own (sent as a Bearer header).
 *
 * It's also the OAuth server ChatGPT and Claude sign people in with, to use their boards over MCP
 * (src/mcp): they register themselves, the person approves them on /consent, and they get tokens
 * that work at /mcp and nowhere else.
 */
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { mcp } from "@better-auth/mcp";
import { betterAuth } from "better-auth";
import { bearer, deviceAuthorization, emailOTP, jwt, organization } from "better-auth/plugins";
import type { Pool } from "pg";
import type { Config } from "./config.js";
import { letter, mailer } from "./mail.js";
import { notePreviewTeam } from "./entitlements.js";
import { measure } from "./telemetry.js";

export const APP_NAME = process.env.APP_NAME || "Glassine";
/** The Mac app's client id in the device sign-in. */
export const MAC_CLIENT_ID = "glassine-mac";
/** The permission an app connected over MCP has: the boards of the person who connected it. */
export const MCP_SCOPE = "boards";
/** Where people point ChatGPT and Claude, and what their tokens are for. */
export const mcpUrl = (config: Config) => `${config.baseUrl}/mcp`;

export function makeAuth(config: Config, pool: Pool) {
  const send = mailer(config);
  return betterAuth({
    appName: APP_NAME,
    baseURL: config.baseUrl,
    basePath: "/api/auth",
    secret: config.secret,
    database: pool,
    trustedOrigins: config.trustedOrigins,
    emailAndPassword: { enabled: false },
    socialProviders: config.google ? { google: { clientId: config.google.clientId, clientSecret: config.google.clientSecret, prompt: "select_account" } } : {},
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: config.production },
    // The jwt plugin's /token turns a browser's session into a token; only OAuth's own is wanted.
    disabledPaths: ["/token"],
    onAPIError: { errorURL: `${config.baseUrl}/connect-error` },
    // Counted for Pier's metrics: new accounts, and new sessions (each sign-in makes one).
    databaseHooks: {
      user: { create: { after: async () => void measure.signups.add(1) } },
      session: { create: { after: async () => void measure.signins.add(1) } },
    },
    advanced: { useSecureCookies: config.baseUrl.startsWith("https://") },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 10 * 60,
        allowedAttempts: 5,
        async sendVerificationOTP({ email, otp }) {
          const spaced = `${otp.slice(0, 3)} ${otp.slice(3)}`;
          await send({
            kind: "code",
            to: email,
            subject: `${spaced} is your ${APP_NAME} code`,
            ...letter({ heading: `Your ${APP_NAME} sign-in code`, lines: ["Type this code where you asked for it. It works for 10 minutes.", "If you didn't ask for it, you can ignore this email."], code: spaced }),
          });
        },
      }),
      organization({
        // Anyone signed in can start a team; whoever starts it owns it.
        allowUserToCreateOrganization: true,
        creatorRole: "owner",
        invitationExpiresIn: 60 * 60 * 24 * 7,
        // A team started while everything is unlocked for testing is marked as the preview's.
        organizationHooks: {
          afterCreateOrganization: async ({ organization }) => {
            await notePreviewTeam(pool, organization.id).catch((e) => console.error("[plans] couldn't mark a preview team:", (e as Error).message));
          },
        },
        async sendInvitationEmail(data) {
          const url = `${config.baseUrl}/invite/${encodeURIComponent(data.id)}`;
          const who = data.inviter.user.name || data.inviter.user.email;
          await send({
            kind: "invite",
            to: data.email,
            subject: `${who} invited you to ${data.organization.name} on ${APP_NAME}`,
            ...letter({ heading: `Join ${data.organization.name} on ${APP_NAME}`, lines: [`${who} invited you to design with the ${data.organization.name} team.`, "The invitation works for 7 days."], button: { label: "Join the team", url } }),
          });
        },
      }),
      bearer(),
      deviceAuthorization({
        expiresIn: "15m",
        interval: "2s",
        userCodeLength: 8,
        verificationUri: `${config.baseUrl}/device`,
        validateClient: (id) => id === MAC_CLIENT_ID,
      }),
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: "/signin",
        consentPage: "/consent",
        resource: mcpUrl(config),
        scopes: ["openid", "profile", "email", "offline_access", MCP_SCOPE],
        grantTypes: ["authorization_code", "refresh_token"],
        // Anyone's app may introduce itself (there's no list to be on, and ChatGPT and Claude do it
        // for each person); it can do nothing until a person signs in and approves it.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        // Claude Code and other desktop apps come back to http://localhost and don't say they're apps.
        clientRegistrationDefaultApplicationType: "infer",
        // Apps aren't managed by people here, only registered by themselves.
        clientPrivileges: ({ action }) => action === "create",
        resourcePrivileges: () => false,
      }),
      // The newer way an app introduces itself: its client id is the address of a page about it.
      cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
    ],
  });
}

export type Auth = ReturnType<typeof makeAuth>;
