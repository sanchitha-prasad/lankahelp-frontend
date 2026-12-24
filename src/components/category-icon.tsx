import { Armchair, Car, CarFront, Droplets, PlusCircle, Sparkles, Trees, Truck, Wrench, Zap, type LucideIcon } from "lucide-react";
import type { CategoryId } from "@/lib/types";

const ICONS: Record<CategoryId, LucideIcon> = {
  roadside: Wrench,
  towing: Truck,
  plumber: Droplets,
  electrician: Zap,
  coconut: Trees,
  furniture: Armchair,
  transport: Car,
  cleaning: Sparkles,
  vehicle_sale: CarFront,
  custom: PlusCircle,
};

export function CategoryIcon({ id, className }: { id: CategoryId; className?: string }) {
  const Icon = ICONS[id] ?? PlusCircle;
  return <Icon className={className} aria-hidden />;
}
