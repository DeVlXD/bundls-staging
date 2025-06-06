import { createCookieSessionStorage } from "@remix-run/node";

// 🔒 Configure secure cookie-based session storage
const sessionSecret = process.env.SESSION_SECRET || "default_session_secret";

if (!sessionSecret) {
  throw new Error("SESSION_SECRET must be set");
}

export const sessionStorage = createCookieSessionStorage({
  cookie: {
    name: "__session",
    secrets: [sessionSecret],
    sameSite: "lax",
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  },
});

// 🧠 Helpers

export const getSession = (cookieHeader) => {
  return sessionStorage.getSession(cookieHeader);
};

export const commitSession = (session) => {
  return sessionStorage.commitSession(session);
};

export const destroySession = (session) => {
  return sessionStorage.destroySession(session);
};
