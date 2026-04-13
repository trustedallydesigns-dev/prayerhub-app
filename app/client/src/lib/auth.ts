import { randomUUID } from "crypto";

// Session ID for anonymous pray deduplication — stored in memory
let _sessionId: string | null = null;
let _currentUser: any = null;

export function getSessionId(): string {
  if (!_sessionId) {
    // Generate a pseudo-UUID for browser environments
    _sessionId = 'sess_' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }
  return _sessionId;
}

export function getCurrentUser() {
  return _currentUser;
}

export function setCurrentUser(user: any) {
  _currentUser = user;
}

export function clearCurrentUser() {
  _currentUser = null;
}
