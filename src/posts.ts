import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SportId } from "./lib/sports";
import type { ReadPayload } from "./lib/types";

const KEY = "rallyread.posts.v1";

export type PostRecord = {
  id: string;
  sport: SportId;
  caption: string;
  createdAt: string;
  payload: ReadPayload;
};

export async function loadPosts(): Promise<PostRecord[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isPost);
  } catch {
    return [];
  }
}

export async function savePost(post: PostRecord): Promise<void> {
  const posts = [post, ...(await loadPosts()).filter((item) => item.id !== post.id)].slice(0, 40);
  await AsyncStorage.setItem(KEY, JSON.stringify(posts));
}

export async function deleteStoredPost(id: string): Promise<void> {
  const posts = (await loadPosts()).filter((item) => item.id !== id);
  await AsyncStorage.setItem(KEY, JSON.stringify(posts));
}

export async function getStoredPost(id: string): Promise<PostRecord | null> {
  const posts = await loadPosts();
  return posts.find((item) => item.id === id) ?? null;
}

function isPost(value: unknown): value is PostRecord {
  if (!value || typeof value !== "object") return false;
  const row = value as PostRecord;
  return typeof row.id === "string" && typeof row.sport === "string" && typeof row.createdAt === "string" && !!row.payload;
}

export function postId(): string {
  const cryptoRef = globalThis.crypto;
  if (cryptoRef && typeof cryptoRef.randomUUID === "function") return cryptoRef.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
}
