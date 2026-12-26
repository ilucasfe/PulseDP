import { RulesConfig } from "../data/rulesConfig";
import { ParkingLot } from "../types/parking";

export interface ViaCepAddress {
  cep: string;
  logradouro: string;
  complemento: string;
  bairro: string;
  localidade: string;
  uf: string;
  erro?: boolean;
}

export async function lookupCep(cepDigits: string): Promise<ViaCepAddress | null> {
  const clean = cepDigits.replace(/\D/g, "");
  if (clean.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
    if (!res.ok) return null;
    const data = (await res.json()) as ViaCepAddress;
    if (data?.erro) return null;
    return data;
  } catch {
    return null;
  }
}

function mapLot(l: any): ParkingLot {
  const basePrice =
    typeof l.base_price === "number"
      ? l.base_price
      : typeof l.base_price_cents === "number"
      ? l.base_price_cents / 100
      : Number(l.basePrice ?? 12);

  const extraHour =
    typeof l.extra_price === "number"
      ? l.extra_price
      : typeof l.extra_hour_price_cents === "number"
      ? l.extra_hour_price_cents / 100
      : Number(l.extraHour ?? 6);

  return {
    id: String(l.id),
    name: String(l.name || "Bolsao"),
    cnpj: String(l.cnpj || ""),
    address: String(l.address || ""),
    cep: String(l.cep || ""),
    street: String(l.street || ""),
    number: String(l.number || ""),
    complement: String(l.complement || ""),
    neighborhood: String(l.neighborhood || ""),
    city: String(l.city || ""),
    stateUf: String(l.state_uf || l.stateUf || ""),
    description: l.description || "",
    openingHours: l.opening_hours || "06:00 as 23:00",
    maxHeight: l.max_height || "2.10m",
    spots: Number(l.available_spots ?? l.spots ?? 0),
    totalSpots: Number(l.total_spots ?? l.totalSpots ?? 0),
    quotaPct: Number(l.quota_pct ?? 25),
    covered: Boolean(l.covered ?? true),
    priceModel: l.price_model === "fixed" ? "fixed" : "hybrid",
    basePrice,
    extraHour,
    paused: Boolean(l.is_paused ?? l.paused ?? false),
    revenue: Number(l.revenue ?? 0),
    rating: Number(l.rating ?? 0),
    ratingCount: Number(l.rating_count ?? 0),
    lat: Number(l.lat ?? -23.3045),
    lng: Number(l.lng ?? -51.1696),
    accountEmail: l.account_email,
    accountName: l.account_name,
  };
}

export async function fetchWorkspaceLots(
  email?: string,
  baseUrl: string = RulesConfig.DEFAULT_API_BASE_URL
): Promise<ParkingLot[]> {
  try {
    const q = email ? `?email=${encodeURIComponent(email)}` : "";
    const res = await fetch(`${baseUrl}/api/workspace${q}`, {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.lots)) {
        return data.lots.map(mapLot);
      }
    }
  } catch {}

  // Direct Supabase REST fallback if env vars are set
  const sbUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const sbKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (sbUrl && sbKey) {
    try {
      const filter = email ? `&account_email=ilike.${encodeURIComponent(email)}` : "";
      const res = await fetch(
        `${sbUrl}/rest/v1/parking_lots?select=*&order=created_at.desc${filter}`,
        {
          headers: {
            apikey: sbKey,
            Authorization: `Bearer ${sbKey}`,
          },
        }
      );
      if (res.ok) {
        const rows = await res.json().catch(() => []);
        if (Array.isArray(rows)) return rows.map(mapLot);
      }
    } catch {}
  }

  return [];
}

export async function syncWorkspaceAction(
  payload: Record<string, unknown>,
  baseUrl: string = RulesConfig.DEFAULT_API_BASE_URL
): Promise<{ ok: boolean; error?: string; lot?: ParkingLot }> {
  try {
    const res = await fetch(`${baseUrl}/api/workspace`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `Erro HTTP ${res.status}` };
    }
    return { ok: true, lot: data.lot ? mapLot(data.lot) : undefined };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Falha ao sincronizar com Supabase." };
  }
}
