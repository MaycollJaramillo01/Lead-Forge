import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    role?: string;
    workspaceId?: string;
    workspaceName?: string;
  }
  interface Session {
    user: {
      id?: string;
      role?: string;
      approved?: boolean;
      workspaceId?: string;
      workspaceName?: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
    approved?: boolean;
    workspaceId?: string;
    workspaceName?: string;
  }
}