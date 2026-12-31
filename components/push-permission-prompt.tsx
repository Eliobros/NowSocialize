"use client";

import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";

const DISMISSED_KEY = "push-prompt-dismissed";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export async function subscribeDevice(): Promise<boolean> {
  try {
    const token = localStorage.getItem("token");
    if (!token) return false;

    let publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
    if (!publicKey) {
      const keyRes = await fetch("/api/push/vapid-key");
      if (!keyRes.ok) return false;
      ({ publicKey } = await keyRes.json());
    }
    if (!publicKey) return false;

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(subscription.toJSON()),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function isSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function PushPermissionPrompt() {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isSupported()) return;
    if (!localStorage.getItem("token")) return; // só pede pra quem está logado
    if (localStorage.getItem(DISMISSED_KEY)) return;

    if (Notification.permission === "granted") {
      // Já permitido: garante a inscrição em silêncio
      subscribeDevice();
      return;
    }
    if (Notification.permission === "denied") return;

    const timer = setTimeout(() => setVisible(true), 3000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;

  async function handleEnable() {
    setLoading(true);
    const result = await Notification.requestPermission();
    if (result === "granted") {
      await subscribeDevice();
      setVisible(false);
    } else {
      localStorage.setItem(DISMISSED_KEY, "1");
      setVisible(false);
    }
    setLoading(false);
  }

  function handleDismiss() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setVisible(false);
  }

  return (
    <div className="fixed bottom-24 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:max-w-sm z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg p-4 flex gap-3 items-start">
      <div className="bg-blue-100 dark:bg-blue-900 rounded-full p-2 shrink-0">
        <Bell className="h-5 w-5 text-blue-600 dark:text-blue-300" />
      </div>
      <div className="flex-1">
        <p className="font-semibold text-sm">Ativar notificações?</p>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
          Receba avisos de curtidas, comentários e mensagens mesmo com o app fechado.
        </p>
        <div className="flex gap-2">
          <button
            onClick={handleEnable}
            disabled={loading}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg"
          >
            {loading ? "Ativando..." : "Ativar"}
          </button>
          <button
            onClick={handleDismiss}
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 text-sm font-medium px-3 py-2"
          >
            Agora não
          </button>
        </div>
      </div>
      <button onClick={handleDismiss} aria-label="Fechar" className="text-gray-400 hover:text-gray-600">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
