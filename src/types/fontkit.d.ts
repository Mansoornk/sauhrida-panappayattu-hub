declare module "fontkit" {
  import type { Fontkit } from "pdf-lib";
  export const create: Fontkit["create"];
  export const defaultLanguage: string;
  export function logErrors(): void;
  export function registerFormat(format: unknown): void;
  export function registerShaper(shaper: unknown): void;
  export function setDefaultLanguage(language: string): void;
}
