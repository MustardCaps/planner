export interface AuthUser {
  alias: string;
  name: string;
  email: string;
  groups: string[];
}

export interface AuthAdapter {
  /** The signed-in user, or null when the request has no valid credentials. Never throws on bad input. */
  getUser(headers: Record<string, string | undefined>): Promise<AuthUser | null>;
}
