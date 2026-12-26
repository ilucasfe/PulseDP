export type UserRole = "driver" | "partner";

export type PriceModel = "hybrid" | "hourly" | "fixed";

export interface UserSession {
  email: string;
  accountName: string;
  role: UserRole;
  phone?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
}

export interface ParkingLot {
  id: string;
  name: string;
  cnpj: string;
  address: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  stateUf?: string;
  description?: string;
  openingHours?: string;
  maxHeight?: string;
  spots: number;
  totalSpots: number;
  quotaPct: number;
  covered: boolean;
  priceModel: PriceModel;
  basePrice: number;
  extraHour: number;
  paused: boolean;
  revenue: number;
  rating: number;
  ratingCount: number;
  lat: number;
  lng: number;
  accountEmail?: string;
  accountName?: string;
}

export type ReservationStatus =
  | "pending"
  | "routing"
  | "checked_in"
  | "completed"
  | "cancelled";

export interface Reservation {
  id: string;
  lotId: string;
  lotName: string;
  lotAddress: string;
  lotLat: number;
  lotLng: number;
  code: string;
  status: ReservationStatus;
  mode: "immediate" | "scheduled";
  scheduledFor?: string;
  priceModel: PriceModel;
  basePrice: number;
  extraHour: number;
  chargedAmount?: number;
  driverEmail: string;
  createdAt: number;
  checkedInAt?: number;
  completedAt?: number;
  ratingGiven?: number;
  suggestionGiven?: string;
}
