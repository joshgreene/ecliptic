// Stand-ins for Next.js and Clerk, so the same screens run as plain files with no server.
import { useSyncExternalStore, type AnchorHTMLAttributes, type ReactNode } from "react";
const names: Record<string, string> = { "/": "chart", "/transits": "transits", "/library": "library", "/settings": "options", "/zodiacs": "zodiacs", "/returns": "returns", "/people": "people", "/compare": "compare", "/calendar": "calendar", "/sky": "sky", "/map": "map", "/present": "present", "/adjust": "adjust", "/guide": "guide", "/admin": "admin" };
const path = () => Object.keys(names).find((k) => names[k] === location.hash.slice(1)) ?? "/";
const go = (href: string) => { location.hash = names[href] ?? "chart"; window.scrollTo(0, 0); };
const listen = (f: () => void) => { addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); };
export const usePathname = () => useSyncExternalStore(listen, path, () => "/");
export const useRouter = () => ({ push: go });
export default function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) { return <a {...rest} href={`#${names[href]}`} onClick={(e) => { e.preventDefault(); go(href); }} />; }
export const ClerkProvider = ({ children }: { children: ReactNode }) => children;
export const useAuth = () => ({}), useClerk = () => ({}), useUser = () => ({});
