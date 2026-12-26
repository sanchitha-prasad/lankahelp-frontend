export type LatLng = { lat: number; lng: number };

export type PricingModel = "FIXED" | "PER_UNIT" | "HOURLY" | "VISIT_QUOTE";

export type CategoryId =
  | "roadside"
  | "towing"
  | "plumber"
  | "electrician"
  | "coconut"
  | "furniture"
  | "transport"
  | "cleaning"
  | "vehicle_sale"
  | "custom";

export type Category = {
  id: CategoryId;
  icon: string; // lucide icon name key (see components/category-icon)
  emergency: boolean;
};

export type Service = {
  id: string;
  categoryId: CategoryId;
  title: string;
  model: PricingModel;
  /** FIXED: total price | PER_UNIT: rate per unit | HOURLY: rate per hour | VISIT_QUOTE: visit fee */
  price: number;
  /** PER_UNIT only: base / call-out fee */
  baseFee?: number;
  /** PER_UNIT only: e.g. "tree", "km", "chair" */
  unitLabel?: string;
  /** HOURLY only */
  minHours?: number;
  /** Optional surcharge applied 9 PM – 6 AM */
  nightSurchargePct?: number;
};

export type TrustBadge = "NIC_VERIFIED" | "POLICE_CLEARED" | "TOP_RATED";

export type Provider = {
  id: string;
  name: string;
  photo: string; // initials used for avatar fallback
  town: string;
  location: LatLng;
  rating: number;
  jobsDone: number;
  badges: TrustBadge[];
  vehiclePlate?: string;
  online: boolean;
  services: Service[];
  bio: string;
};

export type JobStatus =
  | "REQUESTED"
  | "ACCEPTED"
  | "EN_ROUTE"
  | "ARRIVED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type PaymentMethod = "DIGITAL" | "CASH_BOOKING_FEE" | "CASH_NIC";

export type QuoteItem = { label: string; amount: number };

export type PriceBreakdown = {
  base: number;
  surcharge: number;
  trustFee: number;
  total: number;
};

export type Job = {
  id: string;
  trackToken: string;
  providerId: string;
  serviceId: string;
  categoryId: CategoryId;
  quantity: number;
  customerPhone: string;
  customerLocation: LatLng;
  dropLocation?: LatLng;
  dropAddress?: string;
  landmark: string;
  providerLocation: LatLng;
  status: JobStatus;
  arrivalPin: string;
  completionPin: string;
  price: PriceBreakdown;
  paymentMethod: PaymentMethod;
  quote?: { items: QuoteItem[]; status: "PENDING" | "APPROVED" | "DECLINED" };
  beforePhoto?: string;
  afterPhoto?: string;
  rating?: number;
  description?: string;
  scheduledFor?: string;
  createdAt: number;
};

export type KycStatus = "NOT_STARTED" | "PENDING_REVIEW" | "VERIFIED_PRO" | "ACTION_REQUIRED";

export type WalletTxn = {
  id: string;
  label: string;
  amount: number; // + credit, - debit
  kind: "EARNING" | "CASH_EARNING" | "COMMISSION" | "WITHDRAWAL" | "TOPUP" | "FEE";
  at: number;
};

export type ProviderAccount = {
  id?: string;
  loggedIn: boolean;
  phone: string;
  name: string;
  bio?: string;
  avatarUrl?: string;
  nic: string;
  vehiclePlate: string;
  emergencyContact?: string;
  bankAccount?: { bank: string; accountNo: string; holder: string };
  kycStatus: KycStatus;
  online: boolean;
  baseTown: string;
  baseLocation: LatLng;
  radiusKm: number;
  services: Service[];
  wallet: { available: number; pending: number; credit: number; cashCollected?: number; txns: WalletTxn[] };
};
