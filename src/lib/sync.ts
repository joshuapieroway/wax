import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "./utils";

export interface HostStatus {
  running: boolean;
  name: string;
  port: number;
  address: string | null;
  code: string | null;
  codeExpiresIn: number;
  paired: number;
  lastSyncAt: string | null;
}

export interface DiscoveredHost {
  name: string;
  address: string;
}

export interface PairedHost {
  token: string;
  host: string;
}

export interface SyncReport {
  pushed: number;
  pulled: number;
  deleted: number;
  cursor: number;
}

export interface PairedPeer {
  name: string;
  address: string;
  token: string;
  /** Host change position this device has applied; 0 means "send everything". */
  cursor: number;
  lastSyncAt: string | null;
}

const PEERS_KEY = "wax.sync.peers.v1";

export function isAndroidApp() {
  return isTauriRuntime() && /Android/i.test(navigator.userAgent);
}

export function isDesktopApp() {
  return isTauriRuntime() && !isAndroidApp();
}

/**
 * Android 17 blocks LAN sockets until the user grants local network access.
 * The first call shows the system prompt and returns false; call it again
 * once the prompt has been answered.
 */
export function ensureLocalNetworkPermission() {
  if (!isAndroidApp()) return Promise.resolve(true);
  return invoke<boolean>("local_network_permission");
}

/** A readable device name for the PC's paired-device list. */
export function deviceName() {
  const match = navigator.userAgent.match(
    /Android[^;]*;\s*([^;)]+?)(?:\s+Build|\))/i,
  );
  const model = match?.[1]?.trim();
  return model && model.length <= 40 ? model : "Android phone";
}

export function readPeers(): PairedPeer[] {
  try {
    const raw = localStorage.getItem(PEERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is PairedPeer =>
          Boolean(entry) &&
          typeof entry === "object" &&
          typeof (entry as PairedPeer).address === "string" &&
          typeof (entry as PairedPeer).token === "string",
      )
      .map((entry) => ({
        ...entry,
        cursor: Number.isFinite(entry.cursor) && entry.cursor > 0 ? entry.cursor : 0,
        lastSyncAt: entry.lastSyncAt ?? null,
      }));
  } catch {
    return [];
  }
}

export function writePeers(peers: PairedPeer[]) {
  localStorage.setItem(PEERS_KEY, JSON.stringify(peers));
}

export function hostStatus() {
  return invoke<HostStatus>("sync_host_status");
}

export function startHost() {
  return invoke<HostStatus>("sync_host_start");
}

export function stopHost() {
  return invoke<void>("sync_host_stop");
}

export function discoverHosts() {
  return invoke<DiscoveredHost[]>("sync_discover");
}

export function pairHost(address: string, code: string) {
  return invoke<PairedHost>("sync_pair", {
    address,
    code,
    deviceName: deviceName(),
  });
}

export function syncNow(address: string, token: string, since: number) {
  return invoke<SyncReport>("sync_now", { address, token, since });
}
