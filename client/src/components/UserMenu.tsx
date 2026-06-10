import { LogOut, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";

function getUserFromCookie(): { name: string; email: string } | null {
  const match = document.cookie.match(/(?:^|; )auth=([^;]*)/);
  if (!match) return null;
  try {
    const payload = JSON.parse(atob(match[1].split(".")[1]));
    return { name: payload.name ?? "User", email: payload.email ?? "" };
  } catch {
    return null;
  }
}

function logout() {
  document.cookie = "auth=; path=/; max-age=0";
  window.location.reload();
}

export function UserMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const user = getUserFromCookie();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  if (!user) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-slate-800 hover:text-white"
      >
        <User className="h-4 w-4" />
        <span className="max-w-[140px] truncate">{user.name}</span>
      </button>
      {open && (
        <div className="absolute bottom-full right-0 mb-1 min-w-[180px] rounded-xl border border-slate-700 bg-slate-900 py-1 shadow-xl">
          <div className="border-b border-slate-800 px-4 py-2">
            <div className="text-sm font-medium text-white">{user.name}</div>
            <div className="text-xs text-slate-500">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-400 transition hover:bg-slate-800 hover:text-red-300"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
