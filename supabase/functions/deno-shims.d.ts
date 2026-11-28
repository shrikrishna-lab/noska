// Ambient declarations so VS Code's TypeScript server recognizes Deno
// Edge Function globals and URL/JSR/NPM specifiers when the Deno extension
// is not active. Ignored by Deno runtime.

declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
  test?: (name: string, fn: () => void | Promise<void>) => void;
};

declare module "jsr:@supabase/supabase-js" {
  export function createClient(...args: any[]): any;
  export type SupabaseClient = any;
}

declare module "jsr:@std/*" {
  export const crypto: any;
  export const serve: any;
}

declare module "jsr:*" {
  export const createClient: any;
  export type SupabaseClient = any;
  export const crypto: any;
  const _default: any;
  export default _default;
}

declare module "npm:svix" {
  export class Webhook {
    constructor(secret: string);
    verify(payload: string, headers: Record<string, string>): any;
  }
}

declare module "npm:*" {
  export const createClient: any;
  export type SupabaseClient = any;
  const _default: any;
  export default _default;
}

declare module "https://*" {
  export function serve(handler: (req: Request) => Response | Promise<Response>): void;
  const _default: any;
  export default _default;
}
