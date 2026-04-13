import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface User {
  id: string;
  username?: string;
  displayName?: string;
  email?: string;
  isAnonymous: boolean;
}

interface AuthContextType {
  user: User | null;
  sessionId: string;
  login: (user: User) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

function generateSessionId() {
  return 'sess_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Persist session ID for the browser tab lifetime (in-memory)
let tabSessionId = generateSessionId();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const login = (u: User) => setUser(u);
  const logout = () => setUser(null);

  return (
    <AuthContext.Provider value={{
      user,
      sessionId: tabSessionId,
      login,
      logout,
      isAuthenticated: !!user,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
