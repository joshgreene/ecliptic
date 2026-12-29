"use client";
// Everything the assistant's screens need from the server. The preview replaces this file with a stand-in.
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";
import { useShared } from "./shared";

export type Status = FunctionReturnType<typeof api.ask.status>;
export type ChatState = NonNullable<FunctionReturnType<typeof api.ask.chat>>;
export type Turn = FunctionReturnType<typeof api.ask.turns>[number];
export type Note = FunctionReturnType<typeof api.guide.list>[number];
export type Overview = FunctionReturnType<typeof api.admin.overview>;
export type ChatId = ChatState["id"];
export type Assistant = {
  status: Status | undefined; requestAccess: () => Promise<unknown>;
  send: (a: FunctionArgs<typeof api.ask.send>) => Promise<ChatId>; results: (a: FunctionArgs<typeof api.ask.results>) => Promise<unknown>;
  retry: (id: ChatId) => Promise<unknown>; stop: (id: ChatId) => Promise<unknown>; remove: (id: ChatId) => Promise<unknown>;
};
// Whether there is a server never changes while the app is open, so the hooks after each check always run in the same order.
/** Null when there is no server or nobody is signed in. */
export function useAssistant(): Assistant | null {
  if (!useShared()) return null;
  const { isAuthenticated } = useConvexAuth(), status = useQuery(api.ask.status, isAuthenticated ? {} : "skip");
  const ask = useMutation(api.ask.requestAccess), send = useMutation(api.ask.send), results = useMutation(api.ask.results), retry = useMutation(api.ask.retry), stop = useMutation(api.ask.stop), remove = useMutation(api.ask.remove);
  return isAuthenticated ? { status, requestAccess: () => ask({}), send, results, retry: (id) => retry({ id }), stop: (id) => stop({ id }), remove: (id) => remove({ id }) } : null;
}
export function useChats(clientId: string | undefined) {
  if (!useShared()) return undefined;
  const { isAuthenticated } = useConvexAuth(); return useQuery(api.ask.chats, isAuthenticated && clientId ? { clientId } : "skip");
}
export function useChat(id: ChatId | undefined): { chat: ChatState | null | undefined; turns: Turn[] | undefined; draft: string } {
  if (!useShared()) return { chat: undefined, turns: undefined, draft: "" };
  const { isAuthenticated } = useConvexAuth(), a = isAuthenticated && id ? { id } : "skip"; return { chat: useQuery(api.ask.chat, a), turns: useQuery(api.ask.turns, a), draft: useQuery(api.ask.draft, a) ?? "" };
}
export function useGuide() {
  if (!useShared()) return null;
  const { isAuthenticated } = useConvexAuth(), notes = useQuery(api.guide.list, isAuthenticated ? {} : "skip"), save = useMutation(api.guide.save), gone = useMutation(api.guide.setGone);
  return isAuthenticated ? { notes, save: (a: FunctionArgs<typeof api.guide.save>) => save(a) as Promise<number>, setGone: (id: Note["id"], g: boolean) => gone({ id, gone: g }) as Promise<unknown> } : null;
}
export function useAdmin(on: boolean) {
  if (!useShared()) return null;
  const overview = useQuery(api.admin.overview, on ? {} : "skip"), setApp = useMutation(api.admin.setApp), setPerson = useMutation(api.admin.setPerson), settle = useMutation(api.admin.settleZodiac);
  return { overview, setApp: (a: FunctionArgs<typeof api.admin.setApp>) => setApp(a) as Promise<unknown>, setPerson: (a: FunctionArgs<typeof api.admin.setPerson>) => setPerson(a) as Promise<unknown>, settle: (a: FunctionArgs<typeof api.admin.settleZodiac>) => settle(a) as Promise<unknown> };
}
